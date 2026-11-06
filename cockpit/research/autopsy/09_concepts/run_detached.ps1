# The one queue of the killzone research (00_program.md, section 8): every long job runs detached through this script, never
# inside an agent. A job starts only while at least $MinFreeGB of memory stay free and fewer than $Max jobs of this queue run.
# The disk guard (rules.md 2026-11-05 20:21 part B point 4): a job never starts if the disk of the jobs folder would keep less
# than $MinDiskGB free once the job's own estimate $NeedDiskGB is written. It is not started, the reason is printed and logged
# in queue.log, and the script ends with code 5.
# One folder of records under %LOCALAPPDATA%\nexus-trading-indicator\research\concepts\jobs: <name>.cmd (the command as run), <name>.out,
# <name>.err, <name>.pid, and <name>.done holding the exit code once the job ended. A job that is running has a .pid and no .done.
#   powershell -NoProfile -File cockpit/research/autopsy/09_concepts/run_detached.ps1 -Name candles-2019 -Cmd "python -I cockpit/research/autopsy/09_concepts/01_audit/candles.py" [-Wd <folder>] [-Max 4] [-MinFreeGB 4] [-Env "A=1;B=2"]
#   powershell -NoProfile -File .../run_detached.ps1 -List        the jobs and their state
param(
  [string]$Name = "",
  [string]$Cmd = "",
  [string]$Wd = "",
  [int]$Max = 4,
  [int]$MinFreeGB = 4,
  [int]$MinDiskGB = 50,
  [int]$NeedDiskGB = 0,
  [string]$JobsDir = "",
  [string]$Env = "",
  [switch]$List
)
$jobs = if ($JobsDir) { $JobsDir } else { Join-Path $env:LOCALAPPDATA "nexus-trading-indicator\research\concepts\jobs" }
New-Item -ItemType Directory -Force $jobs | Out-Null
if (-not $Wd) { $Wd = (Resolve-Path (Join-Path (Split-Path -Parent $PSCommandPath) "..\..\..\..")).Path }

function Running-Jobs {
  $out = @()
  foreach ($f in Get-ChildItem -Path $jobs -Filter "*.pid" -ErrorAction SilentlyContinue) {
    $n = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    if (Test-Path (Join-Path $jobs "$n.done")) { continue }
    $pid0 = 0
    try { $pid0 = [int](Get-Content $f.FullName -ErrorAction Stop | Select-Object -First 1) } catch { continue }
    $p = Get-Process -Id $pid0 -ErrorAction SilentlyContinue
    if ($p) { $out += $n }
  }
  return $out
}

if ($List) {
  foreach ($f in Get-ChildItem -Path $jobs -Filter "*.cmd" | Sort-Object LastWriteTime) {
    $n = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $done = Join-Path $jobs "$n.done"
    $state = "running"
    if (Test-Path $done) { $state = "done, exit " + ((Get-Content $done | Select-Object -First 1).Trim()) }
    elseif (-not ((Running-Jobs) -contains $n)) { $state = "gone, no exit code" }
    "{0,-40} {1,-22} {2}" -f $n, $state, $f.LastWriteTime.ToString("yyyy-MM-dd HH:mm")
  }
  exit 0
}
if (-not $Name -or -not $Cmd) { Write-Error "A -Name and a -Cmd are needed."; exit 2 }
if ($Name -notmatch '^[A-Za-z0-9._-]+$') { Write-Error "The name holds letters, digits, dots, dashes and underscores only."; exit 2 }

# the disk guard, before anything of the job is written
$drive = (Get-Item $jobs).PSDrive
$diskFree = [math]::Round($drive.Free / 1GB, 1)
if ($diskFree - $NeedDiskGB -lt $MinDiskGB) {
  $msg = "paused $Name, the disk guard: $diskFree GB free, the job's estimate $NeedDiskGB GB, the floor $MinDiskGB GB. Not started."
  $msg | Out-File -Append (Join-Path $jobs "queue.log")
  $msg
  exit 5
}

$out = Join-Path $jobs "$Name.out"; $err = Join-Path $jobs "$Name.err"; $done = Join-Path $jobs "$Name.done"; $pidf = Join-Path $jobs "$Name.pid"; $cmdf = Join-Path $jobs "$Name.cmd"
if ((Test-Path $pidf) -and -not (Test-Path $done) -and ((Running-Jobs) -contains $Name)) { Write-Error "A job named $Name is still running."; exit 3 }
foreach ($f in @($out, $err, $done, $pidf)) { if (Test-Path $f) { Remove-Item $f -Force } }

$lines = @("@echo off", "cd /d `"$Wd`"")
foreach ($kv in ($Env -split ";")) { $kv = $kv.Trim(); if ($kv) { $lines += "set $kv" } }
$lines += "set OPENBLAS_NUM_THREADS=2"
$lines += "set OMP_NUM_THREADS=2"
$lines += "set CONCEPTS_OUT=" + (Join-Path $env:LOCALAPPDATA "nexus-trading-indicator\research\concepts")
# a nested cmd: a chain with && is redirected whole (not its last command only), and a batch file such as npm.cmd returns
# control to this script so the exit code is written (a bare npm line would end the script without the .done file)
$lines += "cmd /c `"$Cmd`" 1> `"$out`" 2> `"$err`""
$lines += "echo %errorlevel% > `"$done`""
Set-Content -Path $cmdf -Value ($lines -join "`r`n") -Encoding ascii

# wait for a slot and for memory
$waited = 0
while ($true) {
  $freeGB = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB
  $n = (Running-Jobs).Count
  if ($freeGB -ge $MinFreeGB -and $n -lt $Max) { break }
  if ($waited -eq 0) { "waiting: $n jobs running, $([math]::Round($freeGB,1)) GB free" }
  Start-Sleep -Seconds 15
  $waited += 15
  if ($waited -gt 7200) { Write-Error "No slot in two hours, the job $Name was not started."; exit 4 }
}
$p = Start-Process -FilePath "cmd.exe" -ArgumentList @("/c", "`"$cmdf`"") -WindowStyle Hidden -PassThru
Set-Content -Path $pidf -Value $p.Id -Encoding ascii
"started $Name pid $($p.Id) $(Get-Date -Format s)" | Out-File -Append (Join-Path $jobs "queue.log")
"started $Name pid $($p.Id)"
"out: $out"
"done: $done"

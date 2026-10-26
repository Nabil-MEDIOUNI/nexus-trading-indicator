# The deep research: runs stage 3 (and stage 4) searches as a queue of detached processes, at most $Max at a time (the memory
# guard reaps background shells, a detached process it does not, and the level kinds with the most takes need gigabytes each,
# so the queue is small). One log per job under %LOCALAPPDATA%\nexus-cockpit\research\deep\search.
#   powershell -NoProfile -File cockpit/research/autopsy/08_deep/run_queue.ps1 -Max 3 -Jobs "T:12,T:12:s,L,L:s,R,R:s"
#   a job: BASE[:KIND][:s]  (s: the shuffled control)
param([int]$Max = 3, [string]$Jobs = "")
$wd = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSCommandPath))))
$deep = Join-Path $env:LOCALAPPDATA "nexus-cockpit\research\deep"
$logs = Join-Path $deep "search"
New-Item -ItemType Directory -Force $logs | Out-Null
$env:OPENBLAS_NUM_THREADS = "2"
$env:OMP_NUM_THREADS = "2"
$env:DEEP_OUT = $deep
$env:EDGE_OUT = Join-Path $env:LOCALAPPDATA "nexus-cockpit\research\edge\v2"
$script = "cockpit/research/autopsy/08_deep/search.py"
$running = @()
foreach ($spec in ($Jobs -split ",")) {
  $spec = $spec.Trim()
  if (-not $spec) { continue }
  $parts = $spec -split ":"
  $base = $parts[0]
  $kind = $null
  $shuf = $false
  if ($parts.Length -gt 1) { foreach ($p in $parts[1..($parts.Length - 1)]) { if ($p -eq "s") { $shuf = $true } elseif ($p -ne "") { $kind = $p } } }
  while (($running | Where-Object { -not $_.HasExited }).Count -ge $Max) { Start-Sleep -Seconds 5 }
  $args = @($script, $base)
  $name = $base
  if ($null -ne $kind) { $args += @("--kind", "$kind"); $name += "-k$kind" }
  if ($shuf) { $args += "--shuffle"; $name += "-shuffled" }
  $p = Start-Process -FilePath python -ArgumentList $args -WorkingDirectory $wd -RedirectStandardOutput (Join-Path $logs "$name.out") -RedirectStandardError (Join-Path $logs "$name.err") -WindowStyle Hidden -PassThru
  $running += $p
  "started $name pid $($p.Id) $(Get-Date -Format s)" | Out-File -Append (Join-Path $logs "queue.log")
}
while (($running | Where-Object { -not $_.HasExited }).Count -gt 0) { Start-Sleep -Seconds 10 }
"queue done $(Get-Date -Format s)" | Out-File -Append (Join-Path $logs "queue.log")

# Registers (or removes) the nightly study run in Windows Task Scheduler: every day at 23:45 local time (Berlin).
#   powershell -ExecutionPolicy Bypass -File cockpit/tools/nightly-task.ps1            register or update
#   powershell -ExecutionPolicy Bypass -File cockpit/tools/nightly-task.ps1 -Remove    remove
# The task runs only while you are logged in, and catches up at the next start when the computer was off at 23:45.
param([switch]$Remove)
$name = "Nexus Cockpit nightly studies"
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; Write-Output "Removed '$name'."; exit 0 }
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$node = (Get-Command node).Source
$log = Join-Path $root "cockpit\data\nightly\task.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$node`" `"$root\cockpit\tools\nightly.js`" >> `"$log`" 2>&1`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At "23:45"
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 3) -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description "Runs the Nexus Cockpit studies and records progress. Logs in cockpit/data/nightly." -Force | Out-Null
Write-Output "Registered '$name': every day at 23:45. Log: $log"

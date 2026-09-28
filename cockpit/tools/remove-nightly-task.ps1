# Removes the legacy scheduled task "Nexus Cockpit nightly studies" and nothing else. Run it yourself when you decide to:
#   powershell -ExecutionPolicy Bypass -File cockpit/tools/remove-nightly-task.ps1
# It first exports the exact task definition to cockpit/data/legacy/<newest archive>/ (restore with
# Register-ScheduledTask -Xml (Get-Content <file> -Raw) -TaskName "Nexus Cockpit nightly studies"), then unregisters it.
# The Cockpit never registers a scheduled task any more.
$name = "Nexus Cockpit nightly studies"
$task = Get-ScheduledTask -TaskName $name -TaskPath "\" -ErrorAction SilentlyContinue
if (-not $task) { Write-Output "No task named '$name': nothing to do."; exit 0 }
$legacy = Join-Path (Resolve-Path (Join-Path $PSScriptRoot "..\data\legacy")) ""
$dir = Get-ChildItem $legacy -Directory | Sort-Object Name | Select-Object -Last 1
$file = Join-Path $dir.FullName ("scheduled-task-Nexus-Cockpit-nightly-studies-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".xml")
Export-ScheduledTask -TaskName $name -TaskPath "\" | Out-File -Encoding utf8 $file
Unregister-ScheduledTask -TaskName $name -TaskPath "\" -Confirm:$false
Write-Output "Exported to $file and removed '$name'."

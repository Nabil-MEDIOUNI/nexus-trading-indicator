# The Cockpit's icon beside the Windows clock (2026-11-06, the trader: "Yeah, why not? Do it."). With the server in the
# background nothing on screen says it is alive: the icon does. Its colour is the server's state, its tooltip the detector's,
# and its menu opens the Cockpit, pauses or resumes the system, opens the log and starts, restarts or stops the server.
#
#   green   the detector runs        grey   paused by the trader
#   amber   late, catching up, or the last check failed           red   the server does not answer
#
# The server starts it (server/tray.py, start_tray), once: a second copy sees the first one's mutex and ends. No package is needed,
# only Windows PowerShell and .NET. NEXUS_TRAY=0 on the server keeps it from starting.
#   powershell -NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File cockpit\tools\tray.ps1 -Port 1111 -Python <python.exe>
param(
    [int]$Port = 1111,
    [string]$Python = "python"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$created = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\NexusCockpitTray-$Port", [ref]$created)
if (-not $created) { exit 0 }

$repo = Split-Path (Split-Path $PSScriptRoot)
$base = "http://127.0.0.1:$Port"
# the server is on this computer: never ask the system proxy for it (a proxy lookup can hang when the network changes)
[System.Net.WebRequest]::DefaultWebProxy = New-Object System.Net.WebProxy
$task = "Nexus Cockpit"

# ---- the four icons, drawn once: a rounded square in the state's colour with an N
Add-Type -Namespace Nexus -Name Native -MemberDefinition '[DllImport("user32.dll")] public static extern bool DestroyIcon(System.IntPtr h);'
function New-StateIcon([string]$hex) {
    $bmp = New-Object System.Drawing.Bitmap 32, 32
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $r = 9
    $path.AddArc(1, 1, $r, $r, 180, 90); $path.AddArc(31 - $r, 1, $r, $r, 270, 90)
    $path.AddArc(31 - $r, 31 - $r, $r, $r, 0, 90); $path.AddArc(1, 31 - $r, $r, $r, 90, 90); $path.CloseFigure()
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($hex))
    $g.FillPath($brush, $path)
    $font = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = "Center"; $fmt.LineAlignment = "Center"
    $g.DrawString("N", $font, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF(0, 1, 32, 32)), $fmt)
    $g.Dispose()
    $h = $bmp.GetHicon()
    $icon = [System.Drawing.Icon]::FromHandle($h).Clone()
    [Nexus.Native]::DestroyIcon($h) | Out-Null
    $bmp.Dispose()
    return $icon
}
$icons = @{
    on   = New-StateIcon "#1e8e3e"
    off  = New-StateIcon "#6b7280"
    warn = New-StateIcon "#d97706"
    down = New-StateIcon "#c62828"
}

# ---- the server
function Get-Json([string]$path) {
    try { return Invoke-RestMethod -Uri "$base$path" -TimeoutSec 5 -UseBasicParsing } catch { return $null }
}
function Get-State {
    $s = Get-Json "/api/live/status"
    if ($null -eq $s) { return @{ key = "down"; text = "Nexus Cockpit: the server does not answer" } }
    $last = ""
    if ($s.lastRunAt) {
        $t = [DateTimeOffset]::FromUnixTimeMilliseconds([int64]$s.lastRunAt)
        $berlin = [TimeZoneInfo]::ConvertTime($t, [TimeZoneInfo]::FindSystemTimeZoneById("W. Europe Standard Time"))
        $last = ", last check " + $berlin.ToString("HH:mm")
    }
    if ($s.paused) { return @{ key = "off"; text = "Nexus Cockpit: paused" + $last; paused = $true } }
    if ($s.detector -eq $false) { return @{ key = "warn"; text = "Nexus Cockpit: the detector is off" } }
    if ($s.lastError) { return @{ key = "warn"; text = "Nexus Cockpit: the last check failed" + $last } }
    if ($s.catchingUp) { return @{ key = "warn"; text = "Nexus Cockpit: catching up the candles" } }
    if ($s.behind) { return @{ key = "warn"; text = "Nexus Cockpit: detection late" + $last } }
    return @{ key = "on"; text = "Nexus Cockpit: the detector runs" + $last }
}
function Test-Background {
    $v = Get-Json "/api/version"
    return ($null -ne $v -and $v.background)
}
function Stop-Server {
    Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique |
        ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
}
function Start-Server {
    if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) { Start-ScheduledTask -TaskName $task; return }
    $w = Join-Path (Split-Path $Python) "pythonw.exe"
    if (-not (Test-Path $w)) { $w = $Python }
    Start-Process -FilePath $w -ArgumentList "`"$repo\cockpit\server\server.py`" $Port --background" -WorkingDirectory $repo -WindowStyle Hidden
}

# ---- the icon and its menu
$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = $icons.down
$tray.Text = "Nexus Cockpit"
$tray.Visible = $true
$menu = New-Object System.Windows.Forms.ContextMenuStrip

$open = $menu.Items.Add("Open the Cockpit")
$open.Font = New-Object System.Drawing.Font($open.Font, [System.Drawing.FontStyle]::Bold)
$pause = $menu.Items.Add("Pause the system")
$logItem = $menu.Items.Add("Open the log")
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$startItem = $menu.Items.Add("Start the server")
$restartItem = $menu.Items.Add("Restart the server")
$stopItem = $menu.Items.Add("Stop the server")
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$quit = $menu.Items.Add("Close this icon")
$tray.ContextMenuStrip = $menu

$script:state = @{ key = "down"; text = "" }
# one missed check is not a stopped server (a busy computer, a network change): the icon turns red, and says "stopped",
# only when two checks in a row get no answer (2026-11-12)
$script:missed = 0
function Update-Icon {
    $st = Get-State
    if ($st.key -eq "down") { $script:missed++; if ($script:missed -lt 2 -and $script:seen) { return } } else { $script:missed = 0 }
    $was = $script:state.key
    $script:state = $st
    $tray.Icon = $icons[$st.key]
    $tray.Text = if ($st.text.Length -gt 63) { $st.text.Substring(0, 63) } else { $st.text }
    if ($was -ne "down" -and $st.key -eq "down" -and $script:seen) {
        $tray.ShowBalloonTip(5000, "Nexus Cockpit", "The server stopped: no detection and no alerts until it runs again.", "Warning")
    }
    if ($st.key -ne "down") { $script:seen = $true }
}

$open.add_Click({ Start-Process "http://localhost:$Port/" })
$tray.add_MouseDoubleClick({ Start-Process "http://localhost:$Port/" })
$pause.add_Click({
    $body = @{ paused = -not [bool]$script:state.paused } | ConvertTo-Json -Compress
    try { Invoke-RestMethod -Uri "$base/api/settings" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5 | Out-Null } catch { }
    Update-Icon
})
$logItem.add_Click({
    Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-NoProfile", "-Command", "& `"$Python`" `"$repo\cockpit\tools\background.py`" log" -WorkingDirectory $repo
})
$startItem.add_Click({ Start-Server; Start-Sleep -Seconds 3; Update-Icon })
$restartItem.add_Click({ Stop-Server; Start-Sleep -Seconds 2; Start-Server; Start-Sleep -Seconds 3; Update-Icon })
$stopItem.add_Click({ Stop-Server; Start-Sleep -Seconds 1; Update-Icon })
$quit.add_Click({ $timer.Stop(); $tray.Visible = $false; $tray.Dispose(); [System.Windows.Forms.Application]::Exit() })

# the menu says what can be done now: a server in a terminal is stopped and started there, not from the icon
$menu.add_Opening({
    $down = $script:state.key -eq "down"
    $bg = (-not $down) -and (Test-Background)
    $pause.Text = if ($script:state.paused) { "Resume the system" } else { "Pause the system" }
    $pause.Enabled = -not $down
    $open.Enabled = -not $down
    $startItem.Visible = $down
    $restartItem.Visible = $bg
    $stopItem.Visible = $bg
})

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 10000
$timer.add_Tick({ Update-Icon })
$timer.Start()
Update-Icon

$ctx = New-Object System.Windows.Forms.ApplicationContext
try { [System.Windows.Forms.Application]::Run($ctx) }
finally {
    $tray.Visible = $false
    $tray.Dispose()
    $mutex.ReleaseMutex()
}

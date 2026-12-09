# The Cockpit's icon beside the Windows clock (2026-11-06, the trader: "Yeah, why not? Do it."). With the server in the
# background nothing on screen says it is alive: the icon does. Block I: it shows the server's own headline and decides
# nothing. It reads GET /api/status and shows its level, its shape and its short form. One case is its own: the server
# does not answer (no answer, or no /api/status) two checks in a row. Then it says so, and since when.
#
#   level     colour   shape
#   current   green    a plain N
#   working   amber    a clock
#   paused    grey     two bars
#   stopped   red      an exclamation mark (also when the server does not answer)
#
# A left click opens its menu, a double click opens the Cockpit. It never flashes and never moves. The one balloon is
# "the server stopped". The server starts it (server/tray.py, start_tray), and starts it again within a minute if it
# dies, unless Nabil closed it from its menu (it then writes -ClosedFlag, and the server leaves it closed until it next
# starts). A second copy sees the first one's mutex and ends at once. No package is needed, only Windows PowerShell and
# .NET. NEXUS_TRAY=0 on the server keeps it from starting.
#   powershell -NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File cockpit\tools\tray.ps1 -Port 1111 -Python <python.exe>
# -StateFile writes what it shows after each check (the tests read it), -Every sets the check's interval in ms.
param(
    [int]$Port = 1111,
    [string]$Python = "python",
    [string]$ClosedFlag = "",
    [string]$StateFile = "",
    [int]$Every = 10000,
    # a test's icon counts its balloons in the state file and shows none: a test run never tells the trader his server stopped
    [switch]$Quiet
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

# ---- every text the icon shows, in one table. cockpit/tests/test_tray.py reads it on every system and checks each one:
# "Nexus Cockpit: " and the server's short form (48 characters at most) fit the tooltip's 63.
$Text = @{
    prefix   = "Nexus Cockpit: "
    noAnswer = "The server does not answer since {0}"
    waiting  = "Waiting for the server"
    history  = "History: {0}"
    detector = "Detector: {0}"
    alerts   = "Alerts: {0}"
    unknown  = "not known, the server does not answer"
    open     = "Open the Cockpit"
    missed   = "What I missed"
    test     = "Send a test alert"
    pause    = "Pause the system"
    resume   = "Resume the system"
    log      = "Open the log"
    start    = "Start the server"
    restart  = "Restart the server"
    stop     = "Stop the server"
    close    = "Close this icon"
    balloon  = "The server stopped: no detection and no alerts until it runs again."
}
$TIP_MAX = 63     # Windows cuts a tray tooltip at 63 characters
$LINE_MAX = 90    # an information line of the menu, cut at a word
$MISSED_PATH = "/live"  # the Live page: the welcome back strip says what was read back over the break

# ---- the icons: a rounded square in the level's colour, with the level's shape in white. Drawn once each.
Add-Type -Namespace Nexus -Name Native -MemberDefinition '[DllImport("user32.dll")] public static extern bool DestroyIcon(System.IntPtr h);'
$colour = @{ current = "#1e8e3e"; working = "#d97706"; paused = "#6b7280"; stopped = "#c62828" }
function New-StateIcon([string]$hex, [string]$shape) {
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
    $white = [System.Drawing.Brushes]::White
    switch ($shape) {
        "bars" {
            $g.FillRectangle($white, 9, 8, 5, 16); $g.FillRectangle($white, 18, 8, 5, 16)
        }
        "clock" {
            $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), 2.6
            $g.DrawEllipse($pen, 6, 6, 20, 20)
            $g.DrawLine($pen, 16, 16, 16, 9.5); $g.DrawLine($pen, 16, 16, 21, 16)
            $pen.Dispose()
        }
        "!" {
            $g.FillRectangle($white, 13.5, 6, 5, 13); $g.FillEllipse($white, 13.5, 21, 5, 5)
        }
        default {
            $font = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
            $fmt = New-Object System.Drawing.StringFormat
            $fmt.Alignment = "Center"; $fmt.LineAlignment = "Center"
            $g.DrawString("N", $font, $white, (New-Object System.Drawing.RectangleF(0, 1, 32, 32)), $fmt)
        }
    }
    $g.Dispose()
    $h = $bmp.GetHicon()
    $icon = [System.Drawing.Icon]::FromHandle($h).Clone()
    [Nexus.Native]::DestroyIcon($h) | Out-Null
    $bmp.Dispose()
    return $icon
}
$icons = @{}
function Get-Icon([string]$level, [string]$shape) {
    $key = "$level|$shape"
    if (-not $icons.ContainsKey($key)) {
        $hex = $colour[$level]; if (-not $hex) { $hex = $colour.working }
        $icons[$key] = New-StateIcon $hex $shape
    }
    return $icons[$key]
}

# ---- a Berlin time, as the server writes it: 14:05 today, Fri 18:02 in the last week, 3 Dec 18:02 before
$berlinZone = [TimeZoneInfo]::FindSystemTimeZoneById("W. Europe Standard Time")
$inv = [System.Globalization.CultureInfo]::InvariantCulture
function Format-When([int64]$ms) {
    $t = [TimeZoneInfo]::ConvertTime([DateTimeOffset]::FromUnixTimeMilliseconds($ms), $berlinZone)
    $n = [TimeZoneInfo]::ConvertTime([DateTimeOffset]::UtcNow, $berlinZone)
    $days = ($n.Date - $t.Date).Days
    if ($days -eq 0) { return $t.ToString("HH:mm", $inv) }
    if ($days -lt 7) { return $t.ToString("ddd HH:mm", $inv) }
    return $t.ToString("d MMM HH:mm", $inv)
}
function Limit-Line([string]$s, [int]$max) {
    if ($s.Length -le $max) { return $s }
    $cut = $s.Substring(0, $max)
    $sp = $cut.LastIndexOf(" ")
    if ($sp -gt 0) { $cut = $cut.Substring(0, $sp) }
    return $cut.TrimEnd(",", ":", ".")
}

# ---- the server
function Get-Json([string]$path) {
    try { return Invoke-RestMethod -Uri "$base$path" -TimeoutSec 5 -UseBasicParsing } catch { return $null }
}
function Get-Status {
    $s = Get-Json "/api/status"
    if ($null -eq $s -or -not $s.level) { return $null }
    return $s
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
$tray.Icon = Get-Icon "working" "clock"
$tray.Text = $Text.prefix + $Text.waiting
$tray.Visible = $true
$menu = New-Object System.Windows.Forms.ContextMenuStrip

# three lines that only inform: the history, the detector and the alerts
$infoHistory = $menu.Items.Add(($Text.history -f $Text.unknown))
$infoDetector = $menu.Items.Add(($Text.detector -f $Text.unknown))
$infoAlerts = $menu.Items.Add(($Text.alerts -f $Text.unknown))
foreach ($i in @($infoHistory, $infoDetector, $infoAlerts)) { $i.Enabled = $false }
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$open = $menu.Items.Add($Text.open)
$open.Font = New-Object System.Drawing.Font($open.Font, [System.Drawing.FontStyle]::Bold)
$missedItem = $menu.Items.Add($Text.missed)
$pause = $menu.Items.Add($Text.pause)
$testItem = $menu.Items.Add($Text.test)
$logItem = $menu.Items.Add($Text.log)
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$startItem = $menu.Items.Add($Text.start)
$restartItem = $menu.Items.Add($Text.restart)
$stopItem = $menu.Items.Add($Text.stop)
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$quit = $menu.Items.Add($Text.close)
$tray.ContextMenuStrip = $menu

# what the icon shows now: the server's answer, or null while it does not answer
$script:status = $null
$script:shown = "waiting"
$script:paused = $false
# one missed check is not a stopped server (a busy computer, a network change): the icon says the server does not answer
# only when two checks in a row get none (2026-11-12). It says since the first of them.
$script:missed = 0
$script:downSince = $null
$script:seen = $false
# the balloon says the server stopped only when it did: six checks in a row with no answer (a minute) and nothing listening
# on its port. A restart after a code change (cockpit/server changed, the desk starts itself again) or a busy server that
# answers late turns the icon red for those seconds, never with a balloon (2026-12-09: the trader saw it again and again)
$BALLOON_MISSED = 6
$script:ballooned = $false
$script:balloons = 0
function Test-Listening {
    return $null -ne (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1)
}

function Set-Info {
    $rows = @{}
    if ($script:status -and $script:status.rows) { foreach ($r in $script:status.rows) { $rows[[string]$r.key] = [string]$r.text } }
    foreach ($pair in @(@($infoHistory, "history"), @($infoDetector, "detector"), @($infoAlerts, "alerts"))) {
        $t = $rows[$pair[1]]
        if (-not $t) { $t = $Text.unknown }
        $pair[0].Text = Limit-Line ($Text[$pair[1]] -f $t) $LINE_MAX
    }
}
# the menu says what can be done now: a server in a terminal is stopped and started there, not from the icon
function Set-Menu([bool]$askServer) {
    Set-Info
    $down = $null -eq $script:status
    $bg = $false
    if ($askServer -and -not $down) {
        $bg = Test-Background
        $live = Get-Json "/api/live/status"
        if ($null -ne $live) { $script:paused = [bool]$live.paused }
    }
    $pause.Text = if ($script:paused) { $Text.resume } else { $Text.pause }
    $pause.Enabled = -not $down
    $open.Enabled = -not $down
    $testItem.Enabled = -not $down
    $missedItem.Visible = (-not $down) -and ($null -ne $script:status.lastBreak) -and ($null -ne $script:status.lastBreak.strip)  # only while catching up
    $startItem.Visible = $down
    $restartItem.Visible = $bg
    $stopItem.Visible = $bg
}
function Save-State {
    if (-not $StateFile) { return }
    $items = @($menu.Items | Where-Object { $_ -is [System.Windows.Forms.ToolStripMenuItem] -and $_.Available } | ForEach-Object { $_.Text })
    $st = [ordered]@{
        shown = $script:shown; tooltip = $tray.Text; menu = $items; missed = $script:missed; balloons = $script:balloons
        leftClickMenu = ($null -ne $showMenu); at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    }
    $tmp = "$StateFile.tmp"
    [System.IO.File]::WriteAllText($tmp, ($st | ConvertTo-Json -Compress))
    Move-Item -LiteralPath $tmp -Destination $StateFile -Force
}
function Update-Icon {
    $s = Get-Status
    if ($null -eq $s) {
        $script:missed++
        if ($null -eq $script:downSince) { $script:downSince = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
        if ($script:missed -lt 2) { Save-State; return }
        $was = $script:shown
        $script:status = $null
        $script:shown = "down"
        $tray.Icon = Get-Icon "stopped" "!"
        $tray.Text = Limit-Line ($Text.prefix + ($Text.noAnswer -f (Format-When $script:downSince))) $TIP_MAX
        if ($script:seen -and -not $script:ballooned -and $script:missed -ge $BALLOON_MISSED -and -not (Test-Listening)) {
            $script:ballooned = $true
            $script:balloons++
            if (-not $Quiet) { $tray.ShowBalloonTip(5000, "Nexus Cockpit", $Text.balloon, "Warning") }
        }
    } else {
        $script:missed = 0
        $script:ballooned = $false
        $script:downSince = $null
        $script:status = $s
        $script:seen = $true
        $script:shown = [string]$s.level
        $short = [string]$s.short
        if (-not $short) { $short = [string]$s.headline }
        $tray.Icon = Get-Icon ([string]$s.level) ([string]$s.shape)
        $tray.Text = Limit-Line ($Text.prefix + $short) $TIP_MAX
    }
    Set-Menu $false
    Save-State
}

$openCockpit = { Start-Process "http://localhost:$Port/" }
$open.add_Click($openCockpit)
$missedItem.add_Click({ Start-Process "http://localhost:$Port$MISSED_PATH" })
# a left click shows the menu (Microsoft's guide: people expect a left click to show something), after the double click
# time, so that a double click still opens the Cockpit
$showMenu = [System.Windows.Forms.NotifyIcon].GetMethod("ShowContextMenu", [System.Reflection.BindingFlags]"Instance,NonPublic")
$clickTimer = New-Object System.Windows.Forms.Timer
$clickTimer.Interval = [System.Windows.Forms.SystemInformation]::DoubleClickTime
$clickTimer.add_Tick({ $clickTimer.Stop(); if ($showMenu) { $showMenu.Invoke($tray, $null) } })
$tray.add_MouseClick({ param($s, $e) if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { $clickTimer.Stop(); $clickTimer.Start() } })
$tray.add_MouseDoubleClick({ param($s, $e) if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { $clickTimer.Stop(); & $openCockpit } })
$pause.add_Click({
    $body = @{ paused = -not [bool]$script:paused } | ConvertTo-Json -Compress
    try { Invoke-RestMethod -Uri "$base/api/settings" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5 | Out-Null } catch { }
    Update-Icon
})
$testItem.add_Click({
    try { Invoke-RestMethod -Uri "$base/api/alerts/test" -Method Post -Body "{}" -ContentType "application/json" -TimeoutSec 20 | Out-Null } catch { }
})
$logItem.add_Click({
    Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-NoProfile", "-Command", "& `"$Python`" `"$repo\cockpit\tools\background.py`" log" -WorkingDirectory $repo
})
$startItem.add_Click({ Start-Server; Start-Sleep -Seconds 3; Update-Icon })
$restartItem.add_Click({ Stop-Server; Start-Sleep -Seconds 2; Start-Server; Start-Sleep -Seconds 3; Update-Icon })
$stopItem.add_Click({ Stop-Server; Start-Sleep -Seconds 1; Update-Icon })
# closed by Nabil: the server leaves it closed until it next starts (server/tray.py)
$quit.add_Click({
    if ($ClosedFlag) { try { [System.IO.File]::WriteAllText($ClosedFlag, "closed from its menu") } catch { } }
    $timer.Stop(); $tray.Visible = $false; $tray.Dispose(); [System.Windows.Forms.Application]::Exit()
})
$menu.add_Opening({ Set-Menu $true })

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = $Every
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

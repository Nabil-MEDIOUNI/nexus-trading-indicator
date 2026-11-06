"""D173 (plan 19.3), the trader (2026-10-21): "Do I need the browser to get notifications ... Since I have the server running, so
why not?". The page's bell (web/alerts.js) rings only while a page is open; the server keeps detecting with no page, so it says
the news itself: a Windows notification for the setups that started forming (D156, the trader: "I only want the forming trades to
alert"), one per take, all of one detector run in one notification. While a page is open (it polled the live list in the last
90 seconds) the page rings and the server stays quiet. The first run marks what is already forming as seen: no flood at start.
NEXUS_NOTIFY=0 turns it off."""

import json
import logging
import os
import subprocess
import threading
import time

import lab_store

PAGE_QUIET_MS = 90000
_page = {"t": 0}


def page_seen(now_ms=None):
    """The page polled the live list (alerts.js, every 30 seconds while a page is open)."""
    _page["t"] = int(time.time() * 1000) if now_ms is None else now_ms


def page_open(now_ms):
    return now_ms - _page["t"] < PAGE_QUIET_MS


# a Windows toast from Windows PowerShell's own app id, the text passed in the environment (never quoted into the script). Since
# 2026-11-06 it is a ToastGeneric toast that opens the Cockpit when clicked (protocol activation works with this app id), with an
# Open button: the trader no longer has to find the page
_PS = r"""
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null
$e = [System.Security.SecurityElement]
$u = $e::Escape($env:NEXUS_TOAST_URL)
$xml = "<toast activationType='protocol' launch='$u'><visual><binding template='ToastGeneric'><text>" + $e::Escape($env:NEXUS_TOAST_TITLE) + "</text><text>" + $e::Escape($env:NEXUS_TOAST_BODY) + "</text></binding></visual><actions><action content='Open the Cockpit' activationType='protocol' arguments='$u'/></actions></toast>"
$d = New-Object Windows.Data.Xml.Dom.XmlDocument
$d.LoadXml($xml)
$n = [Windows.UI.Notifications.ToastNotification]::new($d)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe').Show($n)
"""


def cockpit_url(path="/"):
    return f"http://localhost:{os.environ.get('NEXUS_PORT', '1111')}{path}"


def windows_toast(title, body, url=None):
    if os.name != "nt":
        return False
    env = dict(
        os.environ,
        NEXUS_TOAST_TITLE=title[:120],
        NEXUS_TOAST_BODY=body[:240],
        NEXUS_TOAST_URL=url or cockpit_url(),
    )
    try:
        subprocess.Popen(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", _PS],
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return True
    except OSError:
        return False


def phone_push(title, body, topic=None, server=None):
    """2026-11-06: the alert on the phone too, through ntfy (a free push service, no account: the topic name is the secret),
    when NEXUS_NTFY_TOPIC names one. Sent in the background, 10 seconds at most, a failure is logged and never stops the
    desk. NEXUS_NTFY_SERVER moves it to another ntfy server."""
    topic = topic or os.environ.get("NEXUS_NTFY_TOPIC")
    if not topic:
        return False
    server = (
        server or os.environ.get("NEXUS_NTFY_SERVER") or "https://ntfy.sh"
    ).rstrip("/")
    data = json.dumps(
        {"topic": topic, "title": title[:120], "message": body[:1000], "priority": 4}
    ).encode("utf-8")

    def post():
        import urllib.request

        try:
            req = urllib.request.Request(
                server, data=data, headers={"Content-Type": "application/json"}
            )
            urllib.request.urlopen(req, timeout=10).close()
        except Exception as e:  # noqa: BLE001 - a phone that does not hear it never stops the desk
            log("the phone alert could not be sent: %s" % str(e)[:160])

    threading.Thread(target=post, daemon=True, name="ntfy").start()
    return True


def log(msg, level=None):
    logging.getLogger("nexus.alerts").log(level or logging.WARNING, msg)


def deliver(title, body, url=None):
    """One alert, everywhere it goes: a note line in the server's terminal, the Windows notification, the phone (if set)."""
    log(f"{title}: {body}", level=25)
    phone_push(title, body)
    return windows_toast(title, body, url)


def _px(p):
    return f"{float(p):.6g}" if isinstance(p, (int, float)) else "-"


def _hm(t):
    if not isinstance(t, (int, float)):
        return ""
    from datetime import datetime
    from zoneinfo import ZoneInfo

    return datetime.fromtimestamp(t / 1000, ZoneInfo("Europe/Berlin")).strftime("%H:%M")


def _family(setup):
    return str(setup or "").replace(" (forming)", "").split(", ")[0]


class Notifier:
    """After each detector run: the forming rows not told yet, one per take, told in one notification (unless a page is open)."""

    def __init__(self, lab_dir, send=None, clock=None):
        self.path = os.path.join(lab_dir, "notified.json")
        self.send = send or deliver
        self.clock = clock or time.time
        self._lock = threading.Lock()
        self.sent = []  # what was told, for the tests and the log

    def _read(self):
        try:
            with open(self.path, encoding="utf-8") as fh:
                return set(json.load(fh))
        except (OSError, ValueError):
            return None

    def _write(self, ids):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(sorted(ids)[-5000:], fh)
        lab_store.replace_file(tmp, self.path)

    def after_book(self, items, bk=None):
        """D177, the trader: "to have 30 notifications in a minute, there has to be some kind of filtering": after each
        detector run, only the trades of Take these, each once a stage (it becomes one to take, it enters), in one
        notification, unless a page is open (it rings itself). The first run marks what is there as told."""
        if os.environ.get("NEXUS_NOTIFY") == "0":
            return None
        # D179, the trader: "alerts from now should be only for the real trades forming/enter/close I'm taking": setting up
        # (Next), entered and closed, of the trader's own trades; the day stopped once. Every other detection is silent.
        steps = []
        for f in items or []:
            b = (f.get("book") or {}).get("book")
            st = (f.get("live") or {}).get("state")
            closed = isinstance((f.get("result") or {}).get("R"), (int, float))
            if b == "next" and st == "forming":
                steps.append((f, "next"))
            elif b is True and st in ("active", "entry") and not closed:
                steps.append((f, "enter"))
            elif b is True and closed:
                steps.append((f, "closed"))
        today = ((bk or {}).get("state") or {}).get("today") or {}
        if today.get("stopped") and today.get("dayStart"):
            steps.append(({"id": f"day|{today['dayStart']}"}, "stopped"))
        with self._lock:
            seen = self._read()
            first = seen is None
            seen = seen or set()
            new = [(f, k) for f, k in steps if f"{f['id']}|{k}" not in seen]
            seen.update(f"{f['id']}|{k}" for f, k in steps)
            self._write(seen)
            if first or not new:
                return None
            if page_open(int(self.clock() * 1000)):
                return None

            def who(f):
                return f"{f.get('coin')} {'long' if f.get('side') == 1 else 'short'}"

            def said(f, k):
                if k == "next":
                    return f"{who(f)}: take it if it enters"
                if k == "enter":
                    st = (f.get("live") or {}).get("state")
                    return f"{who(f)}: {'place your limit order at' if st == 'entry' else 'entered at'} {_px(f.get('entry'))}"
                if k == "closed":
                    r = f["result"]["R"]
                    return f"{who(f)}: {'won' if r > 0 else 'lost'} {r:+.2f}R"
                return "Day stopped: today's loss reached your limit"

            # D180, the trader: "improve the alerts content": each says what to do or what happened, with its prices and minute
            acct = ((bk or {}).get("state") or {}).get("equityPct")

            def detail(f, k):
                if k == "stopped":
                    return "Nothing new until tomorrow, 00:00 Berlin"
                fam = _family(f.get("setup"))
                if k == "enter":
                    return f"Stop {_px(f.get('stop'))}, target {_px(f.get('target'))}. Leave it until one is touched. {fam}"
                if k == "closed":
                    res, r = f["result"], f["result"]["R"]
                    lvl = f.get("target") if r > 0 else f.get("stop")
                    at = _hm(res.get("at"))
                    tail = (
                        f" Account {acct:+.2f}%."
                        if isinstance(acct, (int, float))
                        else ""
                    )
                    return f"{'The target' if r > 0 else 'The stop'} {_px(lvl)} was touched{f' at {at} Berlin' if at else ''}.{tail}"
                return fam

            if len(new) == 1:
                f, k = new[0]
                title = said(f, k)
                body = detail(f, k)
            else:
                title = (
                    f"{len(new)} trades to take"
                    if all(k == "next" for _, k in new)
                    else f"{len(new)} updates on your trades"
                )
                body = ", ".join(said(f, k) for f, k in new[:4]) + (
                    f" and {len(new) - 4} more" if len(new) > 4 else ""
                )
            self.send(title, body)
            self.sent.append((title, body))
            return title, body

    def after_run(self, rows):
        if os.environ.get("NEXUS_NOTIFY") == "0":
            return None
        forming = [
            r
            for r in rows or []
            if isinstance(r, dict)
            and (r.get("live") or {}).get("state") == "forming"
            and "autopsy-forming" in str(r.get("id"))
        ]
        with self._lock:
            seen = self._read()
            first = seen is None
            seen = seen or set()
            new = [r for r in forming if r["id"] not in seen]
            seen.update(r["id"] for r in forming)
            self._write(seen)
            if first or not new:
                return None
            now = int(self.clock() * 1000)
            if page_open(now):
                return None  # the page rings (alerts.js)
            takes = {}
            for r in new:
                takes.setdefault((r.get("coin"), r.get("touchAt")), r)
            one = list(takes.values())

            def who(r):
                return f"{r.get('coin')} {'long' if r.get('side') == 1 else 'short'}"

            if len(one) == 1:
                title, body = f"{who(one[0])} forming", _family(one[0].get("setup"))
            else:
                title = f"{len(one)} setups forming"
                body = ", ".join(who(r) for r in one[:4]) + (
                    f" and {len(one) - 4} more" if len(one) > 4 else ""
                )
            self.send(title, body)
            self.sent.append((title, body))
            return title, body

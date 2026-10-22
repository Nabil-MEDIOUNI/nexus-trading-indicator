"""D173 (plan 19.3), the trader (2026-10-21): "Do I need the browser to get notifications ... Since I have the server running, so
why not?". The page's bell (web/alerts.js) rings only while a page is open; the server keeps detecting with no page, so it says
the news itself: a Windows notification for the setups that started forming (D156, the trader: "I only want the forming trades to
alert"), one per take, all of one detector run in one notification. While a page is open (it polled the live list in the last
90 seconds) the page rings and the server stays quiet. The first run marks what is already forming as seen: no flood at start.
NEXUS_NOTIFY=0 turns it off."""

import json
import os
import subprocess
import threading
import time

PAGE_QUIET_MS = 90000
_page = {"t": 0}


def page_seen(now_ms=None):
    """The page polled the live list (alerts.js, every 30 seconds while a page is open)."""
    _page["t"] = int(time.time() * 1000) if now_ms is None else now_ms


def page_open(now_ms):
    return now_ms - _page["t"] < PAGE_QUIET_MS


# a Windows toast from Windows PowerShell's own app id, the text passed in the environment (never quoted into the script)
_PS = r"""
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
$t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$x = $t.GetElementsByTagName('text')
$x.Item(0).AppendChild($t.CreateTextNode($env:NEXUS_TOAST_TITLE)) > $null
$x.Item(1).AppendChild($t.CreateTextNode($env:NEXUS_TOAST_BODY)) > $null
$n = [Windows.UI.Notifications.ToastNotification]::new($t)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe').Show($n)
"""


def windows_toast(title, body):
    if os.name != "nt":
        return False
    env = dict(os.environ, NEXUS_TOAST_TITLE=title[:120], NEXUS_TOAST_BODY=body[:240])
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


def _family(setup):
    return str(setup or "").replace(" (forming)", "").split(", ")[0]


class Notifier:
    """After each detector run: the forming rows not told yet, one per take, told in one notification (unless a page is open)."""

    def __init__(self, lab_dir, send=None, clock=None):
        self.path = os.path.join(lab_dir, "notified.json")
        self.send = send or windows_toast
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
        os.replace(tmp, self.path)

    def after_book(self, items):
        """D177, the trader: "to have 30 notifications in a minute, there has to be some kind of filtering": after each
        detector run, only the trades of Take these, each once a stage (it becomes one to take, it enters), in one
        notification, unless a page is open (it rings itself). The first run marks what is there as told."""
        if os.environ.get("NEXUS_NOTIFY") == "0":
            return None
        steps = []
        for f in items or []:
            b = (f.get("book") or {}).get("book")
            st = (f.get("live") or {}).get("state")
            closed = isinstance((f.get("result") or {}).get("R"), (int, float))
            if b == "next" and st == "forming":
                steps.append((f, "next"))
            elif b is True and st in ("active", "entry") and not closed:
                steps.append((f, "enter"))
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

            if len(new) == 1:
                f, k = new[0]
                title = (
                    f"{who(f)}: take it if it enters"
                    if k == "next"
                    else f"{who(f)}: entered, in your book"
                )
                body = _family(f.get("setup"))
            else:
                title = f"{len(new)} trades to take"
                body = ", ".join(who(f) for f, _ in new[:4]) + (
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

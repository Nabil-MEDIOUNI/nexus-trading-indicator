"""The trader (2026-10-21): "Do I need the browser to get notifications ... Since I have the server running, so
why not?". The page's bell (web/alerts.js) rings only while a page is open; the server keeps detecting with no page, so it says
the news itself: a Windows notification for the setups that started forming (the trader: "I only want the forming trades to
alert"), one per take, all of one detector run in one notification. Block J (December): the phone gets every alert, page or no
page. The computer stays quiet only while a visible page that rings asked for the live list in the last 90 seconds. The first
run marks what is already forming as seen: no flood at start.
NEXUS_NOTIFY=0 turns it off."""

import json
import logging
import math
import os
import re
import subprocess
import threading
import time

import clock

import reviews_files

PAGE_QUIET_MS = 90000
# Block J: the computer stays quiet only for a page that is visible and can ring. Each such page sends its id with its
# request of the live list (alerts.js, ?ring=<id>), and says at once when it becomes hidden (POST /api/alerts/page). A
# hidden tab counts as no page. The phone gets every alert, page or no page.
_pages = {}  # page id -> the last time (ms) it said it is visible and rings
_pages_lock = threading.Lock()


def page_seen(page="page", now_ms=None):
    """A visible page that rings asked for the live list (alerts.js, every 30 seconds, 10 with an open trade)."""
    with _pages_lock:
        _pages[str(page)[:64]] = clock.now_ms() if now_ms is None else now_ms


def page_hidden(page="page"):
    """The page became hidden or closed: it no longer rings, the server rings the computer."""
    with _pages_lock:
        _pages.pop(str(page)[:64], None)


def pages_reset():
    with _pages_lock:
        _pages.clear()


def page_open(now_ms=None):
    """True while a visible page that rings asked in the last 90 seconds."""
    now_ms = clock.now_ms() if now_ms is None else now_ms
    with _pages_lock:
        for k, t in list(_pages.items()):
            if now_ms - t >= PAGE_QUIET_MS:
                _pages.pop(k, None)
        return bool(_pages)


QUIET_WHY = "A visible page rang it."


# a Windows toast, the text passed in the environment (never quoted into the script). Since 2026-11-06 it is a ToastGeneric
# toast that opens the Cockpit when clicked (protocol activation), with an Open button: the trader no longer has to find the
# page. It is signed by the app id in NEXUS_TOAST_APP (toast_app_id: "Nexus Cockpit" once its Start menu shortcut exists)
_PS = r"""
$ErrorActionPreference = 'Stop'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null
$e = [System.Security.SecurityElement]
$u = $e::Escape($env:NEXUS_TOAST_URL)
$xml = "<toast activationType='protocol' launch='$u'><visual><binding template='ToastGeneric'><text>" + $e::Escape($env:NEXUS_TOAST_TITLE) + "</text><text>" + $e::Escape($env:NEXUS_TOAST_BODY) + "</text></binding></visual><actions><action content='Open the Cockpit' activationType='protocol' arguments='$u'/></actions></toast>"
$d = New-Object Windows.Data.Xml.Dom.XmlDocument
$d.LoadXml($xml)
$n = [Windows.UI.Notifications.ToastNotification]::new($d)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($env:NEXUS_TOAST_APP).Show($n)
"""

# Windows PowerShell's own app id: what signed every toast before the Start menu shortcut
PS_APP_ID = (
    r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"
)
# the Cockpit's own app id, carried by its Start menu shortcut (tools/background.py makes it, npm run background:on)
APP_ID = "NexusCockpit.Desk"
SHORTCUT_NAME = "Nexus Cockpit.lnk"


def shortcut_path():
    """The Start menu shortcut that carries APP_ID (Microsoft: a desktop program raises a toast under its own name only
    through such a shortcut)."""
    return os.path.join(
        os.environ.get("APPDATA") or "",
        "Microsoft",
        "Windows",
        "Start Menu",
        "Programs",
        SHORTCUT_NAME,
    )


def toast_app_id():
    """ "Nexus Cockpit" when its shortcut exists, else Windows PowerShell's name, as before."""
    return APP_ID if os.path.isfile(shortcut_path()) else PS_APP_ID


def cockpit_url(path="/"):
    return f"http://localhost:{os.environ.get('NEXUS_PORT', '1111')}{path}"


def _run_toast(env):
    """Runs the toast's PowerShell and waits for it: (True, None), or (False, why). The tests replace it."""
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", _PS],
            env=env,
            capture_output=True,
            text=True,
            timeout=30,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except (OSError, subprocess.SubprocessError) as e:
        return False, f"PowerShell did not run: {str(e)[:160]}"
    if r.returncode != 0:
        why = (r.stderr or r.stdout or "").strip().splitlines()
        return (
            False,
            f"Windows refused the notification: {(why[0] if why else 'no reason given')[:160]}",
        )
    return True, None


def windows_toast(title, body, url=None):
    """The notification on this computer. Returns (True, None) or (False, why)."""
    if os.name != "nt":
        return False, "This computer is not Windows."
    env = dict(
        os.environ,
        NEXUS_TOAST_TITLE=title[:120],
        NEXUS_TOAST_BODY=body[:240],
        NEXUS_TOAST_URL=url or cockpit_url(),
        NEXUS_TOAST_APP=toast_app_id(),
    )
    env.pop("NEXUS_NTFY_TOPIC", None)  # the secret never goes where it is not needed
    return _run_toast(env)


# the phone push: three tries within two minutes, then written as failed and never sent later
PHONE_TRIES = 3
PHONE_WAITS = (20.0, 40.0)  # seconds between the tries
PHONE_TIMEOUT = 10  # seconds a try waits for ntfy
PHONE_WINDOW_S = 120  # no try starts later than this after the alert was due
_sleep = time.sleep  # the tests replace it


def _scrub(text, topic):
    """A reason in words, the topic never in it (ntfy calls the topic a password)."""
    text = str(text or "")
    return text.replace(topic, "the topic") if topic else text


def _ntfy_post(server, data, timeout):
    """One try. Raises on any failure."""
    import urllib.error
    import urllib.request

    req = urllib.request.Request(
        server, data=data, headers={"Content-Type": "application/json"}
    )
    try:
        urllib.request.urlopen(req, timeout=timeout).close()
    except urllib.error.HTTPError as e:
        e.close()  # its answer closed, then the failure goes on
        raise


def phone_push(title, body, topic=None, server=None, due_s=None):
    """2026-11-06: the alert on the phone too, through ntfy (a free push service, no account: the topic name is the secret),
    when NEXUS_NTFY_TOPIC names one, at high priority. NEXUS_NTFY_SERVER moves it to another ntfy server. Since block J of
    December: three tries within two minutes of the alert, then it is failed, never sent later. Returns what became of it:
    {"way": "phone", "state": "sent" | "failed" | "off", "tries": n, "at": ms, "why": text | None}."""
    topic = topic or os.environ.get("NEXUS_NTFY_TOPIC")
    if not topic:
        return {
            "way": "phone",
            "state": "off",
            "tries": 0,
            "at": clock.now_ms(),
            "why": "No phone topic is set, so the phone gets nothing.",
        }
    server = (
        server or os.environ.get("NEXUS_NTFY_SERVER") or "https://ntfy.sh"
    ).rstrip("/")
    data = json.dumps(
        {"topic": topic, "title": title[:120], "message": body[:1000], "priority": 4}
    ).encode("utf-8")
    start = time.monotonic() if due_s is None else due_s
    why, tries = None, 0
    for i in range(PHONE_TRIES):
        if time.monotonic() - start > PHONE_WINDOW_S:
            why = (
                why + " " if why else ""
            ) + "Two minutes passed, so it is not sent later."
            break
        tries += 1
        try:
            _ntfy_post(server, data, PHONE_TIMEOUT)
            return {
                "way": "phone",
                "state": "sent",
                "tries": tries,
                "at": clock.now_ms(),
                "why": None,
            }
        except Exception as e:  # noqa: BLE001 - a phone that does not hear it never stops the desk
            why = _scrub(str(e), topic)[:160] or type(e).__name__
        if i < PHONE_TRIES - 1:
            _sleep(PHONE_WAITS[min(i, len(PHONE_WAITS) - 1)])
    log(
        "the phone alert could not be sent after %d tries: %s"
        % (tries, _scrub(why, topic))
    )
    return {
        "way": "phone",
        "state": "failed",
        "tries": tries,
        "at": clock.now_ms(),
        "why": _scrub(why, topic).strip(),
    }


def log(msg, level=None):
    logging.getLogger("nexus.alerts").log(level or logging.WARNING, msg)


# ---- the list of every alert and what became of it, in the data folder; the status panel shows its last 20 lines
JOURNAL_NAME = "alerts-sent.jsonl"
JOURNAL_KEEP = 2000
_journal_lock = threading.Lock()


def journal_path():
    import shared

    return os.path.join(shared.JOURNAL_DIR, JOURNAL_NAME)


def write_down(line):
    """One alert and what became of it, one JSON line. The file keeps its last JOURNAL_KEEP lines."""
    path = journal_path()
    with _journal_lock:
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "a", encoding="utf-8") as f:
                f.write(json.dumps(line) + "\n")
            if os.path.getsize(path) > 400_000:
                with open(path, encoding="utf-8") as f:
                    keep = f.readlines()[-JOURNAL_KEEP:]
                tmp = path + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    f.writelines(keep)
                reviews_files.replace_file(tmp, path)
        except OSError as e:
            log(f"the list of alerts could not be written: {e}")
    return line


def last_alerts(n=20):
    """The last n lines of the list of alerts, newest first (the status panel)."""
    try:
        with open(journal_path(), encoding="utf-8") as f:
            rows = f.readlines()[-n:]
    except OSError:
        return []
    out = []
    for r in reversed(rows):
        try:
            out.append(json.loads(r))
        except ValueError:
            continue
    return out


def hm(t):
    """A minute in Berlin time, 14:05."""
    from datetime import datetime
    from zoneinfo import ZoneInfo

    return datetime.fromtimestamp(t / 1000, ZoneInfo("Europe/Berlin")).strftime("%H:%M")


def with_minute(title, at_ms):
    """Every alert text carries its minute in Berlin time, so a late one is never read as fresh."""
    return f"{hm(at_ms)} {title}"


_HM = re.compile(r"([01]\d|2[0-3]):([0-5]\d)")


def _minute_of(s):
    m = _HM.fullmatch(s) if isinstance(s, str) else None
    return int(m.group(1)) * 60 + int(m.group(2)) if m else None


def held_outside_hours(due_ms, hours):
    """Why the phone stays quiet for an alert due at this minute: outside the trader's alert hours ({"from": "08:00",
    "to": "22:00"}, Berlin, the end not inside, a span may pass midnight), else None. No hours, or hours it cannot read:
    never held. The page's chime keeps the same rule, word for word (web/alert-hours.js): tests/test_alert_hours.py and
    tests/alert-hours.test.js hold both to one list of cases."""
    if not isinstance(hours, dict):
        return None
    a, z = hours.get("from"), hours.get("to")
    lo, hi = _minute_of(a), _minute_of(z)
    if lo is None or hi is None or lo == hi:
        return None
    hm_ = hm(due_ms)
    m = int(hm_[:2]) * 60 + int(hm_[3:])
    inside = lo <= m < hi if lo < hi else (m >= lo or m < hi)
    if inside:
        return None
    return f"Outside your alert hours, {a} to {z} Berlin. Kept in the list of alerts for the morning."


def _alert_hours():
    try:
        import settings_store

        return settings_store.load_settings().get("alertHours")
    except Exception:  # noqa: BLE001 - settings that cannot be read hold nothing back
        return None


def deliver(
    title,
    body,
    url=None,
    *,
    kind="alert",
    due=None,
    computer=True,
    quiet_why=None,
    wait=False,
):
    """One alert on its ways: a note line in the server's log, the Windows notification (unless a visible page rings it),
    the phone (always, if a topic is set). Then one line in the list of alerts: when it was due, where it went, when it
    left, or why it did not. In the background unless wait (the test alert): returns the line then."""
    import reviews_replies

    due = int(due if due is not None else clock.now_ms())
    title = reviews_replies.plain_text(with_minute(title, due))
    body = reviews_replies.plain_text(body)
    start = time.monotonic()
    log(f"{title}: {body}", level=25)

    def go():
        ways = []
        if os.environ.get("NEXUS_NOTIFY") == "0":
            off = "Alerts are turned off on this server (NEXUS_NOTIFY=0)."
            ways = [
                {"way": w, "state": "off", "at": None, "why": off}
                for w in ("computer", "phone")
            ]
            return write_down(
                {
                    "due": due,
                    "kind": kind,
                    "title": title,
                    "body": body,
                    "rung": False,
                    "why": off,
                    "ways": ways,
                }
            )
        if computer:
            ok, why = windows_toast(title, body, url)
            ways.append(
                {
                    "way": "computer",
                    "state": "sent" if ok else "failed",
                    "at": clock.now_ms(),
                    "why": why,
                }
            )
        else:
            ways.append(
                {
                    "way": "computer",
                    "state": "quiet",
                    "at": None,
                    "why": quiet_why or "A visible page rings it.",
                }
            )
        # the trader's alert hours (Settings, 08:00 to 22:00 Berlin by default): outside them his phone gets nothing,
        # the line says it was held. The test alert always goes
        held = (
            held_outside_hours(due, _alert_hours())
            if kind in ("trade", "summary")
            else None
        )
        if held:
            ways.append({"way": "phone", "state": "held", "at": None, "why": held})
        else:
            ways.append(phone_push(title, body, due_s=start))
        return write_down(
            {
                "due": due,
                "kind": kind,
                "title": title,
                "body": body,
                "rung": True,
                "ways": ways,
            }
        )

    if wait:
        return go()
    threading.Thread(target=go, daemon=True, name="alert").start()
    return True


def not_rung(title, body, *, kind, due, why):
    """An alert that was due and did not leave: written down with its reason."""
    import reviews_replies

    due = int(due if due is not None else clock.now_ms())
    return write_down(
        {
            "due": due,
            "kind": kind,
            "title": reviews_replies.plain_text(with_minute(title, due)),
            "body": reviews_replies.plain_text(body),
            "rung": False,
            "why": why,
            "ways": [],
        }
    )


def send_test_alert():
    """The test alert (the status panel and the icon): the same road as a real one, its text says "Test". Waits for
    every way and answers for each: sent, or failed with the reason ("off" when no phone topic is set)."""
    line = deliver(
        "Test",
        "Test alert from the Nexus Cockpit. If you read this, this way works.",
        kind="test",
        wait=True,
    )
    return {
        "ok": all(w["state"] == "sent" for w in line["ways"]),
        "ways": {
            w["way"]: {"state": w["state"], "why": w.get("why")} for w in line["ways"]
        },
        "line": line,
    }


def _px(p):
    return f"{float(p):.6g}" if isinstance(p, (int, float)) else "-"


def _hm(t):
    return hm(t) if isinstance(t, (int, float)) else ""


def _family(setup):
    return str(setup or "").replace(" (forming)", "").split(", ")[0]


def _who(f):
    return f"{f.get('coin')} {'long' if f.get('side') == 1 else 'short'}"


# ---- a one-order card (autolab/questioner/forming.md, change 3): a plan of tools/condition-live.js is one limit order he
# sets himself. Word for word the page's (web/forming-text.js): tests/fixtures/forming-text-cases.json holds both.
def _ok(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def _js_num(v):
    """A number as the page writes it (JavaScript's String): 2 not 2.0."""
    v = float(v)
    return str(int(v)) if v.is_integer() and abs(v) < 1e21 else repr(v)


def _px1(p):
    return _js_num(float(f"{float(p):.6g}"))


def _round(x, n):
    return math.floor(x * 10**n + 0.5) / 10**n


def _berlin(t):
    from datetime import datetime
    from zoneinfo import ZoneInfo

    d = datetime.fromtimestamp(t / 1000, ZoneInfo("Europe/Berlin"))
    return {
        "hm": d.strftime("%H:%M"),
        "date": f"{d.day} {_MONTHS[d.month - 1]}",
        "ymd": (d.year, d.month, d.day),
    }


_MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def one_order(f):
    """A row whose plan is a limit or a stop order with its three levels: its alert names them."""
    p = (f or {}).get("plan") or {}
    return (
        p.get("key") in ("limit", "stop")
        and all(_ok(p.get(k)) for k in ("entry", "stop", "target"))
        and p["entry"] != p["stop"]
    )


def _cands(p):
    """A plan's candidates (setups/near7: the order goes to one of them at decideAt, not decided when it rings), or []."""
    c = p.get("candidates")
    if not (isinstance(c, list) and c and _ok(p.get("decideAt"))):
        return []
    return [
        x
        for x in c
        if isinstance(x, dict)
        and isinstance(x.get("coin"), str)
        and _ok(x.get("buy"))
        and _ok(x.get("sell"))
    ]


def forming_title(f, step):
    p = f["plan"]
    c = _cands(p)
    if step == "next" and c:
        kind = "stop" if p.get("key") == "stop" else "limit"
        coins = "coin" if len(c) == 1 else "coins"
        return f"{len(c)} {coins} for one {kind} order at {_berlin(p['decideAt'])['hm']} Berlin, the coin not decided yet"
    # a limit, or a stop entry (a buy stop above the price, a sell stop below it: setups/near7)
    order = f"{'buy' if f.get('side') == 1 else 'sell'} {'stop' if p.get('key') == 'stop' else 'limit'}"
    if step == "near":
        return f"{_who(f)}: price near the {order} at {_px1(p['entry'])}"
    return f"{_who(f)}: set a {order} at {_px1(p['entry'])}"


def forming_detail(f, step, family):
    p, out = f["plan"], []
    if step == "near" and _ok(p.get("nearPrice")) and _ok(p.get("nearMin")):
        m = max(1, int(math.floor(p["nearMin"] + 0.5)))
        atr = (
            f", {_js_num(_round(p['nearAtr'], 1))} ATR of the 5m"
            if _ok(p.get("nearAtr"))
            else ""
        )
        out.append(
            f"Price {_px1(p['nearPrice'])} is about {m} {'minute' if m == 1 else 'minutes'} away{atr}."
        )
    if _ok(p.get("movedFrom")):
        out.append(f"Plan moved from {_px1(p['movedFrom'])} to {_px1(p['entry'])}.")
    r = _round(abs(p["target"] - p["entry"]) / abs(p["entry"] - p["stop"]), 2)
    c = _cands(p)
    if step == "next" and c:

        def one(x):
            b, s = f"buy {_px1(x['buy'])}", f"sell {_px1(x['sell'])}"
            return (
                f"{x['coin']} {b} or {s}"
                if x.get("side") == 1
                else f"{x['coin']} {s} or {b}"
            )

        out.append(f"Nearest its edge now: {', '.join(one(x) for x in c)}.")
        out.append(
            f"The stop is the coin's other price, the target {_js_num(r)}R from the fill."
        )
    else:
        out.append(
            f"Stop {_px1(p['stop'])}, target {_px1(p['target'])}, {_js_num(r)}R to target."
        )
    if _ok(p.get("formedAt")):
        a = _berlin(p["formedAt"])
        z = _berlin(p["endsBy"]) if _ok(p.get("endsBy")) else None
        until = ""
        if z:
            on = "" if z["ymd"] == a["ymd"] else f" on {z['date']}"
            until = f", stands until {z['hm']}{on} at the latest"
        out.append(f"Plan formed at {a['hm']} Berlin{until}.")
    if family:
        out.append(family)
    return " ".join(out)


def _said(f, k):
    if k in ("next", "near") and one_order(f):
        return forming_title(f, k)
    if k == "next":
        return f"{_who(f)}: setting up"
    if k == "enter":
        st = (f.get("live") or {}).get("state")
        return f"{_who(f)}: {_order_kind(f) + ' stands at' if st == 'entry' else 'entered at'} {_px(f.get('entry'))}"
    if k == "closed":
        r = f["result"]["R"]
        return f"{_who(f)}: {'won' if r > 0 else 'lost'} {r:+.2f}R"
    return _who(f)


# the trader: "improve the alerts content": each says what happened, with its prices and minute
def _detail(f, k, acct=None):
    fam = _family(f.get("setup"))
    if k in ("next", "near") and one_order(f):
        return forming_detail(f, k, fam)
    if k == "enter":
        return f"Stop {_px(f.get('stop'))}, target {_px(f.get('target'))}. {fam}"
    if k == "closed":
        res, r = f["result"], f["result"]["R"]
        lvl = f.get("target") if r > 0 else f.get("stop")
        at = _hm(res.get("at"))
        tail = f" Account {acct:+.2f}%." if isinstance(acct, (int, float)) else ""
        return f"{'The target' if r > 0 else 'The stop'} {_px(lvl)} was touched{f' at {at} Berlin' if at else ''}.{tail}"
    return fam


STEP_OLD_MS = (
    15 * 60000
)  # three runs of the detector: one failed run never silences a true alert
RUN_MS = 300000  # the detector's run, on the 5m close


def step_key(f, k):
    """What a step is told once by: a plan read again on a new day is told again (it moved), its near once a reading."""
    p = f.get("plan") or {}
    if k == "near":
        return f"{f['id']}|near|{p.get('readAt') or ''}"
    if k == "next" and _ok(p.get("movedFrom")) and p.get("readAt"):
        return f"{f['id']}|next|{p['readAt']}"
    return f"{f['id']}|{k}"


def live_steps(f):
    """The steps a row of the account says (the trader: "only for the real trades forming/enter/close I'm taking"):
    setting up (Next), near its level (a one-order card with the near warning), entered, closed. A market plan (its
    entry already through the price when it formed) says nothing before it enters: no warning can come before it."""
    b = (f.get("book") or {}).get("book")
    st = (f.get("live") or {}).get("state")
    p = f.get("plan") or {}
    closed = isinstance((f.get("result") or {}).get("R"), (int, float))
    if b == "next" and st == "forming":
        if p.get("atMarket"):
            return []
        return ["next", "near"] if p.get("nearAt") and one_order(f) else ["next"]
    # a proposal that entered is said too, so he can confirm it: it counts only once he does (accounts_api.book_of)
    if b in (True, "proposed") and st in ("active", "entry") and not closed:
        return ["enter"]
    if b is True and closed:
        return ["closed"]
    return []


def step_time(f, k, now_ms):
    """When the step happened: the close's minute, the entry's, the near close, the start of the forming state (else when
    its row first showed). Unknown: now."""
    if k == "near":
        t = (f.get("plan") or {}).get("nearAt")
        return int(t) if isinstance(t, (int, float)) else now_ms
    if k == "closed":
        t = (f.get("result") or {}).get("at")
    elif k == "enter":
        t = f.get("orderAt")
    else:
        t = (f.get("live") or {}).get("since") or f.get("touchAt") or f.get("foundAt")
    return int(t) if isinstance(t, (int, float)) else now_ms


def wake_state():
    """The detector's last wake (ms, None before any) and the break it is reading back (its run's {from, to, final})."""
    import shared

    d = shared.DETECTOR
    return {
        "lastWake": getattr(d, "last_wake", None),
        "run": getattr(d, "run_break", None),
    }


def _order_kind(f):
    """A standing order named by its kind: a stop entry is a stop order, any other a limit order."""
    return "a stop order" if f.get("stopEntry") is True else "a limit order"


def away_text(ended, touched, now_items):
    """The one summary after a break: what ended during it, the price alerts it touched, and what stands now."""
    first = [
        f"{_who(f)} ended at {f['result']['R']:+.2f}R, at {_hm(f['result'].get('at'))}"
        for f in ended
    ] + [
        f"{a['coin']} reached {a['price']:g} at {_hm(a.get('firedAt'))}"
        for a in touched
    ]
    now = []
    for f in now_items:
        b = (f.get("book") or {}).get("book")
        st = (f.get("live") or {}).get("state")
        if b == "next":
            now.append(f"{_who(f)} is setting up")
        elif st == "entry":
            now.append(
                f"{_who(f)} has {_order_kind(f)} at {_px(f.get('entry'))}"
                + (f" since {_hm(f['orderAt'])}" if f.get("orderAt") else "")
            )
        else:
            now.append(f"{_who(f)} is open since {_hm(f.get('orderAt'))}")
    if not first and not now:
        return None
    text = ". ".join(first) + "." if first else "Nothing of yours ended."
    text += (" Now: " + ". ".join(now) + ".") if now else " Now: nothing is open."
    return text


class Notifier:
    """After each detector run: the forming rows not told yet, one per take, told in one notification (the phone always,
    the computer unless a visible page rings it). Block J: a step rings only while it is news. A step from before the
    last wake, or older than 15 minutes, does not ring. A setting up or an entry rings only once its market's candles
    reach the 5m close of the run. After a break, one summary. Every step that does not ring is written down with why."""

    def __init__(
        self, reviews_dir, send=None, clock=None, ready=None, wake=None, alerts=None
    ):
        self.path = os.path.join(reviews_dir, "notified.json")
        self.send = send or deliver
        self.clock = clock or time.time
        self.ready = ready or (lambda coin, at_ms: True)  # its candles reach at_ms
        self.wake = wake or wake_state
        self.alerts = alerts or (
            lambda: []
        )  # the price alerts (price_alerts.load_alerts)
        self.skip = not_rung
        self._lock = threading.Lock()
        self.sent = []  # what was told, for the tests and the log
        self.away = {}  # the trades that ended during the break, for its summary (by id)
        self._why = {}  # the reason last written for a step that waits, so it is written once

    def _read(self):
        # a file held for a moment is waited out: read as missing, every new step would count as old news and never ring
        got = reviews_files.read_json(self.path, None)
        return set(got) if isinstance(got, list) else None

    def _write(self, ids):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(sorted(ids)[-5000:], fh)
        reviews_files.replace_file(tmp, self.path)

    def _held(self, f, k, now, last_wake):
        """Why the step does not ring now, and whether it may ring later (its candles behind), else (None, False)."""
        t = step_time(f, k, now)
        if last_wake and t < last_wake:
            return "It happened during a break. The summary names it.", False
        if now - t > STEP_OLD_MS:
            return "It is older than 15 minutes.", False
        close = now - now % RUN_MS
        if k in ("next", "near", "enter") and not self.ready(f.get("coin"), close):
            return (
                f"Its market's candles do not reach the 5m close of {hm(close)} yet.",
                True,
            )
        return None, False

    def after_book(self, items, bk=None):
        """The trader: "to have 30 notifications in a minute, there has to be some kind of filtering": after each
        detector run, only the trades with a position, each once a stage (it is setting up, it enters), in one
        notification. The first run marks what is there as told."""
        if os.environ.get("NEXUS_NOTIFY") == "0":
            return None
        # the trader: "alerts from now should be only for the real trades forming/enter/close I'm taking": setting up
        # (Next), entered and closed, of the trades in the account. Every other detection is silent.
        steps = [(f, k) for f in items or [] for k in live_steps(f)]
        acct = ((bk or {}).get("state") or {}).get("equityPct")
        now = int(self.clock() * 1000)
        w = self.wake() or {}
        last_wake, run = w.get("lastWake"), w.get("run")
        with self._lock:
            seen = self._read()
            first = seen is None
            seen = seen or set()
            new = []
            for f, k in steps:
                key = step_key(f, k)
                if key in seen:
                    continue
                if first:  # what is there at the very start is not news
                    seen.add(key)
                    continue
                why, later = self._held(f, k, now, last_wake)
                if why is None:
                    seen.add(key)
                    self._why.pop(key, None)
                    new.append((f, k))
                    continue
                if not later:
                    seen.add(key)
                if k == "closed" and last_wake and step_time(f, k, now) < last_wake:
                    self.away[f["id"]] = f
                if self._why.get(key) != why:
                    self._why[key] = why
                    self.skip(
                        _said(f, k),
                        _detail(f, k, acct),
                        kind="trade",
                        due=step_time(f, k, now),
                        why=why,
                    )
            self._write(seen)
            # a plan that formed already near its level is told once, by its near alert (it says the whole plan)
            near_ids = {f["id"] for f, k in new if k == "near"}
            new = [(f, k) for f, k in new if not (k == "next" and f["id"] in near_ids)]
            told = None
            if new:
                told = self._tell(new, acct, now)
            if run and run.get("final"):
                self._summary(items, run, now)
            return told

    def _tell(self, new, acct, now):
        # the phone gets every alert; the computer stays quiet only for a visible page that rings it itself
        computer = not page_open(now)
        if len(new) == 1:
            f, k = new[0]
            title = _said(f, k)
            body = _detail(f, k, acct)
        else:
            title = (
                f"{len(new)} trades to take"
                if all(k in ("next", "near") for _, k in new)
                else f"{len(new)} updates on your trades"
            )
            body = ", ".join(_said(f, k) for f, k in new[:4]) + (
                f" and {len(new) - 4} more" if len(new) > 4 else ""
            )
        self.send(
            title,
            body,
            kind="trade",
            due=now,
            computer=computer,
            quiet_why=None if computer else QUIET_WHY,
        )
        self.sent.append((title, body))
        return title, body

    def _summary(self, items, run, now):
        """After a break, once, on the phone and the computer: what ended during it, the price alerts it touched with
        their minute, and what stands now (a setup that is forming now is in "now"). Nothing of it rings as new."""
        to = run.get("to") or now
        frm = run.get("from") or to - 14 * 86400000
        ended = sorted(
            self.away.values(), key=lambda f: (f.get("result") or {}).get("at") or 0
        )
        self.away = {}
        touched = sorted(
            (
                a
                for a in self.alerts() or []
                if isinstance(a.get("firedAt"), (int, float))
                and frm <= a["firedAt"] < to
            ),
            key=lambda a: a["firedAt"],
        )
        standing = [
            f
            for f in items or []
            if (
                (f.get("book") or {}).get("book") == "next"
                and (f.get("live") or {}).get("state") == "forming"
            )
            or (
                (f.get("book") or {}).get("book") is True
                and f.get("entry")
                and not isinstance((f.get("result") or {}).get("R"), (int, float))
                and (f.get("live") or {}).get("state") in ("active", "entry")
            )
        ]
        text = away_text(ended, touched, standing)
        if text is None:
            return None
        self.send("While you were away", text, kind="summary", due=now, computer=True)
        self.sent.append(("While you were away", text))
        return text

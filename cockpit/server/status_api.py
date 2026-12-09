"""GET /api/status: the one status of the desk (PLATFORM-READY.md block H, the contract in desk_status.py). Built only
from what the server already knows: it asks Kraken nothing. One level and one headline, chosen by desk_status.headline,
and a row for each part: the server, the power, the line to Kraken, the history, the market map, the detector, the
alerts, the tools, each long job and the last break. GET /api/status/log: the last lines of the server's log, for the
panel's "Open the log".

Both pass the server's own guard (only this computer), and refuse a request another site sent (its Origin or its
Sec-Fetch-Site), so no page elsewhere reads the desk's state.

NEXUS_STATUS_FACTS names a JSON file whose keys replace the facts the headline reads (line, lineSince, detector, map,
stopped): the test world's stand in for a keeper that met a dead line or a detector whose run failed. Read only when
set."""

import json
import os
import shutil

import clock
import console_log
import desk_breaks
import desk_status
import history_state
import history_keeper
import http_utils
import line_state
import desk_backup
import first_load_state
import market_candles
import notify
import power
import settings_store
import node_path
import shared
from http_utils import HttpError

DISK_FULL_BYTES = 300 * 10**6  # less free space than this: stopped, the disk is full
LOG_LINES = 200


def refuse_other_site(headers):
    """A request sent by a page of another site is refused, also a GET (http_utils.check_local checks the Origin of a
    change only)."""
    origin = headers.get("Origin")
    if origin is not None:
        import urllib.parse

        parts = urllib.parse.urlsplit(origin)
        host = headers.get("Host", "")
        port = host.rsplit(":", 1)[-1] if ":" in host else ""
        theirs = parts.netloc.rsplit(":", 1)[-1] if ":" in parts.netloc else ""
        if parts.hostname not in http_utils.LOCAL_HOSTS or theirs != port:
            raise HttpError(
                403, "forbidden_origin", "Requests from other sites are not allowed."
            )
    if headers.get("Sec-Fetch-Site") == "cross-site":
        raise HttpError(
            403, "forbidden_origin", "Requests from other sites are not allowed."
        )


def node_tool():
    """Where node was found and its version: node_path looks it up once, the same node the detector and the map run."""
    st = node_path.status()
    return {"path": st["path"], "version": st["version"]}


def pause_facts():
    """(paused, pausedSince ms | None, everResumed): the one place the detector's pause facts come from, the settings
    (settings_store.pause_facts, shared with the icon)."""
    f = settings_store.pause_facts()
    return f["paused"], f["pausedSince"], f["everResumed"]


def tools_row(now):
    """The tools row: where node was found and its version. The one place the merge may wire node_path.status() in."""
    node = node_tool()
    text = (
        f"node {node['version'] or 'of an unknown version'} at {node['path']}."
        if node["path"]
        else node_path.FIX[0].upper() + node_path.FIX[1:] + "."
    )
    return _row("tools", "current" if node["path"] else "stopped", text, now)


def _fake_facts():
    p = os.environ.get("NEXUS_STATUS_FACTS")
    if not p:
        return {}
    try:
        with open(p, encoding="utf-8") as f:
            got = json.load(f)
        return got if isinstance(got, dict) else {}
    except (OSError, ValueError):
        return {}


def _row(key, level, text, at):
    return {"key": key, "level": level, "text": text, "at": at}


def job_text(j, now_ms):
    """A long job in one plain sentence."""
    name = (
        "The first load" if j.get("job") == "first-load" else f"The job {j.get('job')}"
    )
    st = j.get("state")
    if st == "done":
        return f"{name} is done."
    if st == "paused":
        return f"{name} is paused."
    if st == "stopped":
        return f"{name} stopped: {(j.get('reason') or 'no reason given').rstrip('.')}."
    step = history_state.STEP_NAME.get(j.get("step"))
    parts = [f"{name} runs" + (f": {step}" if step else "")]
    if j.get("total"):
        parts.append(f"{j.get('done', 0)} of {j['total']} markets")
    if j.get("current"):
        parts.append(f"{j['current']} in work")
    if j.get("eta") and j["eta"] > now_ms:
        parts.append(history_state.left_until(j["eta"], now_ms))
    return ", ".join(parts) + "."


def no_break(since, now):
    """No break yet, with the day and time the desk began (2026-12-09, the trader: real dates, never a vague one)."""
    if not since:
        return "No break recorded."
    return f"No break since this desk began, {desk_status.when(since, now)}."


def build(now_ms=None):
    """The answer of GET /api/status."""
    now = clock.now_ms() if now_ms is None else now_ms
    fake = _fake_facts()
    total = len(market_candles.kraken_history.PAIRS)
    rows = []

    # the server
    rows.append(
        _row(
            "server",
            "current",
            f"Runs since {desk_status.when(int(shared.STARTED * 1000), now)} on port {shared.PORT}.",
            int(shared.STARTED * 1000),
        )
    )

    # the power
    pw = power.power_source()
    if pw["source"] == "ac":
        ptext, plevel = "Plugged in.", "current"
    elif pw["source"] == "battery":
        pct = f" at {pw['percent']} percent" if pw["percent"] is not None else ""
        ptext, plevel = (
            f"On battery{pct}. With the lid closed on battery, Windows stops the desk.",
            "working",
        )
    else:
        ptext, plevel = "This computer does not say how it is powered.", "current"
    rows.append(_row("power", plevel, ptext, now))

    # the line to Kraken, as the keeper last met it
    ln = line_state.read()
    line, line_since, word = ln["line"], ln["since"], None
    # the keeper's own word, block G: it waits for the line and asks Kraken's status. The status never fails for one
    # part: a keeper that cannot answer says nothing
    try:
        kept = history_keeper.facts()
    except Exception:  # noqa: BLE001
        kept = None
    if kept and kept.get("line") in ("offline", "kraken"):
        line, line_since = kept["line"], kept.get("lineSince") or line_since
        word = (kept.get("kraken") or {}).get("status")
    if "line" in fake:
        line, line_since = fake["line"], fake.get("lineSince", now)
        word = fake.get("krakenStatus")
    warm = os.environ.get("NEXUS_WARM", "1") != "0"
    if line == "offline":
        ltext, llevel = (
            f"This laptop has no internet since {desk_status.when(line_since, now)}.",
            "working",
        )
    elif line == "kraken":
        ltext, llevel = (
            f"Kraken {'is in maintenance' if word == 'maintenance' else 'does not answer'} since "
            f"{desk_status.when(line_since, now)}.",
            "working",
        )
    elif line == "ok":
        ltext, llevel = (
            f"Kraken answers. Last answer {desk_status.when(ln['lastOk'] or line_since or now, now)}.",
            "current",
        )
    elif not warm:
        ltext, llevel = (
            "Not watched: this server keeps no candles (NEXUS_WARM=0).",
            "current",
        )
    else:
        ltext, llevel = "No call to Kraken yet since the start.", "current"
    rows.append(_row("line", llevel, ltext, line_since or now))

    # the history (block E)
    hs = market_candles.history_status()
    hline = dict(hs, behind=hs.get("behind") or [])
    hlevel = {
        "current": "current",
        "off": "current",
        "stopped": "stopped",
    }.get(hline["state"], "working")
    if hline["state"] == "loading" and hline.get("step") == "map":
        hlevel = "current"  # the candles are in: only the map is left, its own row
    if hline["state"] == "absent" and not hs.get("autoStart"):
        hlevel = "stopped"
    rows.append(_row("history", hlevel, hs.get("text") or "", hs.get("at") or now))

    # every page but Help and Settings opens only when this is true (web/status-view.js, the gate): every market loaded,
    # checked and mapped, and its candles current. After a break (the computer off, Kraken silent) the gate says what is
    # caught up and opens by itself (2026-12-09, the trader: "only usable when all markets are ready")
    ready = desk_ready(hline["state"])

    # the market map
    jobs = desk_status.read_jobs()
    if hline["state"] == "loading" and hline["step"] == "map":
        # the count, the market in work and the time left, and a failed try with the next one: the map's own row
        parts = [f"{hline['done']} of {hline['total']} markets"]
        if hline.get("current"):
            parts.append(f"{hline['current']} in work")
        if hline.get("eta") and hline["eta"] > now:
            parts.append(history_state.left_until(hline["eta"], now))
        retry = hline.get("retry") or {}
        failed = (
            f" The last try failed at {desk_status.hm(retry['at'])}, the next is at {desk_status.hm(retry['next'])}."
            if retry.get("at") and retry.get("next")
            else ""
        )
        mtext, mlevel = "Building: " + ", ".join(parts) + "." + failed, "working"
    elif shared.MAP.available():
        mtext, mlevel = "The market map is here and kept current.", "current"
    else:
        mtext, mlevel = "Not built yet. The first load builds it.", "working"
    rows.append(_row("map", mlevel, mtext, now))

    # the detector
    paused, paused_since, ever = pause_facts()
    det = shared.DETECTOR
    last_ok = getattr(det, "last_ok", None) if det else None
    failed_at = (
        getattr(det, "last_error_at", None)
        if det and getattr(det, "last_error", None)
        else None
    )
    dfacts = {
        "paused": paused,
        "pausedSince": paused_since,
        "everResumed": ever,
        "lastCheck": failed_at or last_ok,
        "lastFailed": bool(failed_at),
        "nextCheck": int(det.due(failed_at / 1000) * 1000) if failed_at else None,
    }
    dfacts.update(fake.get("detector") or {})
    if hline["state"] in ("absent", "loading", "stopped") and det is None:
        dtext, dlevel = (
            "Nothing runs yet: the detector starts when the history is here.",
            "working",
        )
    elif det is None and not warm:
        dtext, dlevel = "Off on this server (NEXUS_WARM=0).", "current"
    elif dfacts["paused"] and not dfacts["everResumed"]:
        dtext, dlevel = "Not started yet. Read the settings, then resume.", "paused"
    elif dfacts["paused"]:
        since = (
            f" since {desk_status.when(dfacts['pausedSince'], now)}"
            if dfacts.get("pausedSince")
            else ""
        )
        dtext, dlevel = f"Paused by you{since}. No alert is sent.", "paused"
    elif dfacts["lastFailed"] and dfacts.get("lastCheck"):
        dtext, dlevel = (
            f"The last check failed at {desk_status.hm(dfacts['lastCheck'])}.",
            "working",
        )
    elif dfacts.get("lastCheck"):
        dtext, dlevel = (
            f"Runs every 5 minutes. Last check {desk_status.hm(dfacts['lastCheck'])}.",
            "current",
        )
    else:
        dtext, dlevel = "Runs every 5 minutes. No check yet.", "current"
    rows.append(_row("detector", dlevel, dtext, dfacts.get("lastCheck") or now))

    # the alerts: the last ones, and whether the phone gets them (the topic is a secret: set or not, never its value)
    last = notify.last_alerts(20)
    topic = bool(os.environ.get("NEXUS_NTFY_TOPIC"))
    if os.environ.get("NEXUS_NOTIFY") == "0":
        atext = "Off on this server (NEXUS_NOTIFY=0)."
    else:
        atext = (
            "The phone gets every alert."
            if topic
            else "No phone topic is set, so the phone gets nothing."
        )
    newest = last[0] if last else None
    if newest and isinstance(newest.get("at"), (int, float)):
        atext += f" Last alert {desk_status.when(newest['at'], now)}."
    rows.append(_row("alerts", "current", atext, (newest or {}).get("at") or now))

    # the backup set: the last one, the next, a try under way or one that failed (desk_backup.py)
    blevel, btext, bat = desk_backup.row(now, ready=ready)
    rows.append(_row("backup", blevel, btext, bat))

    # the tools
    rows.append(tools_row(now))

    # each long job
    for j in jobs:
        jlevel = {
            "running": "working",
            "paused": "paused",
            "done": "current",
            "stopped": "stopped",
        }[j["state"]]
        rows.append(
            _row(f"job:{j['job']}", jlevel, job_text(j, now), j.get("updatedAt") or now)
        )

    # the last break
    current_now = hline["state"] in ("current", "off")
    b = desk_breaks.last()
    if b and current_now and b.get("currentAt") is None:
        desk_breaks.tick(now_ms=now, paused=paused, current=True)
        b = desk_breaks.last()
    current_markets = (
        total - len(hs.get("behind") or []) if hline["state"] != "off" else total
    )
    brk = desk_breaks.describe(b, now, current_markets, total)
    rows.append(
        _row(
            "break",
            "current",
            brk["text"] if brk else no_break(desk_breaks.since(), now),
            (brk or {}).get("to") or now,
        )
    )

    # the headline: the facts of every part, in desk_status's order
    facts = {
        "markets": total,
        "line": line if line in ("offline", "kraken") else "ok",
        "lineSince": line_since,
        "krakenStatus": word,
    }
    facts.update(history_state.headline_facts(hline))
    facts["detector"] = dfacts
    try:
        free = shutil.disk_usage(shared.JOURNAL_DIR).free
    except OSError:
        free = None
    if free is not None and free < DISK_FULL_BYTES and not facts.get("stopped"):
        facts.update(stopped="the disk is full", stoppedSince=now)
    if (
        not facts.get("stopped") and node_path.stopped()
    ):  # nothing of the detector or the map runs without node
        facts.update(stopped="node is not found", stoppedSince=now)
    for k in ("map", "stopped", "stoppedSince"):
        if k in fake:
            facts[k] = fake[k]
    if "history" in fake:
        facts["history"] = fake["history"]
    said = desk_status.headline(facts, now)
    return {
        "level": said["level"],
        "word": desk_status.WORD[said["level"]],
        "shape": desk_status.SHAPE[said["level"]],
        "headline": said["headline"],
        "short": said["short"],
        "at": now,
        "since": said["since"],
        "rows": rows,
        "jobs": jobs,
        "lastBreak": brk,
        "history": {
            "state": hs.get("state"),
            "until": hs.get("until"),
            "ends": hs.get("ends") or {},
        },
        "ready": ready,
    }


def desk_ready(history_state=None):
    """True when every market is loaded, checked, mapped and current (the gate's one rule, and the backup's)."""
    if history_state is None:
        history_state = market_candles.history_status().get("state")
    if history_state not in ("current", "off"):
        return False
    if not first_load_state.enabled():
        # a test or a probe: no file opened (a test server holds none), ready unless a job file says a load is under way
        return first_load_state.desk_ready(None)
    local = market_candles.candles().local if market_candles.has_history() else None
    return first_load_state.desk_ready(local, maps=first_load_state.built_maps())


def log_tail(n=LOG_LINES):
    """The last n lines of today's server log, for the panel."""
    p = console_log.log_file()
    try:
        with open(p, encoding="utf-8", errors="replace") as f:
            lines = f.readlines()[-n:]
    except OSError:
        lines = []
    return {"path": p, "lines": [ln.rstrip("\n") for ln in lines]}


def start_watch():
    """The break watch, at the server's start: a break since the last minute it was alive, then a tick every 15 s."""

    def paused():
        return bool(settings_store.load_settings().get("paused"))

    def current():
        return market_candles.history_status().get("state") in ("current", "off")

    desk_breaks.start(paused=paused())
    w = desk_breaks.Watch(paused=paused, current=current)
    w.start()
    return w

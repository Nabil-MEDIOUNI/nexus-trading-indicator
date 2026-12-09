"""Where the history stands, in one plain sentence (PLATFORM-READY.md block E). The footer's line, the status panel's
history row, the server's banner and the headline's history facts all come from here, so they say the same.

Five states:
  absent    not on this computer: no file, or a file with no candle (an empty file is not a history)
  loading   the first load runs, or a market's last weeks are not in yet (it ends before the last archive ends)
  behind    every market is in, some end more than BEHIND_MS ago: the keeper catches up
  current   every market reaches the last minutes
  stopped   the first load stopped, was paused, or ended and nothing starts it again: with its reason

Pure: facts in, a dict out. read_facts() gathers the facts from the history file and the first load's state file."""

import os

import desk_status
import kraken_history

BEHIND_MS = 15 * 60000  # a market whose candles end further back than this is behind
ARCHIVE_END = kraken_history.QUARTERS[-1][
    2
]  # the last archive's end: a market ending before it lacks its last weeks
STEP_NAME = desk_status.STEP_NAME  # one set of words, the headline's and the panel's


def time_left(ms):
    """A time left in plain words, as fine as the estimate is true (2026-12-09, measured on the map: within about 20
    minutes over two hours; "about 2 hours" stood for anything from 1 h 31 to 2 h 29): minutes to the minute under 10,
    to 5 under an hour, to 10 up to 10 hours, then hours, then days."""

    def unit(n, word):
        return f"{n} {word}{'s' if n != 1 else ''}"

    m = max(1, round(ms / 60000))
    if m < 10:
        return f"about {unit(m, 'minute')}"
    if m < 58:
        return f"about {unit(5 * round(m / 5), 'minute')}"
    if m < 10 * 60:
        m = 10 * round(m / 10)
        h, r = divmod(m, 60)
        return f"about {unit(h, 'hour')}" + (f" {unit(r, 'minute')}" if r else "")
    h = round(m / 60)
    if h < 48:
        return f"about {unit(h, 'hour')}"
    return f"about {round(h / 24)} days"


def left_until(eta, now_ms):
    """The time left and its end, a duration never without the clock time it ends at (2026-12-09, the trader: "real dates
    and information and timing"): about 4 hours left, until 23:10."""
    return f"{time_left(eta - now_ms)} left, until {desk_status.when(eta, now_ms)}"


def loading_markets(ends):
    """The markets whose last weeks are not in: no candle at all, or candles that end before the last archive ends.
    Nothing reads across the hole between the archive's end and today."""
    return sorted(c for c, e in ends.items() if not e or e < ARCHIVE_END)


def history_line(f, now_ms):
    """f: {"off": bool, "present": bool (the file exists), "ends": {coin: ms | None}, "job": first load state | None,
    "jobRunning": bool, "autoStart": bool (the server starts the first load by itself)}.
    Returns {"state", "text", "until", "behind": [coins], "loading": [coins], "done", "total", "step", "current",
    "eta", "since", "reason"}."""
    ends = f.get("ends") or {}
    total = len(ends) or len(kraken_history.PAIRS)
    known = [e for e in ends.values() if e]
    job = f.get("job") or None
    out = {
        "state": None,
        "text": "",
        "until": min(known) if known else None,
        "behind": [],
        "loading": [],
        "done": 0,
        "total": total,
        "step": None,
        "current": None,
        "eta": None,
        "since": None,
        "reason": None,
        "autoStart": bool(f.get("autoStart")),
    }
    if f.get("off"):
        out.update(state="off", text="This server reads no history (NEXUS_HISTORY=0).")
        return out
    in_job = bool(job) and job.get("state") != "done"
    # a job stopped, paused by the trader, or begun and ended without a word with nothing to start it again
    if in_job and (
        job.get("state") in ("stopped", "paused")
        or (not f.get("jobRunning") and not f.get("autoStart"))
    ):
        if job.get("state") == "paused":
            why = "you paused the first load"
        elif job.get("state") == "stopped":
            why = (job.get("reason") or "the first load stopped").rstrip(".")
        else:
            why = "the first load ended early. Start it again with npm run first-load"
        out.update(
            state="stopped",
            text=f"Stopped: {why}.",
            reason=why,
            since=job.get("updatedAt"),
            done=job.get("done", 0),
            total=job.get("total", total),
            step=job.get("step"),
        )
        return out
    if not known and not in_job:
        text = "The history is not on this computer yet."
        if f.get("autoStart"):
            text += " The first load starts by itself."
        elif not f.get("jobRunning"):
            text += " Start the first load with npm run first-load."
        out.update(state="absent", text=text)
        return out
    loading = loading_markets(ends)
    if in_job or loading:
        step = job.get("step") if in_job else None
        done = job.get("done", 0) if in_job else total - len(loading)
        tot = job.get("total", total) if in_job else total
        current = job.get("current") if in_job else None
        eta = job.get("eta") if in_job else None
        retry = job.get("retry") if in_job else None
        parts = [STEP_NAME[step]] if step in STEP_NAME else []
        parts.append(f"{done} of {tot} markets")
        if current:
            parts.append(f"{current} in work")
        if eta and eta > now_ms:
            parts.append(left_until(eta, now_ms))
        failed = (
            f" The last try failed at {desk_status.hm(retry['at'])}, the next is at {desk_status.hm(retry['next'])}."
            if retry and retry.get("at") and retry.get("next")
            else ""
        )
        # the map step: every market is in and checked, only the map is left (2026-12-09, the trader read "Loading the
        # history" beside a headline that said it is current). The map's row says the count
        text = (
            "Current: every market is in and checked against Kraken's own candles. The map is building."
            if step == "map"
            else "Loading the history: " + ", ".join(parts) + "." + failed
        )
        out.update(
            state="loading",
            text=text,
            retry=retry,
            loading=loading,
            done=done,
            total=tot,
            step=step,
            current=current,
            eta=eta if eta and eta > now_ms else None,
            since=job.get("startedAt") if in_job else None,
        )
        return out
    behind = sorted(c for c, e in ends.items() if now_ms - e > BEHIND_MS)
    if behind:
        n = len(behind)
        reach = desk_status.when(out["until"], now_ms)
        out.update(
            state="behind",
            text=f"Catching up: {n} of {total} markets {'are' if n != 1 else 'is'} behind. The candles reach {reach}.",
            behind=behind,
            done=total - n,
            since=out["until"],
        )
        return out
    out.update(
        state="current",
        text=f"Current: every market has its candles to {desk_status.when(out['until'], now_ms)}.",
        done=total,
    )
    return out


def answer(facts, now_ms):
    """GET /api/history/status: the fields of before (available, until, behind, markets) and the line's own."""
    line = history_line(facts, now_ms)
    ends = facts.get("ends") or {}
    late = {c: e for c, e in ends.items() if not e or now_ms - e > BEHIND_MS}
    return {
        "available": bool(line["until"]),
        "until": line["until"],
        "behind": sorted(late),
        "markets": len(ends) or len(kraken_history.PAIRS),
        **{
            k: line[k]
            for k in (
                "state",
                "text",
                "loading",
                "done",
                "total",
                "step",
                "current",
                "eta",
                "since",
                "reason",
                "autoStart",
            )
        },
        "retry": line.get("retry"),
        # how far each market that is not current reaches: a chart of one says "Candles to Fri 18:02"
        "ends": late,
        "at": now_ms,
    }


def headline_facts(line):
    """The history's part of desk_status.headline's facts. A stopped history is the headline's own stop. While the first
    load builds the map, the candles are in: the headline says the map is building."""
    st = line["state"]
    if st == "off":
        return {"history": {"state": "off"}}
    if st == "stopped":
        return {"stopped": line["reason"], "stoppedSince": line["since"]}
    if st == "loading" and line["step"] == "map":
        return {
            "history": {"state": "current"},
            "map": {
                "building": True,
                "done": line["done"],
                "total": line["total"],
                "retry": line.get("retry"),
            },
        }
    if st == "absent" and not line.get("autoStart"):
        return {
            "stopped": "the history is not on this computer. Start the first load with npm run first-load",
            "stoppedSince": None,
        }
    if st in ("absent", "loading"):
        return {
            "history": {
                "state": st,
                "step": line.get(
                    "step"
                ),  # the headline names it (desk_status.headline)
                "done": line["done"],
                "total": line["total"],
                "since": line["since"],
            }
        }
    if st == "behind":
        return {
            "history": {
                "state": "behind",
                "behind": len(line["behind"]),
                "since": line["since"],
            }
        }
    return {"history": {"state": "current"}}


def read_facts(local=None, off=False, coins=None):
    """The facts of history_line from this computer: the history file (local, an open kraken_history.History or None),
    the first load's state file and its lock."""
    import first_load_state

    if off:
        return {"off": True}
    coins = list(coins or kraken_history.PAIRS)
    ends = {}
    for c in coins:
        try:
            ends[c] = local.covered_until(c) if local is not None else None
        except Exception:  # noqa: BLE001 - a market that cannot be read counts as not in
            ends[c] = None
    # read fresh: this runs only when the answer is built again, on a change of the files or once a minute (2026-12-08:
    # a job written after the last answer was not seen for the 5 seconds first_load_state keeps its read)
    job = first_load_state.read(fresh=True)
    running = (
        first_load_state.running() if job and job.get("state") != "done" else False
    )
    return {
        "off": False,
        "present": os.path.exists(kraken_history.default_db()),
        "ends": ends,
        "job": job,
        "jobRunning": running,
        "autoStart": first_load_state.enabled(),
    }

"""score_check.py: the second, independent recompute of item s0.8 (today's score), built from the definition alone, that is
09_concepts/rules.md sections 1, 2 and 4, without reading 01_audit/score.py. Written 2026-10-26 (the second attempt, the
first attempt was written in the same session as score.py and was moved aside unread to
%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/prev/).

What it does. Every trade of 04_setups/found.json is re priced: the market entry fills at the open of the 1m Kraken candle
2 minutes after the signal's close (orderAt is the first millisecond after the deciding 5m or 15m candle closed, so the
wanted candle opens at orderAt plus 2 minutes). The stop and the target stay where found.json put them. The stop counts on a
touch to the tick and fills at the stop price, the target on a trade through by one tick (the touch count is kept beside
it), a 1m candle touching both is the stop, no time exit, no result after 43,200 minutes of candles. A trade whose entry
already sits at or beyond its stop, or at or beyond its target, is skipped. Your trades are the ones whose entry minute is
from 06:00 to 24:00 Berlin (the real Berlin clock through zoneinfo) with a stop within 3 percent of the entry. The account
is 06_picks/accounts.py simulate, the one account simulation of the research, on your trades sorted by the signal's
orderAt (ties by the tighter stop, then the coin's name), per set: the learning years found.json holds (2022-10-25 to
2026-04-25), the used up months (2026-04-25 to 2026-10-25) and everything. Passes per year are the passes over the set's
span in years of 365.25 days.

An empty entry minute. Kraken writes a 1m candle only when a trade happened, so the wanted minute may hold no candle. The
main reading ("next") enters at the open of the next traded candle within an hour, else the trade is skipped, because a
market order fills at the next trade. A second reading ("quiet", rules.md section 5: an empty minute is a quiet market at
the previous close) enters at the previous close in the wanted minute and plays out from the next traded candle. Both are
written, the cards of both are reported, and the comparison with score.json names which one agrees.

Two account orderings are written beside each other: by the signal's orderAt (the main one, the task's wording) and by the
entry minute. Only the main one is compared card by card.

How to run (the history is opened read only, nothing is written to it):
    python -I cockpit/research/autopsy/09_concepts/01_audit/score_check.py                 replay then compare
    python -I ... score_check.py --phase replay        the replay only (about two minutes, run it detached)
    python -I ... score_check.py --phase compare       the comparison with score.json from the replay file
    python -I ... score_check.py --limit 40            a smoke test on 40 trades per coin (writes score_check_smoke.json)
Detached through the one queue:
    powershell -NoProfile -File cockpit/research/autopsy/09_concepts/run_detached.ps1 -Name score-check
        -Cmd "python -I cockpit/research/autopsy/09_concepts/01_audit/score_check.py"

What it writes, under %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/ (never OneDrive):
    score_check.json           every trade under both readings, the cards of every set under both readings and orderings
    score_check_compare.json   the agreement with score.json, trade by trade and card by card, with every difference listed
    score_check_tables.md      the markdown tables quoted by 01_audit/score_check.md
"""

import argparse
import datetime as dt
import hashlib
import json
import os
import sqlite3
import sys
import time
from zoneinfo import ZoneInfo

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
AUTOPSY = os.path.abspath(os.path.join(HERE, "..", ".."))
FOUND = os.path.join(AUTOPSY, "04_setups", "found.json")
sys.path.insert(0, os.path.join(AUTOPSY, "06_picks"))
import accounts  # noqa: E402

LOCAL = os.environ.get("LOCALAPPDATA", "")
HISTORY = os.path.join(LOCAL, "nexus-cockpit", "kraken-history.sqlite")
CONCEPTS = os.environ.get("CONCEPTS_OUT") or os.path.join(
    LOCAL, "nexus-cockpit", "research", "concepts"
)
OUT_DIR = os.path.join(CONCEPTS, "audit")
OUT_JSON = os.path.join(OUT_DIR, "score_check.json")
OUT_COMPARE = os.path.join(OUT_DIR, "score_check_compare.json")
OUT_TABLES = os.path.join(OUT_DIR, "score_check_tables.md")
SCORE_JSON = os.path.join(OUT_DIR, "score.json")

BERLIN = ZoneInfo("Europe/Berlin")
UTC = dt.timezone.utc
MIN = 60_000
DELAY_MIN = 2
MAX_MIN = 43_200
MAX_STOP_PCT = 3.0
FIRST_HOUR = 6
GAP_MIN = 60
CHUNK = 4096

SETS = [
    (
        "learning",
        "2022-10-25",
        "2026-04-25",
        "the learning years found.json holds (2022-10-25 to 2026-04-25)",
    ),
    (
        "used",
        "2026-04-25",
        "2026-10-25",
        "the used up months (2026-04-25 to 2026-10-25)",
    ),
    (
        "all",
        "2022-10-25",
        "2026-10-25",
        "everything found.json holds (2022-10-25 to 2026-10-25)",
    ),
]

S_YOURS = "yours"
S_HOURS = "not yours: the entry is before 06:00 Berlin"
S_STOP3 = "not yours: the stop is beyond 3 percent"
S_TGT = "skipped: the target was already passed at the entry"
S_STP = "skipped: the stop was already reached at the entry"
S_NOC = "skipped: no 1m candle within an hour of the entry minute"
S_NORES = "no result within 43,200 minutes"
SKIPPED = ("targetPassed", "stopReached", "noCandle", "noResult")


def ms_of(day):
    return int(
        dt.datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=UTC).timestamp() * 1000
    )


def berlin_of(ms):
    return dt.datetime.fromtimestamp(ms / 1000, BERLIN)


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def git_commit():
    try:
        import subprocess

        return subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=AUTOPSY,
            capture_output=True,
            text=True,
        ).stdout.strip()
    except Exception:
        return ""


def open_history():
    uri = "file:" + HISTORY.replace("\\", "/") + "?mode=ro"
    return sqlite3.connect(uri, uri=True)


def load_candles(con, coin, t0, t1):
    rows = con.execute(
        "SELECT t, o, h, l, c FROM m1 WHERE pair = ? AND t >= ? AND t <= ? ORDER BY t",
        (coin, t0, t1),
    ).fetchall()
    arr = np.array(rows, dtype=np.float64).reshape(-1, 5)
    return arr[:, 0].astype(np.int64), arr[:, 1], arr[:, 2], arr[:, 3], arr[:, 4]


def first_hits(side, stop, target, H, L, s, e):
    """First candle index from s (included) to e (excluded) that touches the stop, trades through the target by one tick,
    and touches the target. None where it never happens."""
    fs = ft = fo = None
    for a in range(s, e, CHUNK):
        b = min(a + CHUNK, e)
        h, l = H[a:b], L[a:b]  # noqa: E741
        if side > 0:
            ms, mt, mo = l <= stop, h > target, h >= target
        else:
            ms, mt, mo = h >= stop, l < target, l <= target
        if fs is None and ms.any():
            fs = a + int(np.argmax(ms))
        if ft is None and mt.any():
            ft = a + int(np.argmax(mt))
        if fo is None and mo.any():
            fo = a + int(np.argmax(mo))
        if fs is not None and ft is not None:
            break
    return fs, ft, fo


def resolve(fs, fx):
    """The exit between the stop index and a target index: the stop wins a tie and wins when the target never comes."""
    if fs is None and fx is None:
        return None, None
    if fx is None or (fs is not None and fs <= fx):
        return "stop", fs
    return "target", fx


def replay_one(tr, T, O, H, L, C, reading):  # noqa: E741
    side, stop, target = tr["side"], float(tr["stop"]), float(tr["target"])
    want = tr["orderAt"] + DELAY_MIN * MIN
    n = len(T)
    i = int(np.searchsorted(T, want, "left"))
    rec = {"wantAt": want}
    if i < n and T[i] == want:
        entry_at, entry, start = int(T[i]), float(O[i]), i
    elif reading == "next":
        if i >= n or T[i] - want > GAP_MIN * MIN:
            rec["status"] = S_NOC
            return rec
        entry_at, entry, start = int(T[i]), float(O[i]), i
    else:
        if i == 0:
            rec["status"] = S_NOC
            return rec
        entry_at, entry, start = want, float(C[i - 1]), i
    rec.update(entryAt=entry_at, entry=entry, lateMin=(entry_at - want) // MIN)
    risk = (entry - stop) * side
    rec["stopPct"] = abs(entry - stop) / entry * 100.0
    if risk <= 0:
        rec["status"] = S_STP
        return rec
    if (target - entry) * side <= 0:
        rec["status"] = S_TGT
        return rec
    b = berlin_of(entry_at)
    rec["berlin"] = b.strftime("%Y-%m-%d %H:%M")
    if b.hour < FIRST_HOUR:
        rec["status"] = S_HOURS
    elif rec["stopPct"] > MAX_STOP_PCT:
        rec["status"] = S_STOP3
    else:
        rec["status"] = S_YOURS
    end = int(np.searchsorted(T, entry_at + MAX_MIN * MIN, "right"))
    fs, ft, fo = first_hits(side, stop, target, H, L, start, end)
    exit_kind, idx = resolve(fs, ft)
    touch_kind, _ = resolve(fs, fo)
    if exit_kind is None:
        rec["status"] = S_NORES
        return rec
    exit_price = stop if exit_kind == "stop" else target
    rec.update(
        exit=exit_kind,
        exitAt=int(T[idx]),
        R=(exit_price - entry) * side / risk,
        exitOnTouch=touch_kind,
        minutes=(int(T[idx]) - entry_at) // MIN,
    )
    return rec


def phase_replay(limit=0, out_json=OUT_JSON):
    t_all = time.time()
    found = json.load(open(FOUND, encoding="utf-8"))
    by_coin = {}
    for tr in found:
        by_coin.setdefault(tr["coin"], []).append(tr)
    con = open_history()
    out_trades = []
    close_check = {
        "entryEqualsSignalClose": 0,
        "noCandleInSignalMinute": 0,
        "differs": 0,
    }
    for coin in sorted(by_coin):
        trades = sorted(by_coin[coin], key=lambda t: t["orderAt"])
        if limit:
            trades = trades[:limit]
        t0 = trades[0]["orderAt"] - 2 * 86_400_000
        t1 = trades[-1]["orderAt"] + (MAX_MIN + GAP_MIN + 10) * MIN
        tick = time.time()
        T, O, H, L, C = load_candles(con, coin, t0, t1)  # noqa: E741
        for tr in trades:
            j = int(np.searchsorted(T, tr["orderAt"] - MIN, "left"))
            if j < len(T) and T[j] == tr["orderAt"] - MIN:
                if abs(float(C[j]) - float(tr["entry"])) <= 1e-12 * max(
                    1.0, abs(tr["entry"])
                ):
                    close_check["entryEqualsSignalClose"] += 1
                else:
                    close_check["differs"] += 1
            else:
                close_check["noCandleInSignalMinute"] += 1
            out_trades.append(
                {
                    "id": tr["id"],
                    "coin": coin,
                    "side": tr["side"],
                    "tf": tr["tf"],
                    "setup": tr["setup"],
                    "family": tr["setup"].split(",")[0],
                    "orderAt": tr["orderAt"],
                    "foundEntry": tr["entry"],
                    "stop": tr["stop"],
                    "target": tr["target"],
                    "foundExit": tr["result"]["exit"],
                    "foundR": tr["result"]["R"],
                    "next": replay_one(tr, T, O, H, L, C, "next"),
                    "quiet": replay_one(tr, T, O, H, L, C, "quiet"),
                }
            )
        print(
            f"{coin}: {len(T):,} candles, {len(trades):,} trades, {time.time() - tick:.1f} s",
            flush=True,
        )
    con.close()
    cards = {}
    for reading in ("next", "quiet"):
        for ordering in ("orderAt", "entryAt"):
            cards[f"{reading}:{ordering}"] = {
                s[0]: card_for(out_trades, reading, ordering, *s) for s in SETS
            }
    counts = {r: count_status(out_trades, r) for r in ("next", "quiet")}
    result = {
        "item": "s0.8-check",
        "written": dt.datetime.now(UTC).isoformat(),
        "commit": git_commit(),
        "foundSha256": sha256_of(FOUND),
        "history": HISTORY,
        "limitPerCoin": limit,
        "rules": {
            "delayMinutes": DELAY_MIN,
            "entry": "the open of the 1m candle at orderAt plus 2 minutes (next: the next traded candle within an hour, quiet: the previous close in the wanted minute)",
            "stop": "on a touch to the tick, filled at the stop price",
            "target": "on a trade through by one tick, filled at the target price (exitOnTouch beside it)",
            "both": "a candle touching both counts the stop",
            "maxMinutes": MAX_MIN,
            "maxStopPct": MAX_STOP_PCT,
            "hoursBerlin": [FIRST_HOUR, 24],
            "account": "06_picks/accounts.py simulate, your trades sorted by orderAt, ties by the tighter stop then the coin",
        },
        "sets": {s[0]: {"from": s[1], "to": s[2], "label": s[3]} for s in SETS},
        "closeCheck": close_check,
        "counts": counts,
        "foundExitAgrees": {
            r: sum(1 for t in out_trades if t[r].get("exit") == t["foundExit"])
            for r in ("next", "quiet")
        },
        "cards": cards,
        "trades": out_trades,
        "seconds": round(time.time() - t_all, 1),
    }
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(result, f)
    print(f"wrote {out_json} in {result['seconds']} s")
    print("close check", close_check, "found exit agrees", result["foundExitAgrees"])
    for reading in ("next", "quiet"):
        print(reading, counts[reading])
        for s in SETS:
            print(
                " ",
                reading,
                "by orderAt",
                s[0],
                one_line(cards[f"{reading}:orderAt"][s[0]]["system"]),
            )
    return result


def count_status(trades, reading):
    c = {}
    for t in trades:
        k = t[reading].get("status")
        c[k] = c.get(k, 0) + 1
    return c


def yours_in(trades, reading, set_from, set_to):
    lo, hi = ms_of(set_from), ms_of(set_to)
    out = []
    for t in trades:
        r = t[reading]
        if r.get("status") == S_YOURS and lo <= t["orderAt"] < hi:
            out.append(t)
    return out


def taken_sequence(rows):
    """The trades the account takes, in order, for the streak and the drop only. The deciding account numbers come from
    accounts.simulate. The count of this sequence is checked against simulate's count."""
    taken, open_until, day, day_loss = [], -1, None, 0.0
    for r in rows:
        d = accounts.day_of(r["orderAt"])
        if d != day:
            day, day_loss = d, 0.0
        if r["orderAt"] < open_until or day_loss <= -accounts.DAY_STOP:
            continue
        open_until = r["result"]["at"]
        taken.append(r["result"]["R"])
        if r["result"]["R"] < 0:
            day_loss += r["result"]["R"] * accounts.RISK
    return taken


def streak_and_drop(rs):
    streak = best = 0
    peak = cum = drop = 0.0
    for r in rs:
        streak = streak + 1 if r < 0 else 0
        best = max(best, streak)
        cum += r
        peak = max(peak, cum)
        drop = max(drop, peak - cum)
    return best, drop


def card_for(trades, reading, ordering, name, set_from, set_to, label):
    mine = yours_in(trades, reading, set_from, set_to)
    rows = []
    for t in mine:
        r = t[reading]
        at = t["orderAt"] if ordering == "orderAt" else r["entryAt"]
        rows.append(
            {
                "orderAt": at,
                "coin": t["coin"],
                "stopPct": r["stopPct"],
                "result": {"R": r["R"], "at": r["exitAt"]},
            }
        )
    rows.sort(key=lambda x: (x["orderAt"], x["stopPct"], x["coin"]))
    sim = accounts.simulate(rows)
    seq = taken_sequence(rows)
    streak, drop = streak_and_drop(seq)
    span_days = (ms_of(set_to) - ms_of(set_from)) / 86_400_000
    winners = sum(1 for t in mine if t[reading]["R"] > 0)
    total_r = sum(t[reading]["R"] for t in mine)
    days = {berlin_of(t[reading]["entryAt"]).date() for t in mine}
    fam = {}
    for t in mine:
        f = fam.setdefault(t["family"], {"trades": 0, "winners": 0, "totalR": 0.0})
        f["trades"] += 1
        f["winners"] += 1 if t[reading]["R"] > 0 else 0
        f["totalR"] += t[reading]["R"]
    system = {
        "trades": len(mine),
        "winners": winners,
        "losers": len(mine) - winners,
        "winRate": winners / len(mine) if mine else None,
        "totalR": total_r,
        "rPerTrade": total_r / len(mine) if mine else None,
        "days": len(days),
        "touchWinners": sum(
            1 for t in mine if t[reading].get("exitOnTouch") == "target"
        ),
        "taken": sim["trades"],
        "takenWon": sim["won"],
        "takenSequenceCount": len(seq),
        "takenTotalR": sum(seq),
        "passed": sim["passed"],
        "failed": sim["failed"],
        "open": sim["open"],
        "spanDays": span_days,
        "passesPerYear": sim["passed"] / (span_days / 365.25),
        "failsPerYear": sim["failed"] / (span_days / 365.25),
        "daysPerPass": sim["daysPerPass"],
        "daysPerFail": sim["daysPerFail"],
        "longestLosingStreak": streak,
        "deepestDropR": drop,
        "byYear": sim["byYear"],
    }
    return {
        "label": label,
        "from": set_from,
        "to": set_to,
        "system": system,
        "families": fam,
    }


def one_line(s):
    wr = f"{s['winRate'] * 100:.1f}" if s["winRate"] is not None else "none"
    return (
        f"{s['trades']:,} trades, {s['winners']:,} winners, {wr} percent, {s['totalR']:.1f}R, "
        f"taken {s['taken']:,} (sequence {s['takenSequenceCount']:,}), passes {s['passed']}, fails {s['failed']}, "
        f"open {s['open']}, {s['passesPerYear']:.1f} per year, streak {s['longestLosingStreak']}, drop {s['deepestDropR']:.1f}R"
    )


def canon(status):
    """One short word per status, so the two scripts' wordings can be compared."""
    if status is None:
        return "none"
    s = status.lower()
    if s == "yours":
        return "yours"
    if "no 1m candle" in s or "no candle" in s:
        return "noCandle"
    if "06:00" in s or "hour" in s:
        return "hours"
    if "3 percent" in s or "beyond 3" in s:
        return "stop3"
    if "target" in s:
        return "targetPassed"
    if "stop was already" in s or "stop is already" in s:
        return "stopReached"
    if "no 1m candle" in s or "no candle" in s:
        return "noCandle"
    if "43,200" in s or "no result" in s:
        return "noResult"
    return "other: " + status


def their_status(d):
    if d.get("yours") is True:
        return "yours"
    if d.get("notYours"):
        return d["notYours"]
    if d.get("skip"):
        return d["skip"]
    if d.get("exit") is None:
        return "no result"
    return None


def near(a, b, rel=1e-9):
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= rel * max(1.0, abs(a), abs(b))


def fmt_pct(v):
    return "none" if v is None else f"{v * 100:.1f}"


def fmt_num(v, nd=1):
    if v is None:
        return "none"
    if isinstance(v, int):
        return f"{v:,}"
    return f"{v:,.{nd}f}"


def phase_compare(in_json=OUT_JSON):
    mine = json.load(open(in_json, encoding="utf-8"))
    theirs = json.load(open(SCORE_JSON, encoding="utf-8"))
    their_by_id = {t["id"]: t for t in theirs["trades"]}
    key = str(DELAY_MIN)
    out = {
        "written": dt.datetime.now(UTC).isoformat(),
        "scoreJsonWritten": theirs.get("written"),
        "trades": {},
        "cards": {},
    }
    for reading in ("next", "quiet"):
        agree = {
            "ids": 0,
            "status": 0,
            "entryAt": 0,
            "entry": 0,
            "exit": 0,
            "R": 0,
            "yoursBoth": 0,
            "winnerBoth": 0,
        }
        diffs = {}
        examples = []
        for t in mine["trades"]:
            o = their_by_id.get(t["id"])
            if o is None:
                diffs["missing in score.json"] = (
                    diffs.get("missing in score.json", 0) + 1
                )
                continue
            agree["ids"] += 1
            m, d = t[reading], o["delays"][key]
            cm, ct = canon(m.get("status")), canon(their_status(d))
            same_status = cm == ct
            same_entry_at = m.get("entryAt") == d.get("entryAt")
            same_entry = near(m.get("entry"), d.get("entry"))
            same_exit = m.get("exit") == d.get("exit") and m.get("exitAt") == d.get(
                "exitAt"
            )
            same_r = near(m.get("R"), d.get("R"))
            if same_status and cm in SKIPPED:
                # a skipped trade has no entry, no exit and no R, so only its status is compared
                same_entry_at = same_entry = same_exit = same_r = True
            agree["status"] += same_status
            agree["entryAt"] += same_entry_at
            agree["entry"] += same_entry
            agree["exit"] += same_exit
            agree["R"] += same_r
            if cm == "yours" and ct == "yours":
                agree["yoursBoth"] += 1
                agree["winnerBoth"] += (m["R"] > 0) == (d["R"] > 0)
            if not (
                same_status and same_entry_at and same_entry and same_exit and same_r
            ):
                k = f"mine {cm}, theirs {ct}"
                if same_status:
                    parts = []
                    if not same_entry_at:
                        parts.append("entry minute")
                    if not same_entry:
                        parts.append("entry price")
                    if not same_exit:
                        parts.append("exit")
                    if not same_r:
                        parts.append("R")
                    k += ": " + " and ".join(parts) + " differ"
                diffs[k] = diffs.get(k, 0) + 1
                if len(examples) < 40:
                    examples.append(
                        {
                            "id": t["id"],
                            "mine": {
                                k2: m.get(k2)
                                for k2 in (
                                    "status",
                                    "entryAt",
                                    "entry",
                                    "exit",
                                    "exitAt",
                                    "R",
                                    "lateMin",
                                )
                            },
                            "theirs": {
                                k2: d.get(k2)
                                for k2 in (
                                    "yours",
                                    "notYours",
                                    "skip",
                                    "entryAt",
                                    "entry",
                                    "exit",
                                    "exitAt",
                                    "R",
                                    "lateMin",
                                )
                            },
                        }
                    )
        out["trades"][reading] = {
            "agree": agree,
            "differences": diffs,
            "examples": examples,
        }
        cards = {}
        for s in SETS:
            name = s[0]
            ms = mine["cards"][f"{reading}:orderAt"][name]["system"]
            ts = theirs["cards"][key][name]["system"]
            lines = {}
            for k in (
                "trades",
                "winners",
                "losers",
                "winRate",
                "totalR",
                "days",
                "taken",
                "takenWon",
                "takenTotalR",
                "passed",
                "failed",
                "open",
                "passesPerYear",
                "daysPerPass",
                "daysPerFail",
                "longestLosingStreak",
                "deepestDropR",
            ):
                a, b = ms.get(k), ts.get(k)
                lines[k] = {
                    "mine": a,
                    "theirs": b,
                    "agree": near(a, b, 1e-6)
                    if isinstance(a, float) or isinstance(b, float)
                    else a == b,
                }
            fams = {}
            mf, tf = (
                mine["cards"][f"{reading}:orderAt"][name]["families"],
                theirs["cards"][key][name].get("families", {}),
            )
            for f in sorted(set(mf) | set(tf)):
                a, b = mf.get(f, {}), tf.get(f, {})
                fams[f] = {
                    "mineTrades": a.get("trades", 0),
                    "theirsTrades": b.get("trades", 0),
                    "mineWinners": a.get("winners", 0),
                    "theirsWinners": b.get("winners", 0),
                }
            cards[name] = {"system": lines, "families": fams}
        out["cards"][reading] = cards
    out["entryOrdering"] = {
        s[0]: {
            k: mine["cards"]["next:entryAt"][s[0]]["system"][k]
            for k in ("taken", "passed", "failed", "open", "passesPerYear")
        }
        for s in SETS
    }
    out["quietCards"] = {
        s[0]: mine["cards"]["quiet:orderAt"][s[0]]["system"] for s in SETS
    }
    out["counts"] = {
        "mine": mine["counts"],
        "theirs": theirs.get("counts", {}).get(key),
    }
    out["closeCheck"] = {"mine": mine["closeCheck"], "theirs": theirs.get("closeCheck")}
    out["foundExitAgrees"] = mine.get("foundExitAgrees")
    with open(OUT_COMPARE, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)
    write_tables(out, mine, theirs)
    for reading in ("next", "quiet"):
        print(reading, "agreement", out["trades"][reading]["agree"])
        print(reading, "differences", out["trades"][reading]["differences"])
    print(f"wrote {OUT_COMPARE} and {OUT_TABLES}")
    return out


def write_tables(out, mine, theirs):
    L = []
    labels = {
        "trades": "Trades backtested (your trades)",
        "winners": "Winners",
        "losers": "Losers",
        "winRate": "Win rate at 1.5R, percent",
        "totalR": "Total R",
        "days": "Distinct days with trades",
        "taken": "Trades taken by the account",
        "takenWon": "Taken and won",
        "takenTotalR": "R of the taken trades",
        "passed": "Accounts passed",
        "failed": "Accounts failed",
        "open": "Accounts still open",
        "passesPerYear": "Passes per year",
        "daysPerPass": "Days per pass",
        "daysPerFail": "Days per fail",
        "longestLosingStreak": "Longest losing streak",
        "deepestDropR": "Deepest drop in R from a high",
    }
    for reading, title in (
        (
            "next",
            "The main reading: an empty entry minute enters at the next traded candle",
        ),
        (
            "quiet",
            "The quiet market reading: an empty entry minute enters at the previous close",
        ),
    ):
        L.append(f"### {title}\n")
        L.append(
            "| Line | Learning: check | Learning: score.py | Used up: check | Used up: score.py | All: check | All: score.py |"
        )
        L.append("|---|---|---|---|---|---|---|")
        for k, lab in labels.items():
            cells = []
            for s in SETS:
                c = out["cards"][reading][s[0]]["system"][k]
                a, b = c["mine"], c["theirs"]
                if k == "winRate":
                    fa, fb = fmt_pct(a), fmt_pct(b)
                elif isinstance(a, int) and isinstance(b, int):
                    fa, fb = fmt_num(a), fmt_num(b)
                else:
                    fa, fb = fmt_num(a), fmt_num(b)
                mark = "" if c["agree"] else " (differs)"
                cells.append(fa + mark)
                cells.append(fb)
            L.append(f"| {lab} | " + " | ".join(cells) + " |")
        L.append("")
        ag = out["trades"][reading]["agree"]
        L.append(
            f"Trade by trade against score.json at the 2 minute delay: {ag['ids']:,} trades matched by id, the status agrees on {ag['status']:,}, "
            f"the entry minute on {ag['entryAt']:,}, the entry price on {ag['entry']:,}, the exit on {ag['exit']:,}, R on {ag['R']:,}. "
            f"Yours in both: {ag['yoursBoth']:,}, the winner flag agrees on {ag['winnerBoth']:,}.\n"
        )
        d = out["trades"][reading]["differences"]
        if d:
            L.append("| Difference | Trades |")
            L.append("|---|---|")
            for k, v in sorted(d.items(), key=lambda kv: -kv[1]):
                L.append(f"| {k} | {v:,} |")
            L.append("")
    L.append(
        "### The families, your trades in the main reading, learning years then used up months\n"
    )
    L.append(
        "| Family | Learning trades: check | score.py | Learning winners: check | score.py | Used trades: check | score.py | Used winners: check | score.py |"
    )
    L.append("|---|---|---|---|---|---|---|---|---|")
    fl, fu = (
        out["cards"]["next"]["learning"]["families"],
        out["cards"]["next"]["used"]["families"],
    )
    for f in sorted(set(fl) | set(fu)):
        a, b = fl.get(f, {}), fu.get(f, {})
        L.append(
            f"| {f} | {a.get('mineTrades', 0):,} | {a.get('theirsTrades', 0):,} | {a.get('mineWinners', 0):,} | {a.get('theirsWinners', 0):,} "
            f"| {b.get('mineTrades', 0):,} | {b.get('theirsTrades', 0):,} | {b.get('mineWinners', 0):,} | {b.get('theirsWinners', 0):,} |"
        )
    L.append("")
    L.append(
        "### The account ordered by the entry minute instead of the signal (main reading)\n"
    )
    L.append("| Set | Taken | Passes | Fails | Open | Passes per year |")
    L.append("|---|---|---|---|---|---|")
    for s in SETS:
        e = out["entryOrdering"][s[0]]
        L.append(
            f"| {s[0]} | {e['taken']:,} | {e['passed']} | {e['failed']} | {e['open']} | {e['passesPerYear']:.1f} |"
        )
    L.append("")
    L.append("### The status counts at the 2 minute delay\n")
    L.append("| Status | check, main reading | check, quiet reading | score.py |")
    L.append("|---|---|---|---|")
    keys = sorted(
        set(out["counts"]["mine"]["next"])
        | set(out["counts"]["mine"]["quiet"])
        | set(out["counts"]["theirs"] or {}),
        key=lambda k: str(k),
    )
    for k in keys:
        L.append(
            f"| {k} | {out['counts']['mine']['next'].get(k, 0):,} | {out['counts']['mine']['quiet'].get(k, 0):,} | {(out['counts']['theirs'] or {}).get(k, 0):,} |"
        )
    L.append("")
    with open(OUT_TABLES, "w", encoding="utf-8") as f:
        f.write("\n".join(L))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--phase", choices=["replay", "compare", "both"], default="both")
    ap.add_argument(
        "--limit", type=int, default=0, help="trades per coin for a smoke test"
    )
    a = ap.parse_args()
    if a.limit:
        smoke = os.path.join(OUT_DIR, "score_check_smoke.json")
        phase_replay(a.limit, smoke)
        return
    if a.phase in ("replay", "both"):
        phase_replay()
    if a.phase in ("compare", "both"):
        phase_compare()


if __name__ == "__main__":
    main()

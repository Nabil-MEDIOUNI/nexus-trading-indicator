"""Today's score (item s0.8 of 09_concepts/00_program.md): the eight families and their 98 setups re priced as the trader's
own trades and played through the account rules.

What it does. Every trade of 04_setups/found.json is re priced on the Kraken 1m candles (read only): the entry is the open of
the 1m candle at the signal's close plus a delay (0, 1, 2 and 5 minutes, the 2 minute delay is the card), the stop and the
target stay where found.json put them, then the trade is settled on the 1m candles from the entry candle on. The stop counts
on a touch (a wick to the tick), the target on a trade through by one tick (the touch count beside it), a candle touching
both counts the stop, no time exit, 43,200 minutes at most then no result. R is the exit minus the entry in the trade's
direction over the entry minus the stop in the trade's direction. The stop fills at the stop price, and beside it at the
worse of the stop and the open of the 1m candle that touched it (a gap at the open). A stop beyond 3 percent of the entry is
not one of your trades. Your hours: the entry minute from 06:00 to 24:00 Berlin, a trade running past midnight stays yours.
Then 06_picks/accounts.py simulate (one trade at a time, the day stop, pass at +10, floor at 6 under the start) on the system
(all setups first come first served), on each family and on each setup, on the learning years held by found.json
(2022-10-25 to 2026-04-25, the first six months of the learning years 2022-04-25 to 2026-04-25 are not in found.json), on the
used up months 2026-04-25 to 2026-10-25 and year by year.

How to run (detached through the queue, from the repo root):
    powershell -NoProfile -File cockpit/research/autopsy/09_concepts/run_detached.ps1 -Name score-replay
        -Cmd "python -I cockpit/research/autopsy/09_concepts/01_audit/score.py"

What it writes:
    %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/score.json   every trade's re priced result at each delay and the cards
    cockpit/research/autopsy/09_concepts/01_audit/score.md             the system card, the families, the 98 setups, what changed
"""

import collections
import datetime as dt
import hashlib
import json
import os
import sqlite3
import subprocess
import sys
import time
from zoneinfo import ZoneInfo

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
AUTOPSY = os.path.abspath(os.path.join(HERE, "..", ".."))
REPO = os.path.abspath(os.path.join(AUTOPSY, "..", "..", ".."))
sys.path.insert(0, os.path.join(AUTOPSY, "06_picks"))
import accounts  # noqa: E402

FOUND = os.path.join(AUTOPSY, "04_setups", "found.json")
SETUPS = os.path.join(AUTOPSY, "04_setups", "setups.json")
LOCAL = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
HIST = os.path.join(LOCAL, "nexus-cockpit", "kraken-history.sqlite")
OUT_DIR = os.path.join(
    os.environ.get("CONCEPTS_OUT")
    or os.path.join(LOCAL, "nexus-cockpit", "research", "concepts"),
    "audit",
)
OUT_JSON = os.path.join(OUT_DIR, "score.json")
OUT_MD = os.path.join(HERE, "score.md")

BERLIN = ZoneInfo("Europe/Berlin")
DELAYS = [0, 1, 2, 5]
CARD_DELAY = 2
MAX_MINUTES = 43200
MAX_STOP_PCT = 3.0
HOUR_FROM = 6
MS_MIN = 60000
TODAY = "2026-10-26"


def utc_ms(day):
    return int(
        dt.datetime.fromisoformat(day).replace(tzinfo=dt.timezone.utc).timestamp()
        * 1000
    )


# The sets. The learning years are 2022-04-25 to 2026-04-25, found.json holds them from 2022-10-25, so year 1 is its second
# half only. The span in days is what the set holds, passes per year divide by it.
SETS = collections.OrderedDict(
    [
        (
            "learning",
            (
                "2022-10-25",
                "2026-04-25",
                "the learning years as held by found.json (2022-10-25 to 2026-04-25)",
            ),
        ),
        (
            "used",
            (
                "2026-04-25",
                "2026-10-25",
                "the used up months (2026-04-25 to 2026-10-25)",
            ),
        ),
        (
            "year1",
            (
                "2022-10-25",
                "2023-04-25",
                "year 1, its second half only (2022-10-25 to 2023-04-25)",
            ),
        ),
        ("year2", ("2023-04-25", "2024-04-25", "year 2 (2023-04-25 to 2024-04-25)")),
        ("year3", ("2024-04-25", "2025-04-25", "year 3 (2024-04-25 to 2025-04-25)")),
        ("year4", ("2025-04-25", "2026-04-25", "year 4 (2025-04-25 to 2026-04-25)")),
        (
            "all",
            (
                "2022-10-25",
                "2026-10-25",
                "everything found.json holds (2022-10-25 to 2026-10-25)",
            ),
        ),
    ]
)


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def git_commit():
    try:
        return subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=REPO,
            capture_output=True,
            text=True,
            timeout=20,
        ).stdout.strip()
    except Exception:
        return ""


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_coin(con, pair, t0, t1):
    rows = con.execute(
        "select t, o, h, l, c from m1 where pair = ? and t >= ? and t < ? order by t",
        (pair, t0, t1),
    ).fetchall()
    if not rows:
        return None
    a = np.array(rows, dtype=np.float64)
    return {
        "t": a[:, 0].astype(np.int64),
        "o": a[:, 1],
        "h": a[:, 2],
        "l": a[:, 3],
        "c": a[:, 4],
    }


def replay(cn, trade, delay):
    """One trade at one delay on the coin's 1m candles. Returns the re priced record."""
    side = trade["side"]
    stop, target = trade["stop"], trade["target"]
    want = trade["orderAt"] + delay * MS_MIN
    t = cn["t"]
    i0 = int(np.searchsorted(t, want, "left"))
    rec = {"delay": delay, "wantAt": want}
    if i0 >= len(t):
        rec.update(skip="no 1m candle at the entry minute")
        return rec
    entry_at = int(t[i0])
    entry = float(cn["o"][i0])
    rec.update(entryAt=entry_at, entry=entry, lateMin=(entry_at - want) // MS_MIN)
    if rec["lateMin"] > 60:
        rec.update(skip="no 1m candle within an hour of the entry minute")
        return rec
    dist = (entry - stop) * side
    stop_pct = abs(entry - stop) / entry * 100.0
    rec.update(stopPct=stop_pct)
    if dist <= 0:
        rec.update(skip="the stop was already reached at the entry")
        return rec
    if (target - entry) * side <= 0:
        rec.update(skip="the target was already passed at the entry")
        return rec
    local = dt.datetime.fromtimestamp(entry_at / 1000, BERLIN)
    rec.update(
        berlin=local.strftime("%Y-%m-%d %H:%M"),
        yours=(local.hour >= HOUR_FROM and stop_pct <= MAX_STOP_PCT),
    )
    if stop_pct > MAX_STOP_PCT:
        rec.update(notYours="the stop is beyond 3 percent")
    elif local.hour < HOUR_FROM:
        rec.update(notYours="the entry is before 06:00 Berlin")
    i1 = int(np.searchsorted(t, entry_at + MAX_MINUTES * MS_MIN, "right"))
    h, lo, o = cn["h"][i0:i1], cn["l"][i0:i1], cn["o"][i0:i1]
    if side == 1:
        s_hit, t_thru, t_touch = lo <= stop, h > target, h >= target
    else:
        s_hit, t_thru, t_touch = h >= stop, lo < target, lo <= target
    i_s = int(np.argmax(s_hit)) if s_hit.any() else None
    i_t = int(np.argmax(t_thru)) if t_thru.any() else None
    i_tt = int(np.argmax(t_touch)) if t_touch.any() else None
    rec["candles"] = i1 - i0

    def settle(i_target):
        if i_s is None and i_target is None:
            return None, None, None, None
        if i_target is None or (i_s is not None and i_s <= i_target):
            open_at_touch = float(o[i_s])
            worse = min(stop, open_at_touch) if side == 1 else max(stop, open_at_touch)
            return "stop", i_s, stop, worse
        return "target", i_target, target, target

    kind, i_x, fill, fill_gap = settle(i_t)
    if kind is None:
        rec.update(exit=None, R=None, Rgap=None, exitAt=None, minutes=None)
    else:
        rec.update(
            exit=kind,
            exitAt=int(t[i0 + i_x]),
            minutes=int((t[i0 + i_x] - entry_at) // MS_MIN),
            R=(fill - entry) * side / dist,
            Rgap=(fill_gap - entry) * side / dist,
        )
    kind2, i_x2, fill2, _ = settle(i_tt)
    rec["Rtouch"] = None if kind2 is None else (fill2 - entry) * side / dist
    return rec


class Watched(dict):
    """The result dict of a trade handed to accounts.simulate. simulate reads result["R"] with [] only for the trades it takes
    (its filter uses .get, which a dict subclass does not route through __getitem__), so the taken sequence is read here
    without copying any of simulate's rules."""

    def __init__(self, d, sink, trade):
        super().__init__(d)
        self.sink, self.trade = sink, trade

    def __getitem__(self, k):
        if k == "R" and (not self.sink or self.sink[-1] is not self.trade):
            self.sink.append(self.trade)
        return super().__getitem__(k)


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


def card(recs, span_days):
    """The result card on your trades: recs are {orderAt, result{R, at}, day} already filtered to your trades of the set."""
    out = {"trades": len(recs), "spanDays": span_days}
    resolved = [r for r in recs if r["result"]["R"] is not None]
    won = sum(1 for r in resolved if r["result"]["R"] > 0)
    lost = len(resolved) - won
    out.update(winners=won, losers=lost, noResult=len(recs) - len(resolved))
    out["winRate"] = won / len(resolved) if resolved else None
    rs = [r["result"]["R"] for r in resolved]
    out["totalR"] = sum(rs)
    out["rPerTrade"] = sum(rs) / len(rs) if rs else None
    out["days"] = len({r["day"] for r in recs})
    taken = []
    sim_in = [
        {
            "orderAt": r["orderAt"],
            "coin": r["coin"],
            "result": Watched(r["result"], taken, r),
        }
        for r in recs
    ]
    sim = accounts.simulate(sim_in)
    took = [r["result"]["R"] for r in taken]
    st, dr = streak_and_drop(took)
    out.update(
        taken=sim["trades"],
        takenWon=sim["won"],
        takenWinRate=sim["winRate"],
        takenTotalR=sum(took),
        takenRPerTrade=(sum(took) / len(took)) if took else None,
        passed=sim["passed"],
        failed=sim["failed"],
        open=sim["open"],
        passesPerYear=sim["passed"] / (span_days / 365.25) if span_days else None,
        failsPerYear=sim["failed"] / (span_days / 365.25) if span_days else None,
        daysPerPass=sim["daysPerPass"],
        daysPerFail=sim["daysPerFail"],
        longestLosingStreak=st,
        deepestDropR=dr,
        tradesPerDay=sim["trades"] / span_days if span_days else None,
        tradesPerTradingDay=(sim["trades"] / out["days"]) if out["days"] else None,
        byYear=sim["byYear"],
    )
    assert len(taken) == sim["trades"], (len(taken), sim["trades"])
    return out


def main():
    t_start = time.time()
    os.makedirs(OUT_DIR, exist_ok=True)
    found = json.load(open(FOUND, encoding="utf-8"))
    setups = json.load(open(SETUPS, encoding="utf-8"))["setups"]
    fam_order, by_key = [], {}
    for s in setups:
        if s["family"] not in fam_order:
            fam_order.append(s["family"])
        by_key[s["key"].lower()] = s
    log("trades", len(found), "setups", len(setups), "families", len(fam_order))

    con = sqlite3.connect("file:" + HIST.replace("\\", "/") + "?mode=ro", uri=True)
    by_coin = collections.defaultdict(list)
    for tr in found:
        by_coin[tr["coin"]].append(tr)
    t0 = min(tr["orderAt"] for tr in found) - 3600000
    t1 = max(tr["orderAt"] for tr in found) + (MAX_MINUTES + 120) * MS_MIN

    trades = []
    close_match = close_missing = close_differs = exit_agree = 0
    for coin in sorted(by_coin):
        cn = load_coin(con, coin, t0, t1)
        log(
            coin,
            "candles",
            0 if cn is None else len(cn["t"]),
            "trades",
            len(by_coin[coin]),
        )
        for tr in by_coin[coin]:
            key = tr["id"].split("|")[-1].lower()
            s = by_key.get(key)
            rec = {
                "id": tr["id"],
                "coin": coin,
                "side": tr["side"],
                "tf": tr["tf"],
                "key": key.upper(),
                "family": s["family"] if s else "unknown",
                "signalAt": tr["orderAt"],
                "foundEntry": tr["entry"],
                "stop": tr["stop"],
                "target": tr["target"],
                "foundR": tr["result"]["R"],
                "foundExit": tr["result"]["exit"],
                "delays": {},
            }
            if cn is None:
                for d in DELAYS:
                    rec["delays"][str(d)] = {
                        "delay": d,
                        "skip": "no candles for the coin",
                    }
            else:
                j = int(np.searchsorted(cn["t"], tr["orderAt"] - MS_MIN))
                if j >= len(cn["t"]) or cn["t"][j] != tr["orderAt"] - MS_MIN:
                    close_missing += 1
                elif abs(cn["c"][j] - tr["entry"]) < 1e-9:
                    close_match += 1
                else:
                    close_differs += 1
                for d in DELAYS:
                    rec["delays"][str(d)] = replay(cn, tr, d)
                if rec["delays"]["0"].get("exit") == tr["result"]["exit"]:
                    exit_agree += 1
            trades.append(rec)
        cn = None
    con.close()
    log(
        "re priced",
        len(trades),
        "signal close matches the 1m close",
        close_match,
        "missing",
        close_missing,
        "differs",
        close_differs,
    )
    found_rates = {}
    for sk, (a, b, label) in SETS.items():
        ta, tb = utc_ms(a), utc_ms(b)
        f = [t for t in trades if ta <= t["signalAt"] < tb]
        w = sum(1 for t in f if t["foundR"] > 0)
        found_rates[sk] = {
            "trades": len(f),
            "winners": w,
            "winRate": (w / len(f)) if f else None,
        }

    # the cards
    cards = {}
    counts = {}
    for d in DELAYS:
        dk = str(d)
        yours = []
        c = collections.Counter()
        for rec in trades:
            r = rec["delays"][dk]
            if r.get("skip"):
                c["skipped: " + r["skip"]] += 1
                continue
            if not r["yours"]:
                c["not yours: " + r["notYours"]] += 1
                continue
            c["yours"] += 1
            yours.append(
                {
                    "orderAt": r["entryAt"],
                    "coin": rec["coin"],
                    "key": rec["key"],
                    "family": rec["family"],
                    "stopPct": r["stopPct"],
                    "day": dt.datetime.fromtimestamp(r["entryAt"] / 1000, BERLIN)
                    .date()
                    .isoformat(),
                    "result": {"R": r["R"], "at": r["exitAt"]},
                    "resultGap": {"R": r["Rgap"], "at": r["exitAt"]},
                    "resultTouch": {"R": r["Rtouch"], "at": r["exitAt"]},
                }
            )
        # two signals in the same minute: the earlier signal, then the tighter stop, then the coin's name (a stable sort
        # inside simulate keeps this order)
        yours.sort(key=lambda r: (r["orderAt"], r["stopPct"], r["coin"]))
        counts[dk] = dict(c)
        cards[dk] = {}
        for sk, (a, b, label) in SETS.items():
            ta, tb = utc_ms(a), utc_ms(b)
            span = (tb - ta) / 864e5
            inset = [r for r in yours if ta <= r["orderAt"] < tb]
            fam = collections.defaultdict(list)
            per = collections.defaultdict(list)
            for r in inset:
                fam[r["family"]].append(r)
                per[r["key"]].append(r)
            entry = {
                "label": label,
                "from": a,
                "to": b,
                "system": card(inset, span),
                "families": {f: card(fam.get(f, []), span) for f in fam_order},
                "setups": {s["key"]: card(per.get(s["key"], []), span) for s in setups},
            }
            if d == CARD_DELAY:
                gap = [dict(r, result=r["resultGap"]) for r in inset]
                touch = [dict(r, result=r["resultTouch"]) for r in inset]
                entry["systemGapStop"] = card(gap, span)
                entry["systemTargetTouch"] = card(touch, span)
            cards[dk][sk] = entry
        log("delay", d, "yours", len(yours), "cards done")

    out = {
        "item": "s0.8",
        "date": TODAY,
        "written": dt.datetime.now(dt.timezone.utc).isoformat(),
        "commit": git_commit(),
        "foundSha256": sha256(FOUND),
        "setupsSha256": sha256(SETUPS),
        "history": HIST,
        "rules": {
            "delaysMinutes": DELAYS,
            "cardDelay": CARD_DELAY,
            "maxMinutes": MAX_MINUTES,
            "maxStopPct": MAX_STOP_PCT,
            "hoursBerlin": [HOUR_FROM, 24],
            "entry": "the open of the 1m candle at the signal's close plus the delay",
            "stop": "on a touch to the tick, filled at the stop price (Rgap: the worse of the stop and the open of the touching candle)",
            "target": "on a trade through by one tick (Rtouch: on a touch)",
            "both": "a candle touching both counts the stop",
        },
        "sets": {k: {"from": v[0], "to": v[1], "label": v[2]} for k, v in SETS.items()},
        "families": fam_order,
        "setupNames": {s["key"]: s["name"] for s in setups},
        "setupFamily": {s["key"]: s["family"] for s in setups},
        "closeCheck": {
            "signalCloseMatchesFoundEntry": close_match,
            "no1mCandleAtTheSignalsLastMinute": close_missing,
            "differs": close_differs,
            "delay0ExitAgreesWithFound": exit_agree,
        },
        "foundRates": found_rates,
        "counts": counts,
        "cards": cards,
        "trades": trades,
        "seconds": round(time.time() - t_start, 1),
    }
    json.dump(out, open(OUT_JSON, "w", encoding="utf-8"), indent=0)
    log("wrote", OUT_JSON, os.path.getsize(OUT_JSON), "bytes")
    write_md(out)
    log("wrote", OUT_MD, "in", round(time.time() - t_start, 1), "seconds")


def pct(x):
    return "none" if x is None else f"{100 * x:.1f}"


def num(x, d=2):
    return "none" if x is None else f"{x:.{d}f}"


def write_md(out):
    cards = out["cards"]
    dk = str(CARD_DELAY)
    fams = out["families"]
    L = []
    L.append("# Today's score: the eight families and their 98 setups on your trades")
    L.append("")
    L.append(
        f"Item s0.8 of the program, written {TODAY} by `09_concepts/01_audit/score.py` at commit {out['commit']} on "
        f"found.json (SHA-256 {out['foundSha256'][:12]}) and setups.json (SHA-256 {out['setupsSha256'][:12]}). The raw per "
        f"trade file is `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/score.json`."
    )
    L.append("")
    L.append(
        "How a trade was re priced. The entry is the open of the 1m Kraken candle 2 minutes after the signal's close (1 and 5 "
        "minutes beside it, and 0 for the open of the candle right after the close). The stop and the target are the ones "
        "found.json set. The stop counts on a touch to the tick and fills at the stop price, the target on a trade through "
        "by one tick, a 1m candle touching both is a stop, no time exit, after 43,200 minutes no result. R is the exit minus "
        "the entry over the entry minus the stop, both in the trade's direction. Your trades are the ones whose entry minute "
        "is from 06:00 to 24:00 Berlin (00:00 to 18:00 New York, one hour later in the clock change weeks) with a stop within "
        "3 percent of the entry. The account rules come from `06_picks/accounts.py` simulate: one trade at a time, the day "
        "stopped after 1R lost from midnight Berlin, pass at +10, floor at 6 under the start. Passes per year divide the "
        "passes by the years the set holds."
    )
    L.append("")
    L.append(
        "The learning years are 2022-04-25 to 2026-04-25. found.json holds them from 2022-10-25 only, so the first six "
        "months of the learning years are not in found.json and year 1 below is its second half. The used up months are "
        "2026-04-25 to 2026-10-25."
    )
    L.append("")
    cc = out["closeCheck"]
    cn = out["counts"][dk]
    late = collections.Counter()
    inflated = []
    for t in out["trades"]:
        r = t["delays"][dk]
        if "lateMin" in r:
            late[
                "on the minute"
                if r["lateMin"] == 0
                else (
                    "1 to 2 minutes later"
                    if r["lateMin"] <= 2
                    else "3 to 60 minutes later"
                )
            ] += 1
        if r.get("yours") and r.get("R") is not None and r["R"] > 3:
            inflated.append(r["R"])
    L.append(
        f"The check on the signal: the found entry equals the 1m close of the signal's last minute on {cc['signalCloseMatchesFoundEntry']:,} "
        f"of {len(out['trades']):,} trades, there is no 1m candle in that minute on {cc['no1mCandleAtTheSignalsLastMinute']:,} (Kraken "
        f"writes a 1m candle only when a trade happened, the thin coins have gaps) and the close differs on {cc['differs']:,}. "
        f"The replay at 0 minutes ends the trade the way found.json did (stop or target) on {cc['delay0ExitAgreesWithFound']:,} of "
        f"{len(out['trades']):,}. When the entry minute has no candle the next candle's open is the entry: at the 2 minute delay "
        + ", ".join(f"{v:,} entries {k}" for k, v in late.most_common())
        + ". At the 2 minute delay "
        + ", ".join(f"{v:,} {k}" for k, v in sorted(cn.items(), key=lambda kv: -kv[1]))
        + f". The stop and the target stay where found.json set them, so a 2 minute move toward the stop shrinks the risk and "
        f"inflates R: {len(inflated)} of your winners show more than 3R, {sum(inflated):.0f}R in all, and the win rate does not "
        f"depend on it."
    )
    L.append("")

    # the system card
    L.append("## The system, all 98 setups first come first served, 2 minute delay")
    L.append("")
    order = ["learning", "used", "year1", "year2", "year3", "year4"]
    heads = [
        "Line",
        "Learning (3.5 years held)",
        "Used up months",
        "Year 1 (half)",
        "Year 2",
        "Year 3",
        "Year 4",
    ]
    L.append("| " + " | ".join(heads) + " |")
    L.append("|" + "---|" * len(heads))
    lines = [
        ("Trades backtested (your trades)", lambda c: f"{c['trades']:,}"),
        (
            "Winners and losers",
            lambda c: (
                f"{c['winners']:,} and {c['losers']:,}"
                + (f" ({c['noResult']} no result)" if c["noResult"] else "")
            ),
        ),
        ("Win rate at 1.5R, percent", lambda c: pct(c["winRate"])),
        (
            "R per trade and total R",
            lambda c: f"{num(c['rPerTrade'])} and {num(c['totalR'], 1)}",
        ),
        ("Distinct days with trades", lambda c: f"{c['days']:,}"),
        (
            "Trades taken by the account",
            lambda c: (
                f"{c['taken']:,} ({pct(c['takenWinRate'])} percent won, {num(c['takenTotalR'], 1)}R)"
            ),
        ),
        (
            "Accounts passed, failed, still open",
            lambda c: f"{c['passed']}, {c['failed']}, {c['open']}",
        ),
        ("Passes per year", lambda c: num(c["passesPerYear"], 1)),
        (
            "Days per pass and days per fail",
            lambda c: f"{num(c['daysPerPass'], 1)} and {num(c['daysPerFail'], 1)}",
        ),
        ("Longest losing streak", lambda c: str(c["longestLosingStreak"])),
        ("Deepest drop in R from a high", lambda c: num(c["deepestDropR"], 1)),
        (
            "Trades per day (calendar day, day with a trade)",
            lambda c: f"{num(c['tradesPerDay'])}, {num(c['tradesPerTradingDay'])}",
        ),
    ]
    for name, f in lines:
        L.append(
            "| "
            + name
            + " | "
            + " | ".join(f(cards[dk][s]["system"]) for s in order)
            + " |"
        )
    L.append("")
    L.append(
        "Beside the card: the system's win rate at 1.5R and passes per year at every delay and with the two other fills."
    )
    L.append("")
    L.append(
        "| Variant | Learning win rate | Learning passes per year | Used up win rate | Used up passes per year |"
    )
    L.append("|---|---|---|---|---|")
    for d in DELAYS:
        c1, c2 = cards[str(d)]["learning"]["system"], cards[str(d)]["used"]["system"]
        L.append(
            f"| {d} minute delay, {c1['trades']:,} trades | {pct(c1['winRate'])} | {num(c1['passesPerYear'], 1)} | {pct(c2['winRate'])} | {num(c2['passesPerYear'], 1)} |"
        )
    for k, label in (
        (
            "systemGapStop",
            "2 minutes, the stop at the worse of its price and the touching candle's open",
        ),
        ("systemTargetTouch", "2 minutes, the target on a touch"),
    ):
        c1, c2 = cards[dk]["learning"][k], cards[dk]["used"][k]
        L.append(
            f"| {label} | {pct(c1['winRate'])} | {num(c1['passesPerYear'], 1)} | {pct(c2['winRate'])} | {num(c2['passesPerYear'], 1)} |"
        )
    L.append("")

    # the families
    L.append("## The families, each on its own trades, 2 minute delay")
    L.append("")
    L.append(
        "Learning years first, the used up months in the last columns. Win rates at 1 and 5 minutes beside the 2 minute card. Low trust marks 55 to 60 percent."
    )
    L.append("")
    fh = [
        "Family",
        "Trades",
        "Win 2m",
        "Win 1m",
        "Win 5m",
        "R/trade",
        "Total R",
        "Days",
        "Pass, fail, open",
        "Passes/yr",
        "Streak",
        "Drop R",
        "Used: trades",
        "Used: win",
        "Used: pass, fail",
    ]
    L.append("| " + " | ".join(fh) + " |")
    L.append("|" + "---|" * len(fh))
    for f in fams:
        c = cards[dk]["learning"]["families"][f]
        c1, c5 = (
            cards["1"]["learning"]["families"][f],
            cards["5"]["learning"]["families"][f],
        )
        u = cards[dk]["used"]["families"][f]
        L.append(
            f"| {f} | {c['trades']:,} | {pct(c['winRate'])}{trust(c['winRate'])} | {pct(c1['winRate'])} | {pct(c5['winRate'])} | {num(c['rPerTrade'])} | {num(c['totalR'], 1)} | {c['days']} | "
            f"{c['passed']}, {c['failed']}, {c['open']} | {num(c['passesPerYear'], 1)} | {c['longestLosingStreak']} | {num(c['deepestDropR'], 1)} | "
            f"{u['trades']} | {pct(u['winRate'])} | {u['passed']}, {u['failed']} |"
        )
    L.append("")
    thin = [
        (f, cards[dk]["learning"]["families"][f])
        for f in fams
        if cards[dk]["learning"]["families"][f]["days"] < 80
    ]
    if thin:
        L.append(
            "Below the 80 day bar in your hours: "
            + ", ".join(
                f"{f} with {c['trades']} trades on {c['days']} days" for f, c in thin
            )
            + ". The Asia window runs 02:00 to 06:00 Berlin (20:00 to 24:00 New York), before your hours, so the Asia families are not yours and stay learning only."
        )
        L.append("")
    L.append(
        "Year by year, the win rate at 1.5R and passes per year of each family (year 1 is its second half)."
    )
    L.append("")
    L.append("| Family | Year 1 | Year 2 | Year 3 | Year 4 | Used up |")
    L.append("|---|---|---|---|---|---|")
    for f in fams:
        cells = []
        for s in ["year1", "year2", "year3", "year4", "used"]:
            c = cards[dk][s]["families"][f]
            cells.append(
                f"{pct(c['winRate'])} on {c['trades']}, {num(c['passesPerYear'], 1)}/yr"
            )
        L.append(f"| {f} | " + " | ".join(cells) + " |")
    L.append("")

    # the setups
    L.append(
        "## The 98 setups, each on its own trades, 2 minute delay, sorted by family"
    )
    L.append("")
    sh = [
        "Key",
        "Family",
        "Trades",
        "Win 2m",
        "Win 1m",
        "Win 5m",
        "R/trade",
        "Total R",
        "Days",
        "Pass, fail, open",
        "Passes/yr",
        "Streak",
        "Drop R",
        "Used: trades",
        "Used: win",
        "Used: pass, fail",
    ]
    L.append("| " + " | ".join(sh) + " |")
    L.append("|" + "---|" * len(sh))
    for f in fams:
        for key, fam in out["setupFamily"].items():
            if fam != f:
                continue
            c = cards[dk]["learning"]["setups"][key]
            c1, c5 = (
                cards["1"]["learning"]["setups"][key],
                cards["5"]["learning"]["setups"][key],
            )
            u = cards[dk]["used"]["setups"][key]
            L.append(
                f"| {key} | {f} | {c['trades']:,} | {pct(c['winRate'])}{trust(c['winRate'])} | {pct(c1['winRate'])} | {pct(c5['winRate'])} | {num(c['rPerTrade'])} | {num(c['totalR'], 1)} | {c['days']} | "
                f"{c['passed']}, {c['failed']}, {c['open']} | {num(c['passesPerYear'], 1)} | {c['longestLosingStreak']} | {num(c['deepestDropR'], 1)} | "
                f"{u['trades']} | {pct(u['winRate'])} | {u['passed']}, {u['failed']} |"
            )
    L.append("")

    # what changed
    s0 = cards["0"]["learning"]["system"]
    s2 = cards[dk]["learning"]["system"]
    s2a = cards[dk]["all"]["system"]
    fr = out["foundRates"]
    L.append("## What changed from the close entry")
    L.append("")
    L.append(
        f"found.json won {pct(fr['all']['winRate'])} percent of its {fr['all']['trades']:,} trades at the signal's close on every hour, "
        f"which is {pct(fr['learning']['winRate'])} percent on the {fr['learning']['trades']:,} trades of the learning years held and "
        f"{pct(fr['used']['winRate'])} percent on the {fr['used']['trades']:,} of the used up months, and your trades at the 2 minute "
        f"delay win {pct(s2['winRate'])} percent of {s2['trades']:,} on the learning years held (the open right after the close gives "
        f"{pct(s0['winRate'])} percent on {s0['trades']:,}), so the delay, your hours and the 3 percent stop limit move the learning "
        f"rate by {100 * (s2['winRate'] - fr['learning']['winRate']):+.1f} points and the 58.7 was the learning years and the used up "
        f"months blended."
    )
    L.append(
        f"Through the account rules the system takes {s2['taken']:,} of those trades one at a time with the day stop, passes "
        f"{s2['passed']} accounts and fails {s2['failed']} in the learning years held, {num(s2['passesPerYear'], 1)} passes per year "
        f"against the about 50 the aim needs, with a longest losing streak of {s2['longestLosingStreak']} and a deepest drop of "
        f"{num(s2['deepestDropR'], 1)}R."
    )
    u2 = cards[dk]["used"]["system"]
    L.append(
        f"On the used up months the same trades win {pct(u2['winRate'])} percent of {u2['trades']:,}, pass {u2['passed']} and fail "
        f"{u2['failed']}, and over everything found.json holds the system passes {s2a['passed']} and fails {s2a['failed']} at "
        f"{num(s2a['passesPerYear'], 1)} passes per year, the number every later result is compared with."
    )
    L.append("")
    text = "\n".join(L) + "\n"
    open(OUT_MD, "w", encoding="utf-8").write(text)


def trust(w):
    return " (low trust)" if w is not None and 0.55 <= w < 0.60 else ""


if __name__ == "__main__":
    main()

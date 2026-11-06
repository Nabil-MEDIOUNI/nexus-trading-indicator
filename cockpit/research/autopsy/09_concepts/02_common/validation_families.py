"""Item s2.8 of the killzone research: the eight families and their 98 setups judged ONCE on the validation years
2020-07-01 to 2022-04-24, their rules fixed, nothing learned.

Reads the trades that 05_improve/build_found.py built from the validation base L (job validation-found:
%LOCALAPPDATA%/nexus-research/research/concepts/validation/found_validation.json) and the setups copy
(concepts/audit/setups_copy/setups.json, the same MD5 as 04_setups/setups.json). Judges every setup, every family and the
system of all 98: trades, wins, win rate at 1.5R, R per trade, distinct days, held (60 percent with 30 trades or more and 80
days), low trust (55 to 60), failed (under 55), not judged (under 30 trades or under 80 days), each year apart, the one sided
binomial p value against the break even rate 40 percent and the Benjamini, Hochberg and Yekutieli correction at 5 percent.
The system goes through 06_picks/accounts.py simulate on the system record and on your trades (entries 06:00 to 24:00
Berlin, a stop of 3 percent or less, no re pricing of the entry).

    python -I cockpit/research/autopsy/09_concepts/02_common/validation_families.py

Writes 09_concepts/02_common/validation_families.md, 09_concepts/results/s2.8.json and
%LOCALAPPDATA%/nexus-research/research/concepts/validation/validation_judge.json (every setup's numbers).
"""

import datetime as dt
import hashlib
import json
import math
import os
import pathlib
import subprocess
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
CONCEPTS = os.path.dirname(HERE)
AUTOPSY = os.path.dirname(CONCEPTS)
sys.path.insert(0, os.path.join(AUTOPSY, "06_picks"))
sys.path.insert(0, os.path.join(CONCEPTS, "01_audit"))
import accounts  # noqa: E402
import accounts_extra  # noqa: E402

LOCAL = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-research",
    "research",
    "concepts",
)
FOUND = os.path.join(LOCAL, "validation", "found_validation.json")
SETUPS = os.path.join(LOCAL, "audit", "setups_copy", "setups.json")
BASE = os.path.join(LOCAL, "validation-baseL")
JUDGE_OUT = os.path.join(LOCAL, "validation", "validation_judge.json")
MD = os.path.join(HERE, "validation_families.md")
RESULT = os.path.join(CONCEPTS, "results", "s2.8.json")
BERLIN = ZoneInfo("Europe/Berlin")
FROM = dt.datetime(2020, 7, 1, tzinfo=dt.timezone.utc)
TO = dt.datetime(2022, 4, 25, tzinfo=dt.timezone.utc)
SPAN_YEARS = (TO - FROM).days / 365.25
BREAK_EVEN = 0.40
ALPHA = 0.05
YEARS = ("2020", "2021", "2022")


def berlin(ms):
    return dt.datetime.fromtimestamp(ms / 1000, BERLIN)


def yours(t):
    """Your trades: the entry from 06:00 to 24:00 Berlin and a stop of 3 percent or less."""
    risk = abs(t["entry"] - t["stop"]) / t["entry"] * 100
    return berlin(t["orderAt"]).hour >= 6 and risk <= 3.0


def p_upper(won, n, p0=BREAK_EVEN):
    """One sided binomial p value: the chance of won or more wins in n at p0."""
    if n == 0:
        return 1.0
    lp, lq = math.log(p0), math.log(1 - p0)
    terms = [
        math.lgamma(n + 1)
        - math.lgamma(k + 1)
        - math.lgamma(n - k + 1)
        + k * lp
        + (n - k) * lq
        for k in range(won, n + 1)
    ]
    m = max(terms)
    return min(1.0, math.exp(m) * sum(math.exp(x - m) for x in terms))


def bhy(ps, alpha=ALPHA):
    """Benjamini, Hochberg and Yekutieli: which p values pass at alpha (any dependence)."""
    m = len(ps)
    if not m:
        return []
    c = sum(1 / i for i in range(1, m + 1))
    order = sorted(range(m), key=lambda i: ps[i])
    kmax = 0
    for rank, i in enumerate(order, 1):
        if ps[i] <= rank * alpha / (m * c):
            kmax = rank
    keep = set(order[:kmax])
    return [i in keep for i in range(m)]


def stats(ts):
    n = len(ts)
    won = sum(1 for t in ts if t["result"]["R"] > 0)
    tot = sum(float(t["result"]["R"]) for t in ts)
    days = len({berlin(t["orderAt"]).date() for t in ts})
    return {
        "n": n,
        "won": won,
        "win": won / n if n else None,
        "avgR": tot / n if n else None,
        "totalR": tot,
        "days": days,
    }


def verdict(s):
    if s["n"] < 30 or s["days"] < 80:
        return "not judged"
    if s["win"] >= 0.60:
        return "held"
    if s["win"] >= 0.55:
        return "low trust"
    return "failed"


def by_year(ts):
    out = {}
    for y in YEARS:
        out[y] = stats([t for t in ts if str(berlin(t["orderAt"]).year) == y])
    return out


def pct(x):
    return "none" if x is None else f"{100 * x:.1f}"


def rr(x):
    return "none" if x is None else f"{x:+.3f}"


def card(ts):
    """The result card's lines for one record of trades (00_program.md section 3)."""
    ts = sorted(ts, key=lambda t: t["orderAt"])
    s = stats(ts)
    sim = accounts.simulate(ts)
    rs = [float(t["result"]["R"]) for t in ts]
    return {
        **s,
        "accounts": sim["accounts"],
        "passed": sim["passed"],
        "failed": sim["failed"],
        "open": sim["open"],
        "accountTrades": sim["trades"],
        "accountWon": sim["won"],
        "accountWin": sim["winRate"],
        "passesPerYear": sim["passed"] / SPAN_YEARS,
        "daysPerPass": sim["daysPerPass"],
        "daysPerFail": sim["daysPerFail"],
        "accountsByYear": sim["byYear"],
        "losingStreak": accounts_extra.losing_streak(rs),
        "deepestDrop": accounts_extra.deepest_drop(rs),
        "accountTradesPerDay": sim["trades"] / (TO - FROM).days,
        "years": by_year(ts),
    }


def main():
    raw = pathlib.Path(FOUND).read_bytes()
    trades = json.loads(raw)
    setups = json.loads(pathlib.Path(SETUPS).read_text(encoding="utf-8"))["setups"]
    out_of_span = [
        t
        for t in trades
        if not (FROM.timestamp() * 1000 <= t["orderAt"] < TO.timestamp() * 1000)
    ]
    by_key = {}
    for t in trades:
        by_key.setdefault(t["id"].split("|")[-1].upper(), []).append(t)
    rows = []
    for s in setups:
        ts = by_key.get(s["key"], [])
        st = stats(ts)
        mine = stats([t for t in ts if yours(t)])
        rows.append(
            {
                "key": s["key"],
                "family": s["family"],
                "name": s["name"],
                "learning": {"n": s["n"], "win": s["win"]},
                **st,
                "verdict": verdict(st),
                "p": p_upper(st["won"], st["n"]),
                "yours": mine,
                "yoursVerdict": verdict(mine),
                "years": by_year(ts),
            }
        )
    for r, ok in zip(rows, bhy([r["p"] for r in rows])):
        r["bhy"] = ok
    fams = []
    for f in dict.fromkeys(s["family"] for s in setups):
        keys = {s["key"] for s in setups if s["family"] == f}
        ts = [t for k in keys for t in by_key.get(k, [])]
        st = stats(ts)
        mine = stats([t for t in ts if yours(t)])
        takes = len({"|".join(t["id"].split("|")[:-1]) for t in ts})
        fams.append(
            {
                "family": f,
                "setups": len(keys),
                **st,
                "takes": takes,
                "verdict": verdict(st),
                "p": p_upper(st["won"], st["n"]),
                "yours": mine,
                "yoursVerdict": verdict(mine),
                "years": by_year(ts),
            }
        )
    for r, ok in zip(fams, bhy([r["p"] for r in fams])):
        r["bhy"] = ok
    system = card(trades)
    mine = card([t for t in trades if yours(t)])
    counts = {
        v: sum(1 for r in rows if r["verdict"] == v)
        for v in ("held", "low trust", "failed", "not judged")
    }
    counts_yours = {
        v: sum(1 for r in rows if r["yoursVerdict"] == v)
        for v in ("held", "low trust", "failed", "not judged")
    }
    judged = [r for r in rows if r["verdict"] != "not judged"]
    at70 = sum(1 for r in judged if r["win"] >= 0.70)
    at80 = sum(1 for r in judged if r["win"] >= 0.80)
    bhy_n = sum(1 for r in rows if r["bhy"])
    bhy_held = sum(1 for r in rows if r["bhy"] and r["verdict"] == "held")
    commit = subprocess.run(
        ["git", "-C", HERE, "rev-parse", "--short", "HEAD"],
        capture_output=True,
        text=True,
    ).stdout.strip()
    fp = hashlib.sha256(raw).hexdigest()[:16]
    base_metas = sorted(
        p for p in os.listdir(BASE) if p.startswith("baseL-") and p.endswith(".json")
    )
    coins_none = []
    for p in base_metas:
        m = json.load(open(os.path.join(BASE, p), encoding="utf-8"))
        if m["n"] == 0:
            coins_none.append(m["coin"])
    number = (
        f"system {pct(system['win'])} percent on {system['n']} trades, "
        f"setups held {counts['held']}, low trust {counts['low trust']}, "
        f"failed {counts['failed']}, not judged {counts['not judged']}"
    )
    json.dump(
        {
            "item": "s2.8",
            "commit": commit,
            "foundSha256": fp,
            "setups": rows,
            "families": fams,
            "system": system,
            "yours": mine,
            "counts": counts,
            "countsYours": counts_yours,
        },
        open(JUDGE_OUT, "w", encoding="utf-8"),
    )
    L = []
    w = L.append
    w("# The eight families on the validation years (item s2.8, 2026-10-26)")
    w("")
    w(
        f"**The result, written as it came: the system of all 98 setups won {pct(system['win'])} percent at 1.5R on "
        f"{system['n']} trades over {system['days']} days ({rr(system['avgR'])}R a trade, {system['totalR']:+.1f}R in all). "
        f"Of the 98 setups {counts['held']} held, {counts['low trust']} are low trust, {counts['failed']} failed and "
        f"{counts['not judged']} were not judged. {bhy_n} of 98 pass the Benjamini, Hochberg and Yekutieli correction at "
        f"5 percent against the break even rate of 40 percent ({bhy_held} of them held).** On your trades the system won "
        f"{pct(mine['win'])} percent on {mine['n']} trades over {mine['days']} days."
    )
    w("")
    w(
        "These conditions were read once on the validation years and can never be reused by stage 6: no rule, threshold or "
        "family of the 98 setups may come back as a trade of the map, whatever this read says. The validation answers held or "
        "failed and nothing more (`rules.md`), no loss here is studied."
    )
    w("")
    w(
        "These years were read before by three retired programs (`01_audit/unread.md`): the second round's hold out "
        "(1,197 candidates in three reads), the edge judge's walk forward (122 results) and the pre reset program's hold out."
    )
    w("")
    w("## How it was built")
    w("")
    w(
        f"- The base: `02_base/base_l.js` with AUTOPSY_START=2020-07-01, AUTOPSY_END=2022-04-25, ROWS2_DIR session-edge2/v6, "
        f"ROWS2_EXTRA session-edge2/v7-gap, EDGE_OUT edge/v2, into `%LOCALAPPDATA%/nexus-research/research/concepts/validation-baseL/` "
        f"(jobs validation-base-1 to 3, exit 0). {len(base_metas) - len(coins_none)} coins hold candidates. "
        f"{', '.join(coins_none)} have no candles in these years and produce nothing."
    )
    w(
        "- The gap pairs (the early takes of v7-gap) begin 2022-03-01, so they are thin here. No setup of the 98 reads them "
        "(the setups use pairs 0, 3, 5, 7, 9, 11 and 13), so no setup lost trades by it."
    )
    w(
        "- The trades: `05_improve/build_found.py` on the setups copy (`concepts/audit/setups_copy/setups.json`, the same MD5 as "
        "`04_setups/setups.json`) with AUTOPSY_DATA at the new base and NEXUS_SETUPS_DIR at the copy, the same chain as item "
        f"s1.6, into `concepts/validation/found_validation.json` (job validation-found). {len(trades)} trades, "
        f"{len(out_of_span)} outside 2020-07-01 to 2022-04-24. Nothing under `04_setups/` was written."
    )
    w(
        "- The judge: this script, `02_common/validation_families.py`. Win at 1.5R means R above 0 (every setup targets 1.5R). "
        "Days are Berlin dates of the order. Years apart are Berlin calendar years (2020 from July 1, 2022 to April 24)."
    )
    w(
        "- Your trades: entries from 06:00 to 24:00 Berlin and a stop of 3 percent or less. The entry is not priced again 2 "
        "minutes after the signal here: each trade keeps the builder's entry at the confirmation's close."
    )
    w(
        "- The p value is one sided binomial against 40 percent, corrected by Benjamini, Hochberg and Yekutieli at 5 percent "
        "across the 98 setups, and apart across the 8 families."
    )
    w(f"- Git commit `{commit}`, found file SHA-256 `{fp}`, no seed (nothing random).")
    w("")
    w("## The system")
    w("")
    w("| Line | System record | Your trades |")
    w("|---|---|---|")
    for label, f in (
        ("Trades backtested", lambda c: str(c["n"])),
        ("Winners and losers", lambda c: f"{c['won']} and {c['n'] - c['won']}"),
        ("Win rate at 1.5R", lambda c: pct(c["win"])),
        (
            "R per trade and total R",
            lambda c: f"{rr(c['avgR'])} and {c['totalR']:+.1f}",
        ),
        ("Distinct days with trades", lambda c: str(c["days"])),
        (
            "Trades the accounts took",
            lambda c: f"{c['accountTrades']}, {pct(c['accountWin'])} percent won",
        ),
        (
            "Accounts passed, failed, still open",
            lambda c: f"{c['passed']}, {c['failed']}, {c['open']}",
        ),
        ("Passes per year", lambda c: f"{c['passesPerYear']:.1f}"),
        (
            "Days per pass and per fail",
            lambda c: (
                f"{c['daysPerPass']:.1f} and {c['daysPerFail']:.1f}"
                if c["daysPerPass"] and c["daysPerFail"]
                else f"{c['daysPerPass']} and {c['daysPerFail']}"
            ),
        ),
        (
            "Longest losing streak (the record in order)",
            lambda c: str(c["losingStreak"]),
        ),
        (
            "Deepest drop in R (the record in order)",
            lambda c: f"{c['deepestDrop']:.1f}",
        ),
        ("Account trades per day", lambda c: f"{c['accountTradesPerDay']:.2f}"),
    ):
        w(f"| {label} | {f(system)} | {f(mine)} |")
    for y in YEARS:
        a, b = system["years"][y], mine["years"][y]
        pa = system["accountsByYear"].get(y, {"passed": 0, "failed": 0})
        pb = mine["accountsByYear"].get(y, {"passed": 0, "failed": 0})
        w(
            f"| {y} | {a['n']} trades, {pct(a['win'])} percent, {rr(a['avgR'])}R, {a['days']} days, "
            f"{pa['passed']} passed {pa['failed']} failed | {b['n']} trades, {pct(b['win'])} percent, {rr(b['avgR'])}R, "
            f"{b['days']} days, {pb['passed']} passed {pb['failed']} failed |"
        )
    w("")
    w(
        f"The span is {(TO - FROM).days} days ({SPAN_YEARS:.2f} years). The losing streak and the drop are read on every trade "
        "of the record in order, not only on those the accounts took."
    )
    w("")
    w("## The families")
    w("")
    w(
        "| Family | Setups | Trades (takes) | Won | Win rate | R a trade | Days | Verdict | BHY | Your trades | Yours win | "
        "Yours verdict | 2020 | 2021 | 2022 |"
    )
    w("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in fams:
        ys = " | ".join(
            f"{pct(r['years'][y]['win'])} ({r['years'][y]['n']})" for y in YEARS
        )
        w(
            f"| {r['family']} | {r['setups']} | {r['n']} ({r['takes']}) | {r['won']} | {pct(r['win'])} | {rr(r['avgR'])} | "
            f"{r['days']} | {r['verdict']} | {'yes' if r['bhy'] else 'no'} | {r['yours']['n']} | {pct(r['yours']['win'])} | "
            f"{r['yoursVerdict']} | {ys} |"
        )
    w("")
    w(
        "A family's trades are all its setups' trades. One take can sit in two setups of a family, the takes in brackets count "
        "it once. The two Asia families trade from 02:00 to 06:00 Berlin (20:00 to 24:00 New York), outside your hours, so "
        "they have no trades of yours."
    )
    w("")
    w("## The 98 setups")
    w("")
    most_n = max(rows, key=lambda r: r["n"])
    most_d = max(rows, key=lambda r: r["days"])
    w(
        f"{counts['not judged']} of 98 setups are not judged: the validation is {SPAN_YEARS:.2f} years against the four "
        f"learning years, the most trades of a setup here are {most_n['n']} ({most_n['key']}) and the most days "
        f"{most_d['days']} ({most_d['key']}), and only {len(judged)} of 98 reach both 30 trades and 80 days. They go to the new weeks (`rules.md`). "
        f"{sum(1 for r in rows if r['n'] == 0)} setups have no trade at all here."
    )
    w("")
    w(
        f"Held {counts['held']}, low trust {counts['low trust']}, failed {counts['failed']}, not judged "
        f"{counts['not judged']}. On your trades: held {counts_yours['held']}, low trust {counts_yours['low trust']}, failed "
        f"{counts_yours['failed']}, not judged {counts_yours['not judged']}. Of the {len(judged)} judged, {at70} won 70 percent "
        f"or more and {at80} won 80 percent or more (reported, never selected for)."
    )
    w("")
    w(
        "| Setup | Family | Learning n, win | Trades | Won | Win rate | R a trade | Days | Verdict | p | BHY | Yours n, win | "
        "2020 | 2021 | 2022 |"
    )
    w("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in rows:
        ys = " | ".join(
            f"{pct(r['years'][y]['win'])} ({r['years'][y]['n']})" for y in YEARS
        )
        w(
            f"| {r['key']} | {r['family']} | {r['learning']['n']}, {pct(r['learning']['win'])} | {r['n']} | {r['won']} | "
            f"{pct(r['win'])} | {rr(r['avgR'])} | {r['days']} | {r['verdict']} | {r['p']:.2g} | {'yes' if r['bhy'] else 'no'} | "
            f"{r['yours']['n']}, {pct(r['yours']['win'])} | {ys} |"
        )
    w("")
    w(
        "Every setup's numbers with its years and your trades are in "
        "`%LOCALAPPDATA%/nexus-research/research/concepts/validation/validation_judge.json`. The independent recount is "
        "`02_common/validation_families_check.py`."
    )
    text = "\n".join(L) + "\n"
    pathlib.Path(MD).write_text(text, encoding="utf-8")
    res = {
        "item": "s2.8",
        "date": "2026-10-26",
        "number": number,
        "pass": True,
        "evidence": [
            "02_common/validation_families.md",
            "02_common/validation_families.py",
            "02_common/validation_families_check.py",
        ],
        "note": (
            f"The 98 setups read once on 2020-07-01 to 2022-04-24: the system {pct(system['win'])} percent at 1.5R on "
            f"{system['n']} trades ({pct(mine['win'])} percent on {mine['n']} of your trades), {counts['held']} setups held, "
            f"{bhy_n} pass the correction, and these conditions can never be reused by stage 6."
        ),
    }
    pathlib.Path(RESULT).write_text(json.dumps(res, indent=1), encoding="utf-8")
    print(
        json.dumps({"number": number, "yours": [mine["n"], mine["win"]], "bhy": bhy_n})
    )


if __name__ == "__main__":
    main()

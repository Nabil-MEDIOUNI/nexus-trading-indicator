"""The deep research, stages 3 and 4: the report of the searches (search.py), real and shuffled side by side, per base.
For every pair, kind, trigger and exit: the candidates, the raw win rate, the rules kept at the bar (real against shuffled),
the best rule's shape (held or not) with its R per trade and passes per year on the learning set. Writes 08_deep/search.md
and search_summary.json.

    python cockpit/research/autopsy/08_deep/search_report.py
"""

import json
import os
import time

HERE = os.path.dirname(os.path.abspath(__file__))
LOCAL = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
DEEP = os.environ.get("DEEP_OUT") or os.path.join(
    LOCAL, "nexus-cockpit", "research", "deep"
)
SEARCH = os.path.join(DEEP, "search")


def pct(x):
    return "-" if x is None else f"{100 * x:.1f}"


def r_of(x):
    return "-" if x is None else f"{x:+.2f}"


def load(tag):
    f = os.path.join(SEARCH, f"{tag}.json")
    if not os.path.exists(f):
        return None
    try:
        return json.load(open(f, encoding="utf-8"))
    except json.JSONDecodeError:
        return None


def key_of(r):
    lb = r["label"]
    return (lb.get("segment"), lb.get("kind"), lb.get("trigger"), lb.get("exit"))


def pair_rows(real, shuf):
    """The real runs with their shuffled twin."""
    S = {key_of(r): r for r in (shuf or {}).get("results", [])}
    out = []
    for r in real.get("results", []):
        out.append((r, S.get(key_of(r))))
    return out


def summarize(tag_real, tag_shuf):
    real, shuf = load(tag_real), load(tag_shuf)
    if not real:
        return None
    rows = pair_rows(real, shuf)
    return {
        "tag": tag_real,
        "done": bool(real.get("done")),
        "shuffledDone": bool(shuf and shuf.get("done")),
        "rulesTried": real.get("rulesTried"),
        "shuffledTried": (shuf or {}).get("rulesTried"),
        "runs": len(rows),
        "passed": sum(r.get("passed", 0) for r, _ in rows),
        "shuffledPassed": sum((s or {}).get("passed", 0) for _, s in rows),
        "rows": rows,
    }


def best_rule(r):
    rules = r.get("rules") or []
    return rules[0] if rules else None


def main():
    t0 = time.time()
    tags = [("L", "L-shuffled"), ("R", "R-shuffled")] + [
        (f"T-k{k}", f"T-k{k}-shuffled") for k in range(21)
    ]
    summaries = [s for s in (summarize(a, b) for a, b in tags) if s]
    L = [
        "# The search on the pairs without a setup (stage 3) and the retracement entry (stage 4)",
        "",
    ]
    L.append(
        f"Written {time.strftime('%Y-%m-%d %H:%M')} Berlin by `08_deep/search_report.py` from `search.py` (the judge of `03_judge/grow.py`, up to four conditions, on the learning set only, the hold out never read). A rule is kept at the bar when it has 120 trades at 60 percent at its first target, each year of the learning set at 60 with 15 trades, each coin group at 55, one trade per coin at a time. The same search on outcomes shuffled inside each window, side and year is counted beside it. The shape: the best rule by win rate with 120 trades or more, held or not, with its R per trade and the passes and fails per year its trades make under the account rules on the learning set (three years of weeks). An exit whose first target is under 1.5R (1R, half at 1R) is judged by R per trade and passes per year, its win rate written for what it is."
    )
    L.append("")
    L.append("## In one table")
    L.append("")
    L.append(
        "| Base | Done | Rules tried | Shuffled tried | Runs | Rules kept at the bar | Kept on shuffled outcomes |"
    )
    L.append("|---|---|---|---|---|---|---|")
    for s in summaries:
        L.append(
            f"| {s['tag']} | {'yes' if s['done'] else 'running'}{'' if s['shuffledDone'] else ' (shuffled running)'} | {s['rulesTried']:,} | {s['shuffledTried'] if s['shuffledTried'] is None else f'{s["shuffledTried"]:,}'} | {s['runs']} | {s['passed']} | {s['shuffledPassed']} |"
        )
    L.append("")
    kept_all = []
    for s in summaries:
        # per pair and kind: the searches, the rules kept real and shuffled, the best raw pool, the best kept rule (the full
        # per run record stays in the JSON files under research/deep/search/, this page keeps under 2 MB)
        L.append(f"## {s['tag']}")
        L.append("")
        agg = {}
        for r, sh in s["rows"]:
            lb = r["label"]
            if r.get("skipped"):
                continue
            key = (lb.get("segment"), lb.get("kind"))
            a = agg.setdefault(
                key,
                {
                    "runs": 0,
                    "kept": 0,
                    "shuf": 0,
                    "cands": 0,
                    "raw": None,
                    "best": None,
                    "bestShape": None,
                },
            )
            a["runs"] += 1
            a["kept"] += r.get("passed", 0)
            a["shuf"] += (sh or {}).get("passed", 0) if sh else 0
            if r.get("candidates", 0) > a["cands"]:
                a["cands"], a["raw"] = r["candidates"], r.get("rawWin")
            b = best_rule(r)
            if b and (a["best"] is None or b["n"] > a["best"]["n"]):
                a["best"] = dict(b, trigger=lb.get("trigger"), exit=lb.get("exit"))
            shp = r.get("shape")
            if shp and (a["bestShape"] is None or shp["win"] > a["bestShape"]["win"]):
                a["bestShape"] = dict(
                    shp, trigger=lb.get("trigger"), exit=lb.get("exit")
                )
            for rule in r.get("rules") or []:
                kept_all.append(
                    {
                        "base": s["tag"],
                        **{
                            k: lb.get(k)
                            for k in ("segment", "kind", "trigger", "exit", "target")
                        },
                        "words": rule["words"],
                        "conds": rule["conds"],
                        "n": rule["n"],
                        "win": rule["win"],
                        "avgR": rule["avgR"],
                        "years": rule["years"],
                        "groups": rule["groups"],
                        "accounts": rule["accounts"],
                        "shuffledKeptHere": (sh or {}).get("passed", 0) if sh else None,
                        "ids": rule.get("ids"),
                    }
                )
        L.append(
            "| Pair | Kind | Searches | Biggest pool | Raw won | Rules kept | Kept on shuffled outcomes | Biggest kept rule | Trades | Won | R a trade | Passes a year | Best shape where nothing passed | Trades | Won |"
        )
        L.append("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for (seg, kind), a in sorted(agg.items(), key=lambda kv: -kv[1]["kept"]):
            b, shp = a["best"], a["bestShape"]
            acc = (b or {}).get("accounts") or {}
            L.append(
                f"| {seg} | {kind} | {a['runs']} | {a['cands']} | {pct(a['raw'])} | {a['kept']} | {a['shuf']} | {(b['trigger'] + ', ' + b['exit'] + ': ' + ', '.join(b['words'])) if b else '-'} | {b['n'] if b else '-'} | {pct(b['win']) if b else '-'} | {r_of(b['avgR']) if b else '-'} | {acc.get('passesPerYear', 0):.1f} | {(shp['trigger'] + ', ' + shp['exit'] + ': ' + ', '.join(shp['words'])) if shp else '-'} | {shp['n'] if shp else '-'} | {pct(shp['win']) if shp else '-'} |"
            )
        L.append("")
    open(os.path.join(HERE, "search.md"), "w", encoding="utf-8").write(
        "\n".join(L) + "\n"
    )
    json.dump(
        {
            "written": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "bases": [{k: v for k, v in s.items() if k != "rows"} for s in summaries],
            "kept": kept_all,
        },
        open(os.path.join(HERE, "search_summary.json"), "w", encoding="utf-8"),
        indent=1,
    )
    print(
        json.dumps(
            {
                "bases": len(summaries),
                "kept": len(kept_all),
                "seconds": round(time.time() - t0),
            }
        )
    )


if __name__ == "__main__":
    main()

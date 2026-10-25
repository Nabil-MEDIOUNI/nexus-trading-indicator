"""The exam of a search (00_rules.md, "The scenario research", 2026-10-25): every rule the judge kept on the four years
(grow.py's rules file) judged again, unchanged, on the exam base the search never read, one trade per coin at a time, and
the shuffled control's count beside it. Writes the plain report and the JSON; the rules it keeps are the ones at 60 percent
on the exam with 10 trades or more.

    python cockpit/research/autopsy/03_judge/exam.py --rules rules_s1.json --shuffled rules_s1_shuffled.json \
        --train DIR --exam DIR --out research/autopsy/07_scenarios
"""

import argparse
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "05_improve"))
import grow  # noqa: E402
import improve  # noqa: E402

COCKPIT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
EXAM_N, EXAM_BAR = 10, 0.60


def as_rule(r):
    return {
        "conf": r["conf"],
        "kind": r["kind"],
        "stopKind": r["stopKind"],
        "target": r["target"],
        "entry": r.get("entry", "close"),
        "pair": r.get("segmentCode"),
        "conds": r["conds"],
        "words": r.get("words", []),
    }


def on_base(folder, rules):
    grow.DATA = folder
    improve._cache.clear()
    out = []
    for r in rules:
        try:
            got = improve.judge("L", as_rule(r))
        except (KeyError, ValueError) as e:  # a column the base lacks
            out.append({"error": str(e)})
            continue
        got.pop("ids", None)
        out.append(got)
    return out


def pct(x):
    return "-" if x is None else f"{100 * x:.1f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rules", default=os.path.join(HERE, "rules_s1.json"))
    ap.add_argument("--shuffled", default=os.path.join(HERE, "rules_s1_shuffled.json"))
    ap.add_argument("--train", required=True)
    ap.add_argument("--exam", required=True)
    ap.add_argument(
        "--out", default=os.path.join(COCKPIT, "research", "autopsy", "07_scenarios")
    )
    a = ap.parse_args()
    real = json.load(open(a.rules, encoding="utf-8"))
    shuf = (
        json.load(open(a.shuffled, encoding="utf-8"))
        if os.path.exists(a.shuffled)
        else None
    )
    rules = real["list"]  # grow.py: "rules" is the count, "list" the rules
    t0 = time.time()
    exam = on_base(a.exam, rules)
    rows = []
    for r, e in zip(rules, exam):
        rows.append(
            {
                "segment": r.get("segment"),
                "pair": r.get("segmentCode"),
                "kind": r["kind"],
                "conf": r["conf"],
                "stopKind": r["stopKind"],
                "target": r["target"],
                "entry": r.get("entry", "close"),
                "words": r.get("words", []),
                "train": {
                    "n": r["n"],
                    "win": r["win"],
                    "avgR": r.get("avgR"),
                    "years": r.get("years"),
                },
                "exam": e,
                "examOk": bool(e.get("n", 0) >= EXAM_N and e.get("win", 0) >= EXAM_BAR),
            }
        )
    held = [x for x in rows if x["examOk"]]
    summary = {
        "rulesTried": real.get("rulesTried"),
        "rulesKept": len(rules),
        "shuffledKept": None if shuf is None else len(shuf.get("list", [])),
        "shuffledTried": None if shuf is None else shuf.get("rulesTried"),
        "examHeld": len(held),
        "examHeldTrades": sum(x["exam"]["n"] for x in held),
        "seconds": round(time.time() - t0),
    }
    json.dump(
        {"summary": summary, "rules": rows},
        open(os.path.join(a.out, "search.json"), "w", encoding="utf-8"),
        indent=1,
    )
    L = ["# The full search on the scenario base, and its exam", ""]
    L.append(
        f"The judge (`03_judge/grow.py`) on the four years 2022-04-25 to 2026-04-25 with the scenario columns as conditions: {summary['rulesTried']:,} rules tried, {summary['rulesKept']} kept at the bar (120 trades, 60 percent, every year, both coin groups, one trade per coin at a time). The same search on shuffled outcomes: {summary['shuffledTried'] if summary['shuffledTried'] is not None else '-'} tried, {summary['shuffledKept'] if summary['shuffledKept'] is not None else '-'} kept. The exam (2026-04-25 to 2026-10-25, never read by the search): {summary['examHeld']} of {summary['rulesKept']} hold 60 percent with 10 trades or more, {summary['examHeldTrades']} exam trades between them."
    )
    L.append("")
    if held:
        L.append("## The rules that hold on the exam")
        L.append("")
        L.append(
            "| Window pair | Kind | Entry | Stop | Target | Conditions | Four years | Exam |"
        )
        L.append("|---|---|---|---|---|---|---|---|")
        for x in sorted(held, key=lambda x: -x["exam"]["n"]):
            L.append(
                f"| {x['segment']} | {'reversal' if x['kind'] == 1 else 'break'} | {'5m' if x['conf'] == 1 else '15m'} {x['entry']} | past the {x['stopKind']} | {x['target'] or 'the next level'} | {', '.join(x['words'])} | {x['train']['n']} at {pct(x['train']['win'])} | {x['exam']['n']} at {pct(x['exam']['win'])} |"
            )
    else:
        L.append("No rule holds 60 percent on the exam.")
    L.append("")
    L.append("## Every rule kept on the four years, with its exam")
    L.append("")
    L.append(
        "| Window pair | Kind | Entry | Stop | Target | Conditions | Four years | Exam |"
    )
    L.append("|---|---|---|---|---|---|---|---|")
    for x in sorted(rows, key=lambda x: -x["train"]["n"]):
        L.append(
            f"| {x['segment']} | {'reversal' if x['kind'] == 1 else 'break'} | {'5m' if x['conf'] == 1 else '15m'} {x['entry']} | past the {x['stopKind']} | {x['target'] or 'the next level'} | {', '.join(x['words'])} | {x['train']['n']} at {pct(x['train']['win'])} | {x['exam'].get('n', 0)} at {pct(x['exam'].get('win'))} |"
        )
    open(os.path.join(a.out, "search.md"), "w", encoding="utf-8").write(
        "\n".join(L) + "\n"
    )
    print(json.dumps(summary))


if __name__ == "__main__":
    main()

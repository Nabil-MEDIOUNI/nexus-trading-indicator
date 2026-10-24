"""D160: every setup of 04_setups/setups.json judged again on the base rebuilt under the trading rule (no time exit,
05_improve/rebuild.sh -> %LOCALAPPDATA%/nexus-cockpit/research/autopsy-v3), with the judge unchanged (03_judge/grow.py: one
trade at a time per coin, at least 120 trades, 60 percent overall and every year, each coin group at 55). Beside each, its
first record. Nothing is searched or tuned: the same rules, the true exits.

    python cockpit/research/autopsy/05_improve/rejudge.py [--out cockpit/research/autopsy/05_improve/rejudge.json]
"""

import pathlib
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault(
    "AUTOPSY_DATA",
    os.path.join(
        os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
        "nexus-cockpit",
        "research",
        "autopsy-v3",
    ),
)
sys.path.insert(0, HERE)
import improve  # noqa: E402  (reads AUTOPSY_DATA through grow)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(HERE, "rejudge.json"))
    ap.add_argument(
        "--setups",
        default=improve.SETUPS,
        help="the setups to judge (D164: the refresh judges the first search's 384)",
    )
    a = ap.parse_args()
    setups = json.loads(pathlib.Path(a.setups).read_text(encoding="utf-8"))["setups"]
    rows = []
    for s in setups:
        rule = dict(s["rule"])
        if (
            s["base"] == "C"
            and "window" not in rule
            and s.get("segmentCode") is not None
        ):
            rule["window"] = s["segmentCode"]
        try:
            got = improve.judge(s["base"], rule)
        except (KeyError, ValueError) as e:
            rows.append({"key": s["key"], "name": s["name"], "error": str(e)})
            continue
        got.pop("ids", None)
        # D160: the trading rules' first line on the same setup (the Daily, 4H and 1H swing all with the trade), written
        # before the run, one change
        al = improve.variants(s["base"], rule, {"align"})
        aligned = None
        if al:
            aligned = improve.judge(s["base"], al[0][1])
            aligned.pop("ids", None)
        rows.append(
            {
                "key": s["key"],
                "name": s["name"],
                "family": s.get("family") or s["name"].split(", ")[0],
                "first": {"n": s["n"], "win": s["win"], "years": s["years"]},
                "now": got,
                "aligned": aligned,
            }
        )
    ok = [r for r in rows if r.get("now", {}).get("ok")]
    fam = {}
    for r in rows:
        if "now" in r:
            f = fam.setdefault(r["family"], {"setups": 0, "passing": 0})
            f["setups"] += 1
            f["passing"] += bool(r["now"]["ok"])
    summary = {
        "setups": len(rows),
        "passing": len(ok),
        "failing": len(rows) - len(ok),
        "errors": sum(1 for r in rows if "error" in r),
        "aligned_passing": sum(1 for r in rows if (r.get("aligned") or {}).get("ok")),
        "aligned_better": sum(
            1
            for r in rows
            if (r.get("aligned") or {}).get("ok")
            and r["aligned"]["win"] > r["now"]["win"]
        ),
        "families": len(fam),
        "families_with_a_passing_setup": sum(1 for f in fam.values() if f["passing"]),
        "win_before_mean": round(
            sum(r["first"]["win"] for r in rows if "now" in r)
            / max(1, sum(1 for r in rows if "now" in r)),
            4,
        ),
        "win_now_mean": round(
            sum(r["now"]["win"] for r in rows if "now" in r)
            / max(1, sum(1 for r in rows if "now" in r)),
            4,
        ),
        "data": os.environ["AUTOPSY_DATA"],
    }
    pathlib.Path(a.out).write_text(
        json.dumps({"summary": summary, "families": fam, "setups": rows}, indent=1),
        encoding="utf-8",
    )
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()

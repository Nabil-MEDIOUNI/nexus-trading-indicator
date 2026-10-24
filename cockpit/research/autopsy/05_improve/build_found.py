"""D168: every setup's trades built from the research data as it stands (the base rebuilt to the run's last day), with the
same builders that make the Backtest list (04_setups/found_l.js, found_c.js) and the same reading of a rule that judges it
(improve.judge). The refresh judged the system on the first search's trades, which stop on the day that base ended; built
again, the gate, the comparison with the setups before and the forward rule all read the same up to date trades.

Each trade is tagged with its setup's own key (the builders number the setups by their place in the list: L1, C1, ...).

    python cockpit/research/autopsy/05_improve/build_found.py SETUPS_IN.json FOUND_OUT.json
"""

import pathlib
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_version  # noqa: E402  (sets AUTOPSY_DATA, the base's folder)
import improve  # noqa: E402

BUILDERS = {"L": "found_l.js", "C": "found_c.js"}


def entries_of(b, setups):
    out = []
    for s in setups:
        rule = dict(s["rule"])
        j = improve.judge(b, rule)
        seg = rule.get("pair") if b == "L" else rule.get("window")
        e = dict(
            rule,
            words=list(rule.get("words") or []),
            n=j["n"],
            win=j["win"],
            avgR=j["avgR"],
            years=j["years"],
            groups=j["groups"],
            rows=make_version.rows_of(b, rule, j["ids"]),
            segment=s.get("segment"),
            segmentCode=seg,
        )
        if b == "C":
            e.setdefault("window", rule.get("window"))
        out.append(e)
    return out


def build(setups):
    """The trades of these setups, each tagged with its key; and per key the record the judge read."""
    trades, records = [], {}
    for b, script in BUILDERS.items():
        ss = [s for s in setups if s["base"] == b]
        if not ss:
            continue
        tmp = tempfile.mkdtemp(prefix="nexus-build-")
        meta_file = sorted(
            p
            for p in os.listdir(make_version.DATA)
            if p.startswith(f"base{b}-") and p.endswith(".json")
        )[0]
        meta = json.load(
            open(os.path.join(make_version.DATA, meta_file), encoding="utf-8")
        )
        ents = entries_of(b, ss)
        rules_file, out_file = (
            os.path.join(tmp, f"rules_{b}.json"),
            os.path.join(tmp, "out.json"),
        )
        pathlib.Path(rules_file).write_text(
            json.dumps({"base": b, "coins": meta["coins"], "list": ents}),
            encoding="utf-8",
        )
        r = subprocess.run(
            [
                "node",
                "--no-warnings",
                "--max-old-space-size=4000",
                os.path.join(HERE, "..", "04_setups", script),
                rules_file,
            ],
            env={**os.environ, "AUTOPSY_OUT": make_version.DATA, "FOUND_OUT": out_file},
            capture_output=True,
            text=True,
            timeout=3 * 3600,
        )
        if r.returncode != 0:
            raise SystemExit(
                json.dumps(
                    {
                        "error": f"the {b} builder failed: {(r.stderr or r.stdout)[-300:]}"
                    }
                )
            )
        built = json.loads(pathlib.Path(out_file).read_text(encoding="utf-8"))["setups"]
        assert len(built) == len(ss), (b, len(built), len(ss))
        for s, e, bs in zip(ss, ents, built):
            tag = s["key"].lower()
            records[s["key"]] = {
                k: e[k] for k in ("n", "win", "avgR", "years", "groups")
            }
            for t in bs.get("trades") or []:
                parts = t["id"].split("|")
                trades.append(dict(t, id="|".join(parts[:-1] + [tag])))
    return trades, records


def main():
    src, dst = sys.argv[1], sys.argv[2]
    setups = json.loads(pathlib.Path(src).read_text(encoding="utf-8"))["setups"]
    trades, records = build(setups)
    pathlib.Path(dst).write_text(json.dumps(trades), encoding="utf-8")
    print(
        json.dumps(
            {
                "setups": len(setups),
                "trades": len(trades),
                "withTrades": len({t["id"].split("|")[-1] for t in trades}),
            }
        )
    )


if __name__ == "__main__":
    main()

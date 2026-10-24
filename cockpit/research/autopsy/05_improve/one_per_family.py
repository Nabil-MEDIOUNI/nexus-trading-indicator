"""D163 (14.5): one setup per family in the detector.

The system gate (system_gate.py) showed the 199 setups together, one trade per take, win 56.8 percent (under the criteria),
while one setup per family, the one with the best record, wins 64.7 percent with every year above 62 (2,548 trades in the
four years). A family's variants share their winners and spread their losers: more variants is more noise, not more edge.

  04_setups/setups.json  -> kept as 04_setups/setups-199.json, replaced by the 24 (one per family), each with its record on the
                            rebuilt base and the family's other variants listed under `variants` (kept, not detected)
  04_setups/found.json   -> kept as 04_setups/found-199.json, replaced by the trades of the 24

Then `node cockpit/research/autopsy/04_setups/import_found.js` puts the Backtest list in the running server. Run once.

    python cockpit/research/autopsy/05_improve/one_per_family.py
"""

import pathlib
import json
import os
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
SET = os.path.join(HERE, "..", "04_setups")


def main():
    keep_s, keep_f = (
        os.path.join(SET, "setups-199.json"),
        os.path.join(SET, "found-199.json"),
    )
    if os.path.exists(keep_s) or os.path.exists(keep_f):
        print("already switched: setups-199.json or found-199.json exists")
        return
    data = json.loads(
        pathlib.Path(os.path.join(SET, "setups.json")).read_text(encoding="utf-8")
    )
    setups = data["setups"]
    fam = lambda s: s.get("family") or s["name"].split(", ")[0]  # noqa: E731
    best = {}
    for s in setups:
        f = fam(s)
        if f not in best or (s["win"], s["n"]) > (best[f]["win"], best[f]["n"]):
            best[f] = s
    chosen = []
    for f, s in sorted(best.items(), key=lambda kv: -kv[1]["win"]):
        others = [
            {"key": x["key"], "name": x["name"], "n": x["n"], "win": x["win"]}
            for x in setups
            if fam(x) == f and x["key"] != s["key"]
        ]
        chosen.append(dict(s, family=f, variants=others))
    shutil.copyfile(os.path.join(SET, "setups.json"), keep_s)
    shutil.copyfile(os.path.join(SET, "found.json"), keep_f)
    keys = {s["key"].lower() for s in chosen}
    found = [
        x
        for x in json.loads(pathlib.Path(keep_f).read_text(encoding="utf-8"))
        if x["id"].split("|")[-1].lower() in keys
    ]
    pathlib.Path(os.path.join(SET, "found.json")).write_text(
        json.dumps(found), encoding="utf-8"
    )
    pathlib.Path(os.path.join(SET, "setups.json")).write_text(
        json.dumps(
            {
                "written": "2026-10-19, D163: one setup per family, the one with the best record on the base rebuilt without a time exit (05_improve/one_per_family.py); the family's other variants under variants, kept and not detected",
                "setups": chosen,
            },
            indent=1,
        ),
        encoding="utf-8",
    )
    won = sum(1 for x in found if (x.get("result") or {}).get("R", 0) > 0)
    print(
        json.dumps(
            {
                "setups": len(chosen),
                "trades": len(found),
                "won": round(won / max(1, len(found)), 4),
            }
        )
    )


if __name__ == "__main__":
    main()

"""D161, the trader's word of 2026-10-19 ("only the 199"): the detector runs the setups that meet the criteria without a time exit.

  04_setups/setups.json   -> kept as 04_setups/setups-first.json, replaced by 05_improve/setups-v3.json (the 199, their records
                             on the rebuilt base, the first record kept as `first`)
  04_setups/found.json    -> kept as 04_setups/found-first.json, replaced by the trades of the 199 only, each trade the 36 hours
                             ended played on the 1m history to its stop or its target (no_time_exit.play); one that reached
                             neither in 120 days is left out

Then `node cockpit/research/autopsy/04_setups/import_found.js` puts the Backtest list in the running server (a trade in
review keeps its state). Run once; a second run finds the first copies and stops.

    python cockpit/research/autopsy/05_improve/switch.py
"""

import pathlib
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SET = os.path.join(HERE, "..", "04_setups")
sys.path.insert(0, HERE)
import no_time_exit  # noqa: E402


def main():
    first_s, first_f = (
        os.path.join(SET, "setups-first.json"),
        os.path.join(SET, "found-first.json"),
    )
    if os.path.exists(first_s) or os.path.exists(first_f):
        print("already switched: setups-first.json or found-first.json exists")
        return
    v3 = json.loads(
        pathlib.Path(os.path.join(HERE, "setups-v3.json")).read_text(encoding="utf-8")
    )
    keys = {s["key"].lower() for s in v3["setups"]}
    shutil.copyfile(os.path.join(SET, "setups.json"), first_s)
    shutil.copyfile(os.path.join(SET, "found.json"), first_f)
    found = json.loads(pathlib.Path(first_f).read_text(encoding="utf-8"))
    h = no_time_exit.kraken_history.History()
    out, played, left = [], 0, 0
    for f in found:
        if f["id"].split("|")[-1].lower() not in keys:
            continue
        r = f.get("result") or {}
        if r.get("exit") == "time":
            got = no_time_exit.play(h, f)
            played += 1
            if got is None:
                left += 1
                continue
            f = dict(
                f,
                result={
                    "exit": got["exit"],
                    "R": got["R"],
                    "at": got["at"],
                    "minute": True,
                },
            )
        out.append(f)
    pathlib.Path(os.path.join(SET, "found.json")).write_text(
        json.dumps(out), encoding="utf-8"
    )
    pathlib.Path(os.path.join(SET, "setups.json")).write_text(
        json.dumps({"written": v3["written"], "setups": v3["setups"]}, indent=1),
        encoding="utf-8",
    )
    won = sum(1 for f in out if (f.get("result") or {}).get("R", 0) > 0)
    print(
        json.dumps(
            {
                "setups": len(v3["setups"]),
                "trades": len(out),
                "of": len(found),
                "played_on": played,
                "left_out": left,
                "won": round(won / max(1, len(out)), 4),
            }
        )
    )


if __name__ == "__main__":
    main()

"""D164: the setups the system gate keeps become the detector's setups and the Backtest list.

    python cockpit/research/autopsy/05_improve/apply_gate.py [system_gate_max_0.62.json] [--setups setups-199.json] [--found found-199.json]

Reads the gate's `keep` list, writes 04_setups/setups.json (each setup with its record and its family) and 04_setups/found.json
(the trades of those setups), and keeps the files it replaces as setups-before.json and found-before.json. Then
`node cockpit/research/autopsy/04_setups/import_found.js` puts the list in the running server.
"""

import pathlib
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SET = os.environ.get("NEXUS_SETUPS_DIR") or os.path.join(
    HERE, "..", "04_setups"
)  # a copy for the tests


def arg(flag, default):
    return sys.argv[sys.argv.index(flag) + 1] if flag in sys.argv else default


def main():
    gate_path = next(
        (a for a in sys.argv[1:] if a.endswith(".json") and "gate" in a),
        os.path.join(HERE, "system_gate_max_0.62.json"),
    )
    gate = json.loads(pathlib.Path(gate_path).read_text(encoding="utf-8"))
    keep = {k.lower() for k in gate["keep"]}
    setups = json.load(
        open(arg("--setups", os.path.join(SET, "setups-199.json")), encoding="utf-8")
    )["setups"]
    found = json.load(
        open(arg("--found", os.path.join(SET, "found-199.json")), encoding="utf-8")
    )
    fam = lambda s: s.get("family") or s["name"].split(", ")[0]  # noqa: E731
    chosen = sorted(
        (dict(s, family=fam(s)) for s in setups if s["key"].lower() in keep),
        key=lambda s: -s["win"],
    )
    sys.path.insert(0, HERE)
    from system_gate import (
        trade_key,
    )  # base C's trades are tagged a1 to a5 for C1 to C5 (D165)

    trades = [x for x in found if trade_key(x["id"]) in keep]
    # D166, the trader: "reliable no matter what the setups change": a gate that kept nothing, or a system under the bar, never
    # replaces the setups that run (an empty setups.json would stop the detector without a word); nothing is written
    if not chosen or not trades or gate["system"].get("ok") is False:
        raise SystemExit(
            json.dumps(
                {
                    "error": f"the gate's result is not applied: {len(chosen)} setups, {len(trades)} trades, the system ok {gate['system'].get('ok')}; the running setups stay"
                }
            )
        )
    for name in ("setups.json", "found.json"):
        src = os.path.join(SET, name)
        if os.path.exists(src):
            shutil.copyfile(
                src, os.path.join(SET, name.replace(".json", "-before.json"))
            )
    pathlib.Path(os.path.join(SET, "found.json")).write_text(
        json.dumps(trades), encoding="utf-8"
    )
    pathlib.Path(os.path.join(SET, "setups.json")).write_text(
        json.dumps(
            {
                "written": f"{gate.get('written') or '2026-10-20'}, D164: the setups the system gate keeps ({os.path.basename(gate_path)}): the whole system, one trade per take and one per coin, at {gate['system']['win']:.3f} over the four years, every year at the bar",
                "gate": {"system": gate["system"], "start": gate.get("start")},
                "setups": chosen,
            },
            indent=1,
        ),
        encoding="utf-8",
    )
    won = sum(1 for x in trades if (x.get("result") or {}).get("R", 0) > 0)
    print(
        json.dumps(
            {
                "setups": len(chosen),
                "families": len({s["family"] for s in chosen}),
                "trades": len(trades),
                "won_in_list": round(won / max(1, len(trades)), 4),
                "system": gate["system"]["win"],
            }
        )
    )


if __name__ == "__main__":
    main()

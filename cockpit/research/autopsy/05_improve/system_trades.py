"""D174, the trader: "the best back-tested trades". The Backtest list as the system trades it: one trade per take (the reading of
the setup the record ranks first, as Live shows it), one per coin at a time (system_gate.system_of), read with the ranks the
server gives now. Judged by the criteria (system_gate.judge) and written for the import (import_found.js reads FOUND_FILE).

    python cockpit/research/autopsy/05_improve/system_trades.py [http://127.0.0.1:8000] [--out found-system.json]
"""

import pathlib
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import system_gate as G  # noqa: E402

FOUND = os.path.join(HERE, "..", "04_setups", "found.json")
SETUPS = os.path.join(HERE, "..", "04_setups", "setups.json")


def main():
    url = next(
        (a for a in sys.argv[1:] if a.startswith("http")), "http://127.0.0.1:8000"
    ).rstrip("/")
    out = (
        sys.argv[sys.argv.index("--out") + 1]
        if "--out" in sys.argv
        else os.path.join(HERE, "..", "04_setups", "found-system.json")
    )
    fams = {
        f["family"]: f
        for f in json.load(
            urllib.request.urlopen(url + "/api/edge/families", timeout=120)
        )["families"]
    }
    setups = {
        s["key"].lower(): s
        for s in json.loads(pathlib.Path(SETUPS).read_text(encoding="utf-8"))["setups"]
    }
    found = json.loads(pathlib.Path(FOUND).read_text(encoding="utf-8"))
    fam = lambda s: str(s or "").split(", ")[0]  # noqa: E731
    rows, by_id = [], {}
    for f in found:
        r = f.get("result") or {}
        if r.get("R") is None:
            continue
        x = {
            "id": f["id"],
            "coin": f["coin"],
            "orderAt": f["orderAt"],
            "take": (f["coin"], f.get("touchAt") or f["orderAt"]),
            "R": r["R"],
            "key": G.trade_key(f["id"]),
            "family": fam(f["setup"]),
            "side": f["side"],
            "exitAt": r.get("at") or f["orderAt"],
        }
        rows.append(x)
        by_id[f["id"]] = f
    rank = lambda x: (fams.get(x["family"]) or {}).get("rank", 10**6)  # noqa: E731
    picked = G.system_of(rows, set(setups), setups, rank)
    end = max(x["orderAt"] for x in rows)
    verdict = G.judge(picked, end)
    pathlib.Path(out).write_text(
        json.dumps([by_id[x["id"]] for x in picked]), encoding="utf-8"
    )
    print(json.dumps({"trades": len(picked), "of": len(rows), **verdict}))


if __name__ == "__main__":
    main()

"""D174, the gate with the ranks Live picks by. The gate of D164 picks one setup per take by the families' ranks the server gave
before the switch; once the new setups run, their families get ranks of their own, other setups win some takes, and the
system as traded is not the system the gate judged (2026-10-22: 60.1 percent, but two years at 59.9 and 59.7). Here the ranks
are the server's own function (edge_stats.families) on the four years of the setups kept plus the forward test, and the gate
runs again with them until the setups kept no longer change; the system is then judged with the ranks it will have.

    python cockpit/research/autopsy/05_improve/regate.py [http://127.0.0.1:8000] [--bar 0.60]
writes refresh/candidate/gate.json (for apply_gate.py) and 04_setups/family-backtest-next.json (moved beside setups.json when
the system is applied).
"""

import pathlib
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(COCKPIT, "server"))
import edge_stats  # noqa: E402
import system_gate as G  # noqa: E402

LOCAL = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")), "nexus-cockpit", "research"
)
CAND = os.path.join(LOCAL, "refresh", "candidate")


def main():
    url = next(
        (a for a in sys.argv[1:] if a.startswith("http")), "http://127.0.0.1:8000"
    ).rstrip("/")
    bar = float(sys.argv[sys.argv.index("--bar") + 1]) if "--bar" in sys.argv else 0.60
    setups = {
        s["key"].lower(): s
        for s in json.load(
            open(os.path.join(CAND, "setups-candidates.json"), encoding="utf-8")
        )["setups"]
    }
    found = json.loads(
        pathlib.Path(os.path.join(CAND, "found-built.json")).read_text(encoding="utf-8")
    )
    # the forward test as the server counts it (D176: the folded readings out), and its winners including the archived ones
    # (D176: a setup that left in an earlier switch keeps its claim; C2 and C4 left on 2026-10-22 with three winners unseen)
    every = [
        f
        for f in json.load(
            urllib.request.urlopen(url + "/api/lab/findings?archived=1", timeout=300)
        )["findings"]
        if f.get("source") == "live" and not f.get("folded")
    ]
    forward = [f for f in every if not f.get("archived")]
    fam = lambda s: str(s or "").split(", ")[0]  # noqa: E731
    rows = []
    for f in found:
        r = f.get("result") or {}
        if r.get("R") is None:
            continue
        rows.append(
            {
                "coin": f["coin"],
                "orderAt": f["orderAt"],
                "take": (f["coin"], f.get("touchAt") or f["orderAt"]),
                "R": r["R"],
                "key": G.trade_key(f["id"]),
                "family": fam(f["setup"]),
                "side": f["side"],
                "exitAt": r.get("at") or f["orderAt"],
            }
        )
    end = max(x["orderAt"] for x in rows)

    def ranks_of(keep):
        """The families' ranks the server will give with these setups: their four years of trades and the forward test."""
        kept = [
            dict(f, source="autopsy") for f in found if G.trade_key(f["id"]) in keep
        ]
        fl = edge_stats.families(kept + forward, [setups[k] for k in keep])
        return {x["family"]: x["rank"] for x in fl}, fl

    best = {}
    for key, s in setups.items():
        f = fam(s["name"])
        if f not in best or (s["win"], s["n"]) > (
            setups[best[f]]["win"],
            setups[best[f]]["n"],
        ):
            best[f] = key
    rest = sorted(
        (k for k in setups if k not in best.values()),
        key=lambda k: (-setups[k]["win"], -setups[k]["n"]),
    )
    # the ranks fixed once, from every setup that met the criteria on its own (the family's four years) and the forward test:
    # a rank that hung on the setups kept moved with each gate and never settled (eight rounds, 272 to 297 setups)
    rk, fl = ranks_of(set(setups))
    rank = lambda x: rk.get(x["family"], 10**6)  # noqa: E731
    # D175, the forward rule (D168: "the trades that were winners in the forward testing, they should remain winners"): a setup
    # with a forward winner stays while it meets the criteria on its own; the gate is grown around it and never drops it
    held = {
        str(f["id"]).split("|")[3].lower()
        for f in every
        if str(f.get("id", "")).startswith("live|")
        and str(f["id"]).split("|")[2] == "autopsy"
        and (
            ((f.get("result") or {}).get("R") or 0) > 0
            # D176: a trade open now could still be a winner: its setup stays until it ends
            or (
                not f.get("archived")
                and f.get("entry")
                and (f.get("result") or {}).get("R") is None
                and (f.get("live") or {}).get("state") in ("active", "entry")
            )
        )
    } & set(setups)
    guarded = {k: (dict(s, win=2.0) if k in held else s) for k, s in setups.items()}
    keep, added, dropped, start, final = G.grow(
        rows,
        guarded,
        rank,
        end,
        set(best.values()) | held,
        [k for k in rest if k not in held],
        bar,
    )
    print(
        f"held for their forward winners: {sorted(held)}, all kept: {held <= keep}",
        flush=True,
    )
    history = [{"setups": len(keep), "system": final, "held": sorted(held)}]
    traded = G.judge(G.system_of(rows, keep, setups, rank), end, 0.60)
    print(
        f"bar {bar}: {len(keep)} setups, as traded {traded['n']} trades, {100 * traded['win']:.2f}%, years {[w for _, w in traded['years']]}, groups {[w for _, w in traded['groups']]}, ok {traded['ok']}",
        flush=True,
    )
    fams_kept = {fam(setups[k]["name"]) for k in keep}
    fl = [x for x in fl if x["family"] in fams_kept]
    # what each family shows: its trades in the system (one per take, one per coin at a time); its rank: the pool's record
    shown = {}
    for x in G.system_of(rows, keep, setups, rank):
        r = shown.setdefault(x["family"], {"n": 0, "won": 0, "R": 0.0})
        r["n"] += 1
        r["won"] += 1 if x["R"] > 0 else 0
        r["R"] = round(r["R"] + x["R"], 2)
    pathlib.Path(os.path.join(CAND, "gate.json")).write_text(
        json.dumps(
            {
                "keep": sorted(keep),
                "added": added,
                "dropped": dropped,
                "system": traded,
                "start": start,
                "bar": bar,
                "iterations": history,
            },
            indent=1,
        ),
        encoding="utf-8",
    )
    pathlib.Path(
        os.path.join(HERE, "..", "04_setups", "family-backtest-next.json")
    ).write_text(
        json.dumps(
            {
                "written": "D174: the families' four year records of the setups kept, the backtest part of their rank",
                "families": [
                    {
                        "family": x["family"],
                        **shown.get(x["family"], {"n": 0, "won": 0, "R": 0.0}),
                        "rank": {k: x["backtest"][k] for k in ("n", "won")},
                    }
                    for x in fl
                ],
            },
            indent=1,
        ),
        encoding="utf-8",
    )
    print(json.dumps({"setups": len(keep), "traded": traded}))


if __name__ == "__main__":
    main()

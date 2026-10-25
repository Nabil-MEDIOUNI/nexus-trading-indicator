"""The system's families (D183): the setups of the families named in FAMILIES, taken from the search pools and the archived old
list, written as 04_setups/setups.json with plain keys (F1, F2, ...). Each setup's window pair index is mapped from the search's
pair list (70 pairs, the early takes among them) to the engine's (35, no early take). A setup whose pair was an early take is
left out: a level touched before the window is dead for it.

    python cockpit/tools/families.py [--out cockpit/research/autopsy/04_setups/setups.json]
"""

import argparse
import datetime as dt
import json
import os
import pathlib
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.dirname(HERE)
AUT = os.path.join(COCKPIT, "research", "autopsy")
LOCAL = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-cockpit",
    "research",
    "d183",
)
# the eight families (research/audit/04_morning_report.md and the table of 2026-10-25): 60 percent on the four years with 120
# trades or more, the level taken inside the window; none passed the six month exam, so they run in shadow until the forward
# record says otherwise
FAMILIES = [
    "NY midday: NY AM high or low reversal",
    "London: Asia high or low break",
    "After London: London high or low reversal",
    "Asia: yesterday high or low reversal",
    "Asia: yesterday's NY PM high or low break",
    "London: Asia high or low reversal",
    "NY PM: NY AM high or low reversal",
    "After NY PM: NY PM high or low reversal",
]
IN_WINDOW = [
    "London|Asia",
    "NYAM|London",
    "NYAM|Asia",
    "NYPM|NYAM",
    "NYPM|London",
    "Out1|London",
    "Out1|Asia",
    "Out2|NYAM",
    "Out2|London",
    "Out3|NYPM",
    "Out3|NYAM",
]
NEXT = [
    "Asia|pNYPM",
    "Asia|pNYAM",
    "Asia|pDay",
    "London|pNYPM",
    "London|pNYAM",
    "London|pDay",
    "NYAM|pDay",
    "NYPM|pDay",
]
NEXT2 = [
    "London|pLondon",
    "NYAM|pNYAM",
    "NYAM|pNYPM",
    "NYPM|pNYPM",
    "NYPM|pNYAM",
    "Out1|pDay",
    "Out2|pDay",
    "Out3|pDay",
]
NEXT3 = [
    "Asia|p2Day",
    "London|p2Day",
    "NYAM|p2Day",
    "NYPM|p2Day",
    "London|p2NYPM",
    "NYAM|p2NYPM",
    "NYPM|p2NYPM",
    "NYPM|p2NYAM",
]
early = lambda ks: [k + "|early" for k in ks]  # noqa: E731
OLD70 = (
    IN_WINDOW
    + early(IN_WINDOW)
    + NEXT
    + early(NEXT)
    + NEXT2
    + early(NEXT2)
    + NEXT3
    + early(NEXT3)
)
OLD54 = OLD70[:54]  # the archived list's pairs (before the two days ago pairs)


def engine_pairs():
    out = subprocess.check_output(
        [
            "node",
            "-e",
            "console.log(JSON.stringify(require('./engine/session-edge2.js').PAIRS.map(p=>p.key)))",
        ],
        cwd=COCKPIT,
    )
    return json.loads(out.decode())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(AUT, "04_setups", "setups.json"))
    a = ap.parse_args()
    new = engine_pairs()
    found = []
    for src, lst in (
        ("open", OLD70),
        ("dironly", OLD70),
        ("midonly", OLD70),
        ("fifth", OLD70),
    ):
        p = os.path.join(LOCAL, src, "pool.json")
        if not os.path.exists(p):
            continue
        for s in json.load(open(p, encoding="utf-8"))["setups"]:
            if s["family"] in FAMILIES:
                found.append((src, lst, s))
    arch = os.path.join(AUT, "archive", "d183-broken-levels", "setups.json")
    if os.path.exists(arch):
        for s in json.load(open(arch, encoding="utf-8"))["setups"]:
            if (s.get("family") or s["name"].split(", ")[0]) in FAMILIES:
                found.append(("old list", OLD54, s))
    out, seen = [], set()
    for src, lst, s in found:
        rule = dict(s["rule"])
        idx = rule.get("pair")
        key = lst[idx] if idx is not None and idx < len(lst) else None
        if key is None or key.endswith("|early") or key not in new:
            continue
        rule["pair"] = new.index(key)
        sig = (
            s["family"],
            json.dumps(rule["conds"], sort_keys=True),
            rule.get("conf"),
            rule.get("kind"),
            rule.get("stopKind"),
            rule.get("target"),
            rule.get("entry"),
        )
        if sig in seen:
            continue
        seen.add(sig)
        out.append(
            {
                "key": f"F{len(out) + 1}",
                "base": "L",
                "name": s["name"],
                "rule": rule,
                "family": s["family"],
                "segment": s.get("segment"),
                "from": src,
                "n": s.get("n"),
                "win": s.get("win"),
                "avgR": s.get("avgR"),
                "years": s.get("years"),
                "groups": s.get("groups"),
                "baseline": s.get("baseline"),
            }
        )
    fam_count = {}
    for s in out:
        fam_count[s["family"]] = fam_count.get(s["family"], 0) + 1
    pathlib.Path(a.out).write_text(
        json.dumps(
            {
                "written": dt.datetime.now(dt.timezone.utc).isoformat(),
                "mode": "shadow",
                "families": FAMILIES,
                "setups": out,
            }
        ),
        encoding="utf-8",
    )
    print(json.dumps({"setups": len(out), "families": fam_count}))


if __name__ == "__main__":
    main()

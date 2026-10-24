"""D160 (4): the setups' reviews from the forward test's lessons.

For each family with reviewed forward losses: the causes of its lessons (Claude's reviews, `proposal.lesson`), counting a cause
of a position (entry, stop, target) only when its lesson position won on the minutes (`result.holds`), context and detector as
said. Each setup of the family the detector runs is tried with those changes only (05_improve/improve.py on the rebuilt base),
each judged as the program judges; a change is offered when it passes, wins more often than the setup as it stands and keeps
its trades. The number of changes tried is counted (each is a comparison). Nothing is applied: the trader approves.

    python cockpit/research/autopsy/05_improve/review_setups.py [http://127.0.0.1:8000]
"""

import pathlib
import collections
import json
import os
import sys
import urllib.request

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
import improve  # noqa: E402

MAP = {
    "entry": "entry",
    "stop": "stop",
    "target": "target",
    "context": "context",
    "detector": "detector",
    "invalid": "detector",
}


def main():
    url = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000").rstrip("/")
    get = lambda p: json.load(urllib.request.urlopen(url + p, timeout=120))  # noqa: E731
    trades = {t["id"]: t for t in get("/api/lab/trades")["trades"]}
    fam = lambda s: str(s or "").replace(" (forming)", "").split(", ")[0]  # noqa: E731
    causes = collections.defaultdict(collections.Counter)
    for f in get("/api/lab/findings?live=1")["findings"]:
        t = trades.get(f.get("tradeId"))
        lesson = (
            ((t or {}).get("proposal") or {}).get("lesson")
            if t and t.get("reviewedBy") == "claude"
            else None
        )
        if not lesson or (t.get("proposal") or {}).get("samePositionAs"):
            continue
        c = lesson.get("cause")
        if c in ("entry", "stop", "target") and not (lesson.get("result") or {}).get(
            "holds"
        ):
            continue  # its own position lost too: the lesson does not explain the loss
        if c in MAP:
            causes[fam(f.get("setup"))][MAP[c]] += 1
    setups = json.loads(pathlib.Path(improve.SETUPS).read_text(encoding="utf-8"))[
        "setups"
    ]
    out, tried = [], 0
    for family, cs in sorted(causes.items(), key=lambda kv: -sum(kv[1].values())):
        mine = [s for s in setups if fam(s["name"]) == family]
        for s in mine:
            got = improve.review(s["key"], set(cs))
            tried += got["tried"]
            out.append(
                {
                    "family": family,
                    "causes": dict(cs),
                    "key": s["key"],
                    "asItStands": got["asItStands"],
                    "offer": got.get("offer"),
                    "say": got["say"],
                    "tried": got["tried"],
                }
            )
    offers = [o for o in out if o["offer"]]
    summary = {
        "families": len(causes),
        "setups_reviewed": len(out),
        "changes_tried": tried,
        "offers": len(offers),
    }
    pathlib.Path(os.path.join(HERE, "review_setups.json")).write_text(
        json.dumps({"summary": summary, "reviews": out}, indent=1, default=float),
        encoding="utf-8",
    )
    print(json.dumps(summary, indent=1))
    for o in offers:
        a, b = o["asItStands"], o["offer"]
        print(
            f"  {o['key']} {o['family']}: {b['change']}: {a['n']} -> {b['n']} trades, {100 * a['win']:.0f}% -> {100 * b['win']:.0f}%"
        )


if __name__ == "__main__":
    main()

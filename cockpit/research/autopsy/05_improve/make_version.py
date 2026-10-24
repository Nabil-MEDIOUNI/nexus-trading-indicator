"""D165: a setup's change tested on the four years, and when it passes, its new version (the trader, 2026-10-20: "reviewing a
forward test that lost, I can adjust it in a way that creates a fresh backtesting, and if it scores great, it becomes a fresh
start for that setup ... then we forward test it").

    python make_version.py test KEY CHANGE          the setup with one change (stop, target, entry, context, detector, align),
                                                    judged as the program judges: JSON {asItStands, changes, offer, say}
    python make_version.py apply KEY "CHANGE WORDS" the change whose words are given, if it passes and beats the setup: a new
                                                    version KEY + "v" + n with its own Backtest trades (found_l.js or
                                                    found_c.js on its rows), kept in 04_setups/versions.json; setups.json runs
                                                    it instead of KEY (the old version's forward trades are archived by the
                                                    server, its reviews stay); the Backtest list (found.json) swaps their trades

Nothing else changes: the nightly refresh judges the versions with the rest (tools/refresh-backtest.py).
"""

import pathlib
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SET = os.environ.get("NEXUS_SETUPS_DIR") or os.path.join(
    HERE, "..", "04_setups"
)  # a copy for the check
# D174: the base named by AUTOPSY_DATA when set (the third search's superset), else autopsy-v3
DATA = os.environ.get("AUTOPSY_DATA") or os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-cockpit",
    "research",
    "autopsy-v3",
)
os.environ.setdefault("AUTOPSY_DATA", DATA)
sys.path.insert(0, HERE)
import improve  # noqa: E402
from system_gate import trade_key  # noqa: E402

VERSIONS = os.path.join(SET, "versions.json")


def rows_of(b, rule, ids):
    """The rows the setup builders read (grow.py's serial): base C the candle, base L the window and the confirmation."""
    B = improve.base_of(b)
    X, ci = B["X"], B["ci"]
    out = []
    for i in sorted(ids):
        r = [int(B["coin"][i]), float(X[i, ci["tmin"]]), int(X[i, ci["side"]])]
        if b == "L":
            r += [
                float(X[i, ci["confAt"]]),
                int(X[i, ci["pair"]]),
                int(X[i, ci["first"]]),
                int(X[i, ci["kind"]]),
                int(X[i, ci["conf"]]),
                float(X[i, ci["confAt"]] - X[i, ci["confMin"]]),
            ]
        out.append(r)
    return out


def load_versions():
    try:
        return json.loads(pathlib.Path(VERSIONS).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"setups": [], "trades": []}


def forward_of(key):
    """The setup's forward trades that closed (the detector's rows by their setup key, D164), from the running server."""
    import urllib.request

    url = os.environ.get("NEXUS_URL", "http://127.0.0.1:8000")
    out = []
    for f in json.load(
        urllib.request.urlopen(url + "/api/lab/findings?live=1", timeout=120)
    )["findings"]:
        parts, r = str(f.get("id") or "").split("|"), f.get("result") or {}
        if (
            len(parts) > 4
            and parts[2] == "autopsy"
            and parts[3].lower() == key.lower()
            and r.get("exit")
            and isinstance(r.get("R"), (int, float))
        ):
            out.append(
                {
                    "id": f["id"],
                    "coin": f["coin"],
                    "side": f["side"],
                    "orderAt": f["orderAt"],
                    "R": r["R"],
                    "exit": r["exit"],
                }
            )
    return out


def forward_rule(as_is, changed, forward, end=None):
    """D168, the trader: "the trades that were winners in the forward testing should remain winners ... the losers, we either
    get rid of them or the system would have made them winners". Judged on the forward trades the setup's own backtest holds
    as it stands (the research takes one trade per setup and coin at a time, and its data ends on a day): each winner must still
    be found and still win, each loser must be gone or won. The others are counted, never judged."""
    key = lambda t: (t["coin"], t["orderAt"], t["side"])  # noqa: E731
    ref, new = (
        {key(t) for t in as_is},
        {key(t): (t.get("result") or {}).get("R") for t in changed},
    )
    res = {
        "newer": 0,
        "judged": 0,
        "outside": 0,
        "winnersKept": 0,
        "winnersLost": [],
        "losersGone": 0,
        "losersWon": 0,
        "losersStill": [],
    }
    for f in forward:
        if (
            end is not None and f["orderAt"] > end
        ):  # newer than the research data: run the backtest first
            res["newer"] += 1
            continue
        if (
            key(f) not in ref
        ):  # the research's own rule skipped it (one trade per setup and coin at a time)
            res["outside"] += 1
            continue
        res["judged"] += 1
        r = new.get(key(f))
        if f["R"] > 0:
            if r is not None and r > 0:
                res["winnersKept"] += 1
            else:
                res["winnersLost"].append(f["id"])
        elif r is None:
            res["losersGone"] += 1
        elif r > 0:
            res["losersWon"] += 1
        else:
            res["losersStill"].append(f["id"])
    res["ok"] = not res["winnersLost"] and not res["losersStill"] and not res["newer"]
    return res


def forward_check(key, rules):
    """The setup as it stands and with each rule, built together on the research data (build_found), each rule against the
    forward test."""
    import build_found

    setups = json.loads(
        pathlib.Path(os.path.join(SET, "setups.json")).read_text(encoding="utf-8")
    )["setups"]
    s = next(x for x in setups if x["key"] == key)
    batch = [s] + [dict(s, key=f"{key}~{i}", rule=r) for i, r in enumerate(rules)]
    trades, _ = build_found.build(batch)
    by = {}
    for t in trades:
        by.setdefault(t["id"].split("|")[-1], []).append(t)
    fw = forward_of(key)
    as_is = by.get(key.lower(), [])
    meta = sorted(
        p
        for p in os.listdir(DATA)
        if p.startswith(f"base{s['base']}-") and p.endswith(".json")
    )
    end = (
        min(
            json.loads(
                pathlib.Path(os.path.join(DATA, m)).read_text(encoding="utf-8")
            ).get("to")
            or 0
            for m in meta
        )
        if meta
        else None
    )
    return (
        fw,
        [
            forward_rule(as_is, by.get(f"{key}~{i}".lower(), []), fw, end)
            for i in range(len(rules))
        ],
        forward_rule(as_is, as_is, fw, end),
    )


def test(key, change):
    got = improve.review(key, {change})
    changes = got.get("changes") or []
    if changes:
        fw, rules, same = forward_check(key, [c["rule"] for c in changes])
        got["forward"] = {"trades": len(fw), "asItStands": same}
        for c, fr in zip(changes, rules):
            c["forward"] = fr
            c["usable"] = bool(c.get("better") and fr["ok"])
    return got


def apply(key, words):
    got = improve.review(
        key, {"stop", "target", "entry", "context", "detector", "align"}
    )
    ch = next((c for c in got.get("changes") or [] if c["change"] == words), None)
    if not ch:
        raise SystemExit(json.dumps({"error": "no such change for this setup"}))
    if (
        not ch.get("better") and os.environ.get("NEXUS_VERSION_FORCE") != "1"
    ):  # forced only on a copy, for the check
        raise SystemExit(
            json.dumps(
                {
                    "error": "this change does not pass the criteria and beat the setup as it stands"
                }
            )
        )
    # D168: the forward rule before anything is written: every forward winner stays, every loser is gone or won
    _fw, (fr,), _same = forward_check(key, [ch["rule"]])
    if not fr["ok"] and os.environ.get("NEXUS_VERSION_FORCE") != "1":
        raise SystemExit(
            json.dumps(
                {
                    "error": f"not used: {fr['newer']} forward trades are newer than the research data, run the backtest first"
                    if fr["newer"]
                    else f"not used: under this change {len(fr['winnersLost'])} forward winners would be lost and {len(fr['losersStill'])} forward losers would still lose"
                }
            )
        )
    setups = json.loads(
        pathlib.Path(os.path.join(SET, "setups.json")).read_text(encoding="utf-8")
    )
    old = next(s for s in setups["setups"] if s["key"] == key)
    b, rule = old["base"], dict(ch["rule"])
    judged = improve.judge(b, rule)
    vs = load_versions()
    root = key.split("v")[0]
    n = 1 + sum(1 for s in vs["setups"] if s["key"].split("v")[0] == root)
    new_key = f"{root}v{n}"
    words_list = list(rule.get("words") or [])
    tmp = tempfile.mkdtemp(prefix="nexus-version-")
    rules_file = os.path.join(tmp, f"rules_{b}.json")
    first_meta = sorted(
        p for p in os.listdir(DATA) if p.startswith(f"base{b}-") and p.endswith(".json")
    )[0]
    meta = json.loads(
        pathlib.Path(os.path.join(DATA, first_meta)).read_text(encoding="utf-8")
    )
    entry = dict(
        rule,
        words=words_list,
        n=judged["n"],
        win=judged["win"],
        avgR=judged["avgR"],
        years=judged["years"],
        groups=judged["groups"],
        rows=rows_of(b, rule, judged["ids"]),
        segment=old.get("segment"),
        segmentCode=old.get("segmentCode"),
    )
    if b == "C":
        entry.setdefault("window", rule.get("window"))
    pathlib.Path(rules_file).write_text(
        json.dumps({"base": b, "coins": meta["coins"], "list": [entry]}),
        encoding="utf-8",
    )
    out_file = os.path.join(tmp, "setups.json")
    script = os.path.join(
        HERE, "..", "04_setups", "found_l.js" if b == "L" else "found_c.js"
    )  # the builders, always from the repo
    r = subprocess.run(
        ["node", "--no-warnings", "--max-old-space-size=6000", script, rules_file],
        env={**os.environ, "AUTOPSY_OUT": DATA, "FOUND_OUT": out_file},
        capture_output=True,
        text=True,
        timeout=3600,
    )
    if r.returncode != 0:
        raise SystemExit(
            json.dumps(
                {
                    "error": "the setup builder failed",
                    "log": (r.stderr or r.stdout)[-400:],
                }
            )
        )
    built = json.loads(pathlib.Path(out_file).read_text(encoding="utf-8"))["setups"][0]
    tag = new_key.lower()
    trades = []
    for t in built.get("trades") or []:
        parts = t["id"].split("|")
        trades.append(dict(t, id="|".join(parts[:-1] + [tag])))
    new = dict(
        old,
        key=new_key,
        rule=dict(rule, words=words_list),
        name=built.get("name") or old["name"],
        n=judged["n"],
        win=judged["win"],
        avgR=judged["avgR"],
        years=judged["years"],
        groups=judged["groups"],
        first=None,
        versionOf=key,
        change=words,
    )
    new.pop("trades", None)
    vs["setups"].append(new)
    vs["trades"] = [
        t for t in vs.get("trades") or [] if trade_key(t["id"]) != tag
    ] + trades
    pathlib.Path(VERSIONS).write_text(json.dumps(vs), encoding="utf-8")
    shutil.copyfile(
        os.path.join(SET, "setups.json"), os.path.join(SET, "setups-before.json")
    )
    setups["setups"] = [new if s["key"] == key else s for s in setups["setups"]]
    pathlib.Path(os.path.join(SET, "setups.json")).write_text(
        json.dumps(setups, indent=1), encoding="utf-8"
    )
    found = json.loads(
        pathlib.Path(os.path.join(SET, "found.json")).read_text(encoding="utf-8")
    )
    found = [t for t in found if trade_key(t["id"]) != key.lower()] + trades
    pathlib.Path(os.path.join(SET, "found.json")).write_text(
        json.dumps(found), encoding="utf-8"
    )
    shutil.rmtree(tmp, ignore_errors=True)
    return {
        "key": new_key,
        "from": key,
        "change": words,
        "n": judged["n"],
        "win": judged["win"],
        "years": judged["years"],
        "trades": len(trades),
    }


def apply_proposal(key, proposal):
    """D169: a proposal of Improve from the losses (losses.py) used. A condition or other exits make the setup's next version
    (it runs instead of the setup, the old version's forward trades are archived, its reviews stay); the other way is a new
    setup beside it (nothing of the setup changes). The judge and the forward rule are read again first, on the data as it
    stands: nothing is written when either fails."""
    import build_found

    rule, kind = dict(proposal["rule"]), proposal["kind"]
    setups = json.loads(
        pathlib.Path(os.path.join(SET, "setups.json")).read_text(encoding="utf-8")
    )
    old = next((s for s in setups["setups"] if s["key"] == key), None)
    if old is None:
        raise SystemExit(json.dumps({"error": "this setup no longer runs"}))
    b = old["base"]
    judged = improve.judge(b, rule)
    if not judged["ok"]:
        raise SystemExit(
            json.dumps(
                {
                    "error": "not used: on the four years as they stand it no longer meets the criteria"
                }
            )
        )
    if kind != "other way":
        now = improve.judge(b, dict(old["rule"]))
        if not (judged["win"] > now["win"] and judged["n"] >= improve.KEEP * now["n"]):
            raise SystemExit(
                json.dumps(
                    {
                        "error": "not used: it no longer does better than the setup as it stands"
                    }
                )
            )
        _fw, (fr,), _same = forward_check(key, [rule])
        if not fr["ok"]:
            raise SystemExit(
                json.dumps(
                    {
                        "error": f"not used: {fr['newer']} forward trades are newer than the research data, run the backtest first"
                        if fr["newer"]
                        else f"not used: {len(fr['winnersLost'])} forward winners would be lost and {len(fr['losersStill'])} forward losses would still lose"
                    }
                )
            )
    vs = load_versions()
    root = key.split("v")[0].split("w")[0]
    if kind == "other way":
        n = 1 + sum(1 for x in vs["setups"] if x["key"].startswith(root + "w"))
        new_key = f"{root}w{n}"
    else:
        n = 1 + sum(
            1
            for x in vs["setups"]
            if x["key"].split("v")[0] == root and "v" in x["key"]
        )
        new_key = f"{root}v{n}"
    new = dict(
        old,
        key=new_key,
        rule=rule,
        n=judged["n"],
        win=judged["win"],
        avgR=judged["avgR"],
        years=judged["years"],
        groups=judged["groups"],
        first=None,
        change=proposal["change"],
    )
    new.pop("trades", None)
    new.pop("family", None)
    trades, _records = build_found.build([new])
    if not trades:
        raise SystemExit(
            json.dumps({"error": "the setup builder made no trade for it"})
        )
    new["name"] = trades[0].get("setup") or old["name"]
    new["family"] = new["name"].split(", ")[0]
    if kind == "other way":
        new["newFrom"] = key
    else:
        new["versionOf"] = key
    vs["setups"].append(new)
    tag = new_key.lower()
    vs["trades"] = [
        t for t in vs.get("trades") or [] if trade_key(t["id"]) != tag
    ] + trades
    pathlib.Path(VERSIONS).write_text(json.dumps(vs), encoding="utf-8")
    shutil.copyfile(
        os.path.join(SET, "setups.json"), os.path.join(SET, "setups-before.json")
    )
    if kind == "other way":
        setups["setups"].append(new)
    else:
        setups["setups"] = [new if x["key"] == key else x for x in setups["setups"]]
    pathlib.Path(os.path.join(SET, "setups.json")).write_text(
        json.dumps(setups, indent=1), encoding="utf-8"
    )
    found = json.loads(
        pathlib.Path(os.path.join(SET, "found.json")).read_text(encoding="utf-8")
    )
    if kind != "other way":
        found = [t for t in found if trade_key(t["id"]) != key.lower()]
    pathlib.Path(os.path.join(SET, "found.json")).write_text(
        json.dumps(found + trades), encoding="utf-8"
    )
    return {
        "key": new_key,
        "from": key,
        "kind": kind,
        "change": proposal["change"],
        "n": judged["n"],
        "win": judged["win"],
        "years": judged["years"],
        "trades": len(trades),
    }


def main():
    what, key = sys.argv[1], sys.argv[2]
    if what == "test":
        got = test(key, sys.argv[3])
        for c in got.get("changes") or []:
            c["rule"] = None
        print(json.dumps(got, default=float))
    elif what == "apply":
        print(json.dumps(apply(key, sys.argv[3]), default=float))
    elif (
        what == "apply-proposal"
    ):  # D169: python make_version.py apply-proposal KEY LOSSES_FILE INDEX
        got = json.loads(pathlib.Path(sys.argv[3]).read_text(encoding="utf-8"))
        s = next((x for x in got["setups"] if x["key"] == key), None)
        if s is None or not (0 <= int(sys.argv[4]) < len(s["proposals"])):
            raise SystemExit(
                json.dumps({"error": "no such proposal: improve from the losses again"})
            )
        prop = s["proposals"][int(sys.argv[4])]
        if not prop.get("usable"):
            raise SystemExit(json.dumps({"error": "this proposal cannot be used"}))
        print(json.dumps(apply_proposal(key, prop), default=float))


if __name__ == "__main__":
    main()

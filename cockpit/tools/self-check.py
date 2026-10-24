"""D166, the trader (2026-10-20): "we want to work 100% sure that it's performant and evolving and self-improving and reliable no
matter what the setups change". Every night after the backtest refresh (server/backtest_refresh.py), the system checks itself
on its own data, with the setups that now run:

  replay    the detector replayed every 5 minutes over the last 24 hours (tools/stress-forming.js): no row may leave a run
            and come back, no trade's entry, stop or target may change once shown, no forming row may leave before its
            window's end without its reason, no forming row may carry a position
  entries   every forward trade against the stored candles (tools/check_entries.py): the entry at its candle's close, the
            exit where the 1m candles put it (the London setup's limit orders, archived, are left out)

The verdict goes to %LOCALAPPDATA%/nexus-cockpit/research/refresh/self-check-last.json; the top bar's chip turns red when it
fails, with what failed (web/shell.js, /api/live/status).

    python cockpit/tools/self-check.py [--url http://127.0.0.1:8000] [--deep] [--hours 24]

D173, the trader: "I don't want you to run this thing that you take hours": by default the check reads yesterday and today as
Live recorded them beside the same days replayed once (tools/day-check.js: missed, extra, moved, late), about a minute; the
replay every 5 minutes over 24 hours (about an hour) runs with --deep only.
"""

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.request
import pathlib

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.dirname(HERE)
OUT = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-cockpit",
    "research",
    "refresh",
)


def first_json(text):
    for line in (text or "").splitlines():
        line = line.strip()
        if line.startswith("{"):
            try:
                return json.loads(line)
            except ValueError:
                continue
    return None


def trade_key(fid):
    """The setup key of a Backtest trade (05_improve/system_gate.trade_key: base C's a1..a5 are C1..C5)."""
    tag = fid.split("|")[-1].lower()
    return "c" + tag[1:] if tag.startswith("a") and tag[1:].isdigit() else tag


def backtest_vs_forward(found, forward):
    """D168: the backtest and the forward test are one engine, so the Backtest list holds every forward trade of the days it
    covers, at the same moment and side, ended the same way. A forward trade missing from it is allowed only when the same
    setup's earlier trade on that coin was still running then (the research takes one trade per setup and coin at a time; the
    detector labels it, D147). forward: [{id, key, coin, side, orderAt, exit}]."""
    end = max((t["orderAt"] for t in found), default=0)
    idx, runs = {}, {}
    for t in found:
        k, r = trade_key(t["id"]), t.get("result") or {}
        idx[(k, t["coin"], t["orderAt"], t["side"])] = r
        runs.setdefault((k, t["coin"]), []).append(
            (t["orderAt"], r.get("at") or t["orderAt"])
        )
    out = {"end": end, "same": 0, "after": 0, "busy": 0, "differ": [], "missing": []}
    for f in forward:
        if f["orderAt"] > end:
            out["after"] += 1
            continue
        r = idx.get((f["key"], f["coin"], f["orderAt"], f["side"]))
        if r is None:
            if any(
                a < f["orderAt"] < b for a, b in runs.get((f["key"], f["coin"]), [])
            ):
                out["busy"] += 1
            else:
                out["missing"].append(f["id"])
        elif r.get("exit") != f["exit"]:
            out["differ"].append(
                f"{f['id']}: forward {f['exit']}, backtest {r.get('exit')}"
            )
        else:
            out["same"] += 1
    return out


def deep_replay(a, verdict, problems):
    """The detector replayed every 5 minutes over the last hours (tools/stress-forming.js): no row leaves and comes back, no
    trade moves once shown, no forming row ends without its reason."""
    rep_file = os.path.join(OUT, "self-check-replay.json")
    r = subprocess.run(
        [
            "node",
            "--no-warnings",
            "--max-old-space-size=1500",
            os.path.join(HERE, "stress-forming.js"),
            "--hours",
            str(a.hours),
            "--out",
            rep_file,
        ],
        capture_output=True,
        text=True,
        timeout=4 * 3600,
    )
    try:
        rep = json.loads(pathlib.Path(rep_file).read_text(encoding="utf-8"))
        out = rep["out"]
        silent = sum(1 for e in rep["ended"] if e["why"] == "no trade followed")
        positioned = sum(
            1
            for x in rep["life"]
            if (x.get("plan") or {}).get("entry") and "forming" in str(x.get("setup"))
        )
        verdict["replay"] = {
            "span": out["span"],
            "rows": out["rows"],
            "gone": out["gone"],
            "moved": out["moved"],
            "squashed": out.get("squashed", 0),
            "silent": silent,
            "positioned": positioned,
        }
        for k, say in (
            ("gone", "rows left a check and came back"),
            ("moved", "trades changed after they were shown"),
            ("silent", "forming setups ended without their reason"),
            ("positioned", "forming setups carried a position"),
        ):
            if verdict["replay"][k]:
                problems.append(f"{verdict['replay'][k]} {say}")
    except (OSError, ValueError, KeyError) as e:
        problems.append(f"the replay did not run: {(r.stderr or str(e))[-200:]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    ap.add_argument("--hours", type=int, default=24)
    ap.add_argument("--deep", action="store_true")
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    t0, problems = time.time(), []
    verdict = {
        "startedAt": int(t0 * 1000),
        "hours": a.hours if a.deep else None,
        "deep": a.deep,
    }

    # D173: the days as Live recorded them beside the days replayed (yesterday and today)
    DAY = 86400000
    today = int(time.time() * 1000) // DAY * DAY
    verdict["days"] = []
    for day in (today - DAY, today):
        name = time.strftime("%Y-%m-%d", time.gmtime(day / 1000))
        out_file = os.path.join(OUT, f"day-check-{name}.json")
        r = subprocess.run(
            [
                "node",
                "--no-warnings",
                "--max-old-space-size=1500",
                os.path.join(HERE, "day-check.js"),
                "--day",
                name,
                "--out",
                out_file,
            ],
            capture_output=True,
            text=True,
            timeout=1800,
        )
        try:
            d = json.loads(pathlib.Path(out_file).read_text(encoding="utf-8"))
            row = {
                k: (len(d[k]) if isinstance(d[k], list) else d[k])
                for k in ("day", "same", "missed", "extra", "moved", "late", "errors")
            }
            verdict["days"].append(row)
            for k, say in (
                ("missed", "trades the replay takes that Live never showed"),
                ("extra", "trades Live showed that the replay does not take"),
                (
                    "moved",
                    "trades shown at another entry, stop or target than the replay's",
                ),
                ("late", "trades shown later than two runs after their entry"),
                ("errors", "coins the replay could not read"),
            ):
                if row[k]:
                    problems.append(f"{name}: {row[k]} {say}")
        except (OSError, ValueError, KeyError) as e:
            problems.append(
                f"the day check of {name} did not run: {(r.stderr or str(e))[-200:]}"
            )

    # the replay every 5 minutes, with --deep only (memory capped: the computer runs the trader's server beside it)
    if a.deep:
        deep_replay(a, verdict, problems)

    # the entries and exits
    # the entries and exits
    r = subprocess.run(
        [
            sys.executable,
            os.path.join(HERE, "check_entries.py"),
            "--source",
            "live",
            "--skip-archived",
            "--url",
            a.url,
        ],
        capture_output=True,
        text=True,
        timeout=3600,
    )
    ent = first_json(r.stdout)
    if ent is None:
        problems.append(f"the entry check did not run: {(r.stderr or r.stdout)[-200:]}")
    else:
        # the trades of the setups that run now (the archived ones, the London setup's limit orders among them, are left out)
        verdict["entries"] = {
            "trades": ent["trades"],
            "entryWrong": ent["entry_wrong"],
            "exitWrong": ent["exit_wrong"],
        }
        if ent["entry_wrong"]:
            problems.append(
                f"{ent['entry_wrong']} forward entries are not their candle's close"
            )
        if ent["exit_wrong"]:
            problems.append(
                f"{ent['exit_wrong']} forward exits disagree with the 1m candles"
            )

    # the Backtest list against the forward test (D168): the same engine, the same trades on the days both cover
    try:
        found = json.load(
            open(
                os.path.join(COCKPIT, "research", "autopsy", "04_setups", "found.json"),
                encoding="utf-8",
            )
        )
        fw = []
        for f in json.load(
            urllib.request.urlopen(a.url + "/api/lab/findings?live=1", timeout=120)
        )["findings"]:
            parts, r = str(f.get("id") or "").split("|"), f.get("result") or {}
            if len(parts) > 4 and parts[2] == "autopsy" and r.get("exit"):
                fw.append(
                    {
                        "id": f["id"],
                        "key": parts[3].lower(),
                        "coin": f["coin"],
                        "side": f["side"],
                        "orderAt": f["orderAt"],
                        "exit": r["exit"],
                    }
                )
        bt = backtest_vs_forward(found, fw)
        verdict["backtest"] = {
            k: (len(v) if isinstance(v, list) else v) for k, v in bt.items()
        } | {"examples": (bt["differ"] + bt["missing"])[:5]}
        if bt["differ"]:
            problems.append(
                f"{len(bt['differ'])} forward trades ended otherwise in the backtest"
            )
        if bt["missing"]:
            problems.append(
                f"{len(bt['missing'])} forward trades are not in the Backtest list of their days"
            )
    except (OSError, ValueError, KeyError) as e:
        problems.append(f"the backtest comparison did not run: {str(e)[-200:]}")

    verdict.update(
        ok=not problems,
        problems=problems,
        endedAt=int(time.time() * 1000),
        seconds=round(time.time() - t0),
    )
    pathlib.Path(os.path.join(OUT, "self-check-last.json")).write_text(
        json.dumps(verdict, indent=1), encoding="utf-8"
    )
    print(json.dumps(verdict))


if __name__ == "__main__":
    main()

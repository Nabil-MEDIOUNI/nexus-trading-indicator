"""The research memory (FULL_RUN_PROMPT.md section 10, tasks 2.6 and 2.9 of docs/tasks.json): one record per experiment in
docs/experiments.jsonl, appended and never edited, and the tools to reopen one.

  python cockpit/tools/experiment.py show <id>                 print the record
  python cockpit/tools/experiment.py replay <id>               play every trade of its trades file again through the one
                                                               player (server/lab_result.py, strict mode) on the history,
                                                               the exchange's silences as holes, and list every difference
  python cockpit/tools/experiment.py cockpit <id> [--port N]   start a probe server (its own port, NEXUS_WARM=0, an empty
                                                               journal of its own) and load the trades into its Backtest page
  python cockpit/tools/experiment.py stop <id>                 stop that probe server by its pid

record(rec) appends one: it needs the keys of REQUIRED, adds the rule's fingerprint (sha256 of the rule as sorted JSON) and
refuses an id already there. The trades file (rec["trades"], a path, %LOCALAPPDATA% allowed) is a JSON list, one trade each:
  coin, tf, side (1 or -1), kz (the window), setup (its words), orderAt (ms), entry, stop, target, facts ([{t, text}]), and
  play: {tick, market, targetR, expiresAt, cancelOnTarget}, the order as the player takes it, and result: {exit, R}, the
  outcome the experiment counted.
"""

import argparse
import hashlib
import json
import os
import sqlite3
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(HERE, "..", "server"))
import data_home  # noqa: E402
import lab_result  # noqa: E402
import silences  # noqa: E402

LEDGER = os.path.join(ROOT, "docs", "experiments.jsonl")
MIN = 60000
REQUIRED = (
    "id",
    "question",
    "rule",
    "build",
    "sets",
    "commit",
    "seed",
    "tries",
    "result",
    "random",
    "shuffled",
    "verdict",
    "trades",
)


def fingerprint(rule):
    return hashlib.sha256(
        json.dumps(rule, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()


def records(ledger=LEDGER):
    if not os.path.exists(ledger):
        return []
    with open(ledger, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def find(rid, ledger=LEDGER):
    for r in records(ledger):
        if r["id"] == rid:
            return r
    raise KeyError(f"no experiment {rid}")


def record(rec, ledger=LEDGER):
    missing = [k for k in REQUIRED if k not in rec]
    if missing:
        raise ValueError("an experiment record needs " + ", ".join(missing))
    if any(r["id"] == rec["id"] for r in records(ledger)):
        raise ValueError(
            f"experiment {rec['id']} is already recorded, a new try needs a new id"
        )
    rec = dict(
        rec, fingerprint=fingerprint(rec["rule"]), recordedAt=int(time.time() * 1000)
    )
    with open(ledger, "a", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(rec, sort_keys=True) + "\n")
    return rec


def trades_of(rec):
    path = os.path.expandvars(
        rec["trades"].replace("%LOCALAPPDATA%", os.environ.get("LOCALAPPDATA", ""))
    )
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def replay(trades, db_path=None):
    """Every trade played again through the one player in strict mode, on the 1m history (read only) with the exchange's
    silences as holes. Returns the differences: [{i, coin, orderAt, counted, player}]."""
    db = sqlite3.connect(
        "file:" + (db_path or data_home.history_db()).replace(os.sep, "/") + "?mode=ro",
        uri=True,
    )
    out = []
    for i, t in enumerate(trades):
        pl = t.get("play") or {}
        a, z = t["orderAt"], t["orderAt"] + 31 * 24 * 60 * MIN
        rows = db.execute(
            "SELECT t, o, h, l, c, v FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t",
            (t["coin"], a, z),
        ).fetchall()
        # the silences of BTC alone (15 minutes) and of BTC and ETH both (3 minutes), rules.md 2026-10-31 22:00 point 3
        last = rows[-1][0] + MIN if rows else a
        holes = silences.load(db, a, last)
        got = lab_result.play(
            rows,
            t["side"],
            a,
            t["entry"],
            t["stop"],
            t.get("target"),
            market=bool(pl.get("market")),
            holes=holes,
            strict=True,
            tick=pl.get("tick"),
            target_r=pl.get("targetR"),
            cancel_on_target=bool(pl.get("cancelOnTarget")),
            expires_at=pl.get("expiresAt"),
        )
        want = t.get("result") or {}
        same = got["exit"] == want.get("exit") and (
            got["R"] is None
            or want.get("R") is None
            or abs(got["R"] - want["R"]) < 1e-3
        )
        if not same:
            out.append(
                {
                    "i": i,
                    "coin": t["coin"],
                    "orderAt": a,
                    "counted": want,
                    "player": got,
                }
            )
    db.close()
    return out


def finding_rows(rid, trades):
    """The trades as the Backtest page's rows (lab_store.import_findings, source autopsy)."""
    rows = []
    for i, t in enumerate(trades):
        res = t.get("result") or {}
        rows.append(
            {
                "id": f"exp|{rid}|{i}",
                "coin": t["coin"],
                "tf": t.get("tf", "5m"),
                "side": t["side"],
                "kz": t["kz"],
                "setup": t.get("setup") or rid,
                "orderAt": t["orderAt"],
                "entry": t["entry"],
                "stop": t["stop"],
                "target": t["target"],
                "facts": t.get("facts") or [],
                "outcome": {
                    "filled": res.get("exit") in ("target", "stop"),
                    "exit": res.get("exit"),
                    "R": res.get("R"),
                },
            }
        )
    return rows


def probe_dir(rid):
    return data_home.data_home("probe", rid.replace("|", "-"))


def cockpit(rid, port):
    if port == 1111:
        raise ValueError("1111 is the trader's server, a probe runs on its own port")
    rows = finding_rows(rid, trades_of(find(rid)))
    d = probe_dir(rid)
    os.makedirs(os.path.join(d, "journal"), exist_ok=True)
    env = dict(os.environ, NEXUS_WARM="0", NEXUS_JOURNAL_DIR=os.path.join(d, "journal"))
    log = open(os.path.join(d, "server.log"), "w", encoding="utf-8")
    flags = (
        0x00000008 | 0x00000200 if os.name == "nt" else 0
    )  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
    p = subprocess.Popen(
        [
            sys.executable,
            os.path.join(ROOT, "cockpit", "server", "server.py"),
            str(port),
        ],
        cwd=ROOT,
        env=env,
        stdout=log,
        stderr=subprocess.STDOUT,
        creationflags=flags,
    )
    with open(os.path.join(d, "server.pid"), "w") as f:
        f.write(str(p.pid))
    url = f"http://localhost:{port}"
    for _ in range(120):
        try:
            urllib.request.urlopen(url + "/api/backtest/setups", timeout=2).read()
            break
        except Exception:
            time.sleep(0.5)
    for k in range(0, len(rows), 50000):
        req = urllib.request.Request(
            url + "/api/lab/findings/import",
            data=json.dumps(
                {"findings": rows[k : k + 50000], "source": "autopsy"}
            ).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        urllib.request.urlopen(req, timeout=120).read()
    return {"url": url + "/backtest/found", "pid": p.pid, "trades": len(rows)}


def stop(rid):
    pid_file = os.path.join(probe_dir(rid), "server.pid")
    with open(pid_file) as f:
        pid = int(f.read().strip())
    if os.name == "nt":
        subprocess.run(["taskkill", "/pid", str(pid), "/T", "/F"], capture_output=True)
    else:
        os.kill(pid, 15)
    os.remove(pid_file)
    return pid


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("what", choices=["show", "replay", "cockpit", "stop"])
    ap.add_argument("id")
    ap.add_argument("--port", type=int, default=1112)
    a = ap.parse_args()
    if a.what == "show":
        print(json.dumps(find(a.id), indent=1, sort_keys=True))
    elif a.what == "replay":
        diffs = replay(trades_of(find(a.id)))
        print(json.dumps({"differences": len(diffs), "first": diffs[:20]}, indent=1))
        sys.exit(1 if diffs else 0)
    elif a.what == "cockpit":
        print(json.dumps(cockpit(a.id, a.port), indent=1))
    else:
        print("stopped", stop(a.id))


if __name__ == "__main__":
    main()

"""D175, the fourth search, as `research/autopsy/00_rules.md` "The fourth search" sets it out (the same run as the third search,
tools/third-search.py, on the pairs it adds; the trader asked for the whole task to run to its end on 2026-10-21 night):

  labels     the 15 coins labelled again with every pair, the new ones included (each window against the same session yesterday, the gaps against yesterday),
             into session-edge2/v5, four coins at a time
  base       base L from those labels into autopsy-v5 (a superset of autopsy-v4: the rows of the pairs in use are the same),
             base C copied from autopsy-v3 (it reads no pair)
  search     the beam search on base L, the new pairs only (03_judge/grow.py --from-seg 38)
  control    the same search on the outcomes shuffled inside each window, side and year: its count is said beside
  baseline   every verified rule's trades and its random baseline (04_setups/found_l.js); A4 keeps a rule 10 points above it
  pool       the kept rules as setups (keys O1, O2 ...)
  candidate  Run the backtest from its judge step on autopsy-v5 with the three pools (second, third, this one)
             added (tools/refresh-backtest.py --skip-rebuild --extra-pool), judged, built and gated with the setups that run

Each step writes its line to %LOCALAPPDATA%/nexus-cockpit/research/fourth/status.json; a step already done is not run again.
    python cockpit/tools/fourth-search.py [--post http://127.0.0.1:8000] [--end YYYY-MM-DD]
"""

import argparse
import glob
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
import pathlib

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.dirname(HERE)
AUT = os.path.join(COCKPIT, "research", "autopsy")
LOCAL = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")), "nexus-cockpit", "research"
)
OUT = os.path.join(LOCAL, "fourth")
THIRD = os.path.join(LOCAL, "third")
SECOND = os.path.join(LOCAL, "second")
V4 = os.path.join(LOCAL, "session-edge2", "v5")
DATA = os.path.join(LOCAL, "autopsy-v5")
DATA3 = os.path.join(LOCAL, "autopsy-v3")
FROM_SEG = (
    38  # the first pair index of the fourth search (engine/session-edge2.js NEXT2)
)
A4_GAP = 0.10


def load_refresh():
    spec = importlib.util.spec_from_file_location(
        "refresh_backtest", os.path.join(HERE, "refresh-backtest.py")
    )
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def run(cmd, env=None, timeout=8 * 3600):
    r = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=timeout,
        env={**os.environ, **(env or {})},
    )
    if r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout or "")[-600:])
    return r.stdout


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--post", default="http://127.0.0.1:8000")
    ap.add_argument("--end", default=None)
    a = ap.parse_args()
    if not a.end:  # the second search's end, so both read the same four years
        a.end = json.loads(
            pathlib.Path(os.path.join(SECOND, "status.json")).read_text(
                encoding="utf-8"
            )
        )["end"]
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "status.json")
    try:
        st = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        st = {"startedAt": int(time.time() * 1000), "end": a.end, "steps": []}
    done = {s["step"] for s in st["steps"] if s.get("ok")}

    def save():
        tmp = path + ".tmp"
        pathlib.Path(tmp).write_text(json.dumps(st, indent=1), encoding="utf-8")
        os.replace(tmp, path)

    def step(name, fn):
        if name in done:
            return
        st["step"] = name
        save()
        t0 = time.time()
        try:
            info = fn() or {}
            st["steps"].append(
                {"step": name, "ok": True, "seconds": round(time.time() - t0), **info}
            )
        except (
            Exception
        ) as e:  # said, and the run stops: the next run starts again at this step
            st["steps"].append(
                {
                    "step": name,
                    "ok": False,
                    "seconds": round(time.time() - t0),
                    "error": str(e)[-600:],
                }
            )
            st["step"] = None
            st["failed"] = name
            save()
            raise SystemExit(f"{name} failed: {e}")
        st["step"] = None
        save()

    data_env = {"AUTOPSY_DATA": DATA, "AUTOPSY_OUT": DATA, "AUTOPSY_END": a.end}
    grow = os.path.join(AUT, "03_judge", "grow.py")
    rules = os.path.join(OUT, "rules_L.json")
    shuffled = os.path.join(OUT, "rules_L_shuffled.json")
    R = load_refresh()

    def labels():
        os.makedirs(V4, exist_ok=True)
        label = os.path.join(COCKPIT, "research", "session-edge2", "label.js")
        env = {"LABEL_TO": a.end, "AUTOPSY_END": a.end}
        with ThreadPoolExecutor(4) as ex:
            list(
                ex.map(
                    lambda c: run(["node", "--no-warnings", label, c, V4], env=env),
                    R.COINS,
                )
            )
        return {"coins": len(R.COINS)}

    def base():
        os.makedirs(DATA, exist_ok=True)
        run(
            [
                "node",
                "--no-warnings",
                "--max-old-space-size=8000",
                os.path.join(AUT, "02_base", "base_l.js"),
            ],
            env={**data_env, "ROWS2_DIR": V4},
        )
        for f in glob.glob(os.path.join(DATA3, "baseC-*")):
            shutil.copyfile(f, os.path.join(DATA, os.path.basename(f)))
        return {"files": len(os.listdir(DATA))}

    def search(out, shuffle):
        def go():
            run(
                [
                    sys.executable,
                    "-u",
                    grow,
                    "L",
                    "--out",
                    out,
                    "--from-seg",
                    str(FROM_SEG),
                ]
                + (["--shuffle"] if shuffle else []),
                env=data_env,
            )
            d = json.loads(pathlib.Path(out).read_text(encoding="utf-8"))
            return {
                "rulesBeforeFold": d.get("rulesBeforeFold"),
                "rulesAfterFold": d.get("rulesAfterFold"),
                "verified": d.get("rules"),
                "curve": d.get("curve"),
            }

        return go

    built = os.path.join(OUT, "setups-L4.json")

    def baseline():
        run(
            [
                "node",
                "--no-warnings",
                "--max-old-space-size=8000",
                os.path.join(AUT, "04_setups", "found_l.js"),
                rules,
            ],
            env={**data_env, "FOUND_OUT": built},
        )
        d = json.loads(pathlib.Path(built).read_text(encoding="utf-8"))
        kept = [
            s
            for s in d["setups"]
            if s.get("baseline") and s["win"] - s["baseline"]["win"] >= A4_GAP
        ]
        return {"setups": len(d["setups"]), "beatRandom": len(kept)}

    pool_file = os.path.join(OUT, "pool.json")

    def pool():
        d = json.loads(pathlib.Path(built).read_text(encoding="utf-8"))
        rl = json.loads(pathlib.Path(rules).read_text(encoding="utf-8"))["list"]
        out = []
        for i, s in enumerate(d["setups"]):
            if not (s.get("baseline") and s["win"] - s["baseline"]["win"] >= A4_GAP):
                continue
            r = rl[i]
            rule = {
                k: r[k]
                for k in ("conf", "kind", "stopKind", "target", "conds", "words")
                if k in r
            }
            rule["entry"] = r.get("entry") or "close"
            rule["pair"] = r.get("segmentCode")
            out.append(
                {
                    "key": f"O{i + 1}",
                    "base": "L",
                    "name": s["name"],
                    "rule": rule,
                    "segment": r.get("segment"),
                    "n": s["n"],
                    "win": s["win"],
                    "avgR": s.get("avgR"),
                    "years": s.get("years"),
                    "groups": s.get("groups"),
                    "baseline": s.get("baseline"),
                    "family": s["name"].split(", ")[0],
                    "search": "fourth",
                }
            )
        pathlib.Path(pool_file).write_text(
            json.dumps({"setups": out}), encoding="utf-8"
        )
        return {"pool": len(out)}

    both = os.path.join(OUT, "pool-both.json")

    def candidate():
        second = os.path.join(SECOND, "pool.json")

        def second_over():  # the second search ended (its own candidate written), or it failed
            try:
                s2 = json.load(
                    open(os.path.join(SECOND, "status.json"), encoding="utf-8")
                )
            except (OSError, ValueError):
                return False
            return bool(s2.get("endedAt") or s2.get("failed"))

        while not (second_over() and os.path.exists(second)):
            if second_over() and not os.path.exists(second):
                raise RuntimeError("the second search ended without its pool")
            time.sleep(60)
        m = json.loads(pathlib.Path(second).read_text(encoding="utf-8"))["setups"]
        m += json.loads(
            pathlib.Path(os.path.join(THIRD, "pool.json")).read_text(encoding="utf-8")
        )["setups"]
        n = json.loads(pathlib.Path(pool_file).read_text(encoding="utf-8"))["setups"]
        pathlib.Path(both).write_text(json.dumps({"setups": m + n}), encoding="utf-8")
        run(
            [
                sys.executable,
                os.path.join(HERE, "refresh-backtest.py"),
                "--skip-rebuild",
                "--extra-pool",
                both,
                "--post",
                a.post,
                "--end",
                a.end,
            ],
            env={"AUTOPSY_DATA_DIR": DATA, "AUTOPSY_DATA": DATA},
            timeout=6 * 3600,
        )
        c = json.load(
            open(os.path.join(LOCAL, "refresh", "candidate.json"), encoding="utf-8")
        )
        return {
            "pool": len(m) + len(n),
            "now": c.get("now"),
            "new": c.get("new"),
            "usable": c.get("usable"),
            "why": c.get("why"),
        }

    step("labels", labels)
    step("base", base)
    step("search", search(rules, False))
    step("control", search(shuffled, True))
    step("baseline", baseline)
    step("pool", pool)
    step("candidate", candidate)
    st["endedAt"] = int(time.time() * 1000)
    save()
    print(json.dumps({k: st[k] for k in ("startedAt", "endedAt")}))


if __name__ == "__main__":
    main()

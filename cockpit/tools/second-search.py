"""D173 (19.7), the second search, as `research/autopsy/00_rules.md` "The second search" sets it out, run after the trader's yes:

  rebuild    the labels of the 15 coins with the early takes and base L with the limit entry (the standard folders, a superset:
             the setups in use read the same rows and columns)
  search     the beam search on base L, both entries, every segment (03_judge/grow.py)
  control    the same search on the outcomes shuffled inside each window, side and year (--shuffle): its count is said beside
  baseline   every verified rule's trades and its random baseline (04_setups/found_l.js); A4 keeps a rule at least 10 points
             above its random baseline
  pool       the kept rules as setups (keys M1, M2 ...) for the pool
  candidate  Run the backtest from its judge step with the pool added (tools/refresh-backtest.py --skip-rebuild --extra-pool):
             judged by the criteria, built, gated (the most trades at 60 percent in every year), compared with the setups that
             run and with the forward test; a candidate on the Improve page, used only when the trader presses Use it

Each step writes its line to %LOCALAPPDATA%/nexus-cockpit/research/second/status.json; a step already done is not run again.
    python cockpit/tools/second-search.py [--post http://127.0.0.1:8000] [--end YYYY-MM-DD]
"""

import argparse
import datetime as dt
import importlib.util
import json
import os
import subprocess
import sys
import time
import pathlib

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.dirname(HERE)
AUT = os.path.join(COCKPIT, "research", "autopsy")
LOCAL = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")), "nexus-cockpit", "research"
)
OUT = os.path.join(LOCAL, "second")
DATA = os.path.join(
    LOCAL, "autopsy-v3"
)  # what Run the backtest's rebuild writes and its judge reads
A4_GAP = 0.10


def load_refresh():
    spec = importlib.util.spec_from_file_location(
        "refresh_backtest", os.path.join(HERE, "refresh-backtest.py")
    )
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def run(cmd, env=None, timeout=6 * 3600):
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
    ap.add_argument(
        "--end", default=dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    )
    a = ap.parse_args()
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
    rules, shuffled = (
        os.path.join(OUT, "rules_L.json"),
        os.path.join(OUT, "rules_L_shuffled.json"),
    )

    def rebuild():
        R = load_refresh()
        R.tables()  # a table already built today is kept
        return R.rebuild(a.end)

    def search(out, shuffle):
        def go():
            run(
                [sys.executable, "-u", grow, "L", "--out", out]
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

    built = os.path.join(OUT, "setups-L2.json")

    def baseline():
        run(
            [
                "node",
                "--no-warnings",
                "--max-old-space-size=6000",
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
                    "key": f"M{i + 1}",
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
                    "search": "second",
                }
            )
        pathlib.Path(pool_file).write_text(
            json.dumps({"setups": out}), encoding="utf-8"
        )
        return {
            "pool": len(out),
            "early": sum(1 for x in out if (x["rule"].get("pair") or 0) >= 11),
            "limit": sum(1 for x in out if x["rule"]["entry"] == "mid"),
        }

    def candidate():
        run(
            [
                sys.executable,
                os.path.join(HERE, "refresh-backtest.py"),
                "--skip-rebuild",
                "--extra-pool",
                pool_file,
                "--post",
                a.post,
                "--end",
                a.end,
            ],
            timeout=4 * 3600,
        )
        c = json.load(
            open(os.path.join(LOCAL, "refresh", "candidate.json"), encoding="utf-8")
        )
        return {
            "now": c.get("now"),
            "new": c.get("new"),
            "usable": c.get("usable"),
            "why": c.get("why"),
            "added": len(c.get("added") or []),
            "dropped": len(c.get("dropped") or []),
        }

    step("rebuild", rebuild)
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

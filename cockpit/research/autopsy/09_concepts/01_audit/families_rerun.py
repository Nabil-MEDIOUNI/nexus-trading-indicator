"""Item s1.6 of the killzone research: the eight families rerun, matching 04_setups/found.json one for one.

Two modes, nothing under 04_setups is ever written (the setups file is read from a copy):

  python -I cockpit/research/autopsy/09_concepts/01_audit/families_rerun.py judge BASE_FOLDER
      runs the judge (05_improve/improve.judge, the reading build_found.py uses) of every setup of the copied setups.json on
      that base folder and compares its trade count with the n written in the setups file. Says which base folder found.json
      was built from. Writes %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/found_rerun_judge_<folder>.json.

  python -I cockpit/research/autopsy/09_concepts/01_audit/families_rerun.py compare
      compares the rerun (concepts/audit/found_rerun.json, written by 05_improve/build_found.py) with 04_setups/found.json
      trade by trade on id, coin, side, orderAt, entry, stop, target and result.R. Writes
      09_concepts/01_audit/families_rerun.md, 09_concepts/results/s1.6.json and concepts/audit/found_rerun_compare.json.

The rerun itself runs detached (job found-rerun):
  AUTOPSY_DATA=<base folder> NEXUS_SETUPS_DIR=<copy folder> python cockpit/research/autopsy/05_improve/build_found.py
      <copy folder>/setups.json <concepts>/audit/found_rerun.json
"""

import datetime as dt
import json
import os
import pathlib
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONCEPTS = os.path.dirname(HERE)
AUTOPSY = os.path.dirname(CONCEPTS)
REPO = os.path.dirname(os.path.dirname(os.path.dirname(AUTOPSY)))
LOCAL = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-cockpit",
    "research",
)
OUT = os.path.join(LOCAL, "concepts", "audit")
COPY_DIR = os.path.join(OUT, "setups_copy")
FOUND = os.path.join(AUTOPSY, "04_setups", "found.json")
RERUN = os.path.join(OUT, "found_rerun.json")
FIELDS = ("coin", "side", "orderAt", "entry", "stop", "target", "R")
EPS = 1e-9


def read_json(p):
    return json.loads(pathlib.Path(p).read_text(encoding="utf-8"))


def write_json(p, obj):
    pathlib.Path(p).parent.mkdir(parents=True, exist_ok=True)
    pathlib.Path(p).write_text(json.dumps(obj, indent=1), encoding="utf-8")


def git_commit():
    try:
        return (
            subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=REPO)
            .decode()
            .strip()
        )
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def judge(base_dir):
    """The judge's trade count per setup on this base, against the n of the setups file."""
    os.environ["AUTOPSY_DATA"] = base_dir
    os.environ["NEXUS_SETUPS_DIR"] = COPY_DIR
    sys.path.insert(0, os.path.join(AUTOPSY, "05_improve"))
    import improve  # noqa: E402  (reads AUTOPSY_DATA through grow)

    setups = read_json(os.path.join(COPY_DIR, "setups.json"))["setups"]
    rows, same, total_file, total_judge = [], 0, 0, 0
    for s in setups:
        j = improve.judge(s["base"], dict(s["rule"]))
        ok = j["n"] == s["n"]
        same += ok
        total_file += s["n"]
        total_judge += j["n"]
        rows.append(
            {
                "key": s["key"],
                "nFile": s["n"],
                "nJudge": j["n"],
                "winFile": round(s["win"], 4),
                "winJudge": round(j["win"], 4),
                "same": ok,
            }
        )
    name = os.path.basename(os.path.normpath(base_dir))
    res = {
        "base": base_dir,
        "setups": len(setups),
        "sameCount": same,
        "sumFile": total_file,
        "sumJudge": total_judge,
        "rows": rows,
    }
    write_json(os.path.join(OUT, f"found_rerun_judge_{name}.json"), res)
    print(
        json.dumps(
            {k: v for k, v in res.items() if k != "rows"}
            | {"differ": [r["key"] for r in rows if not r["same"]][:20]}
        )
    )


def flat(t):
    """One trade's compared fields."""
    r = t.get("result") or {}
    return {
        "coin": t.get("coin"),
        "side": t.get("side"),
        "orderAt": t.get("orderAt"),
        "entry": t.get("entry"),
        "stop": t.get("stop"),
        "target": t.get("target"),
        "R": r.get("R"),
    }


def differs(a, b):
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) > EPS * max(1.0, abs(a), abs(b))
    return a != b


def day_of(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).strftime("%Y-%m-%d")


def compare():
    found = read_json(FOUND)
    rerun = read_json(RERUN)
    by_f = {t["id"]: t for t in found}
    by_r = {t["id"]: t for t in rerun}
    dup_f = len(found) - len(by_f)
    dup_r = len(rerun) - len(by_r)
    only_f = sorted(set(by_f) - set(by_r))
    only_r = sorted(set(by_r) - set(by_f))
    both = sorted(set(by_f) & set(by_r))
    diffs = []
    other_keys, other_trades, other_example = {}, 0, None
    for i in both:
        a, b = flat(by_f[i]), flat(by_r[i])
        bad = [k for k in FIELDS if differs(a[k], b[k])]
        if bad:
            diffs.append({"id": i, "fields": {k: [a[k], b[k]] for k in bad}})
        # the keys outside the eight compared fields (the setup's name, the facts, the study): wording, never the trade
        tf, tr = by_f[i], by_r[i]
        changed = [
            k
            for k in sorted(set(tf) | set(tr))
            if k not in ("coin", "side", "orderAt", "entry", "stop", "target", "result")
            and tf.get(k) != tr.get(k)
        ]
        if changed:
            other_trades += 1
            for k in changed:
                other_keys[k] = other_keys.get(k, 0) + 1
            if other_example is None:
                k = "setup" if "setup" in changed else changed[0]
                other_example = {
                    "id": i,
                    "key": k,
                    "found": str(tf.get(k))[:200],
                    "rerun": str(tr.get(k))[:200],
                }
    mismatch = len(only_f) + len(only_r) + len(diffs)
    per_setup = {}
    for i in only_f:
        per_setup.setdefault(i.split("|")[-1], [0, 0, 0])[0] += 1
    for i in only_r:
        per_setup.setdefault(i.split("|")[-1], [0, 0, 0])[1] += 1
    for d in diffs:
        per_setup.setdefault(d["id"].split("|")[-1], [0, 0, 0])[2] += 1
    days_f = {day_of(t["orderAt"]) for t in found}
    days_r = {day_of(t["orderAt"]) for t in rerun}
    won_f = sum(1 for t in found if (t.get("result") or {}).get("R", 0) > 0)
    won_r = sum(1 for t in rerun if (t.get("result") or {}).get("R", 0) > 0)
    res = {
        "item": "s1.6",
        "date": "2026-10-26",
        "commit": git_commit(),
        "found": len(found),
        "rerun": len(rerun),
        "duplicateIdsFound": dup_f,
        "duplicateIdsRerun": dup_r,
        "inBoth": len(both),
        "onlyFound": len(only_f),
        "onlyRerun": len(only_r),
        "differing": len(diffs),
        "mismatch": mismatch,
        "daysFound": len(days_f),
        "daysRerun": len(days_r),
        "wonFound": won_f,
        "wonRerun": won_r,
        "perSetup": per_setup,
        "onlyFoundIds": only_f[:200],
        "onlyRerunIds": only_r[:200],
        "diffs": diffs[:500],
        "otherKeysTrades": other_trades,
        "otherKeys": other_keys,
        "otherExample": other_example,
    }
    write_json(os.path.join(OUT, "found_rerun_compare.json"), res)
    write_report(res)
    write_json(
        os.path.join(CONCEPTS, "results", "s1.6.json"),
        {
            "item": "s1.6",
            "date": "2026-10-26",
            "number": f"{len(both) - len(diffs)} of {len(found)} one for one",
            "pass": mismatch == 0,
            "bar": {"mismatch": mismatch},
            "evidence": [
                "01_audit/families_rerun.md",
                "01_audit/families_rerun.py",
                "results/s1.6.json",
            ],
            "note": (
                f"{len(both) - len(diffs)} of {len(found)} trades of found.json matched the rerun on "
                f"id, coin, side, orderAt, entry, stop, target and R, {len(only_f)} only in found.json, "
                f"{len(only_r)} only in the rerun, {len(diffs)} differing."
            ),
        },
    )
    print(
        json.dumps(
            {
                k: v
                for k, v in res.items()
                if k not in ("diffs", "onlyFoundIds", "onlyRerunIds", "perSetup")
            }
        )
    )


def write_report(res):
    pct = lambda w, n: f"{100.0 * w / max(n, 1):.1f}"  # noqa: E731
    lines = [
        "# The eight families rerun (item s1.6, 2026-10-26)",
        "",
        "The 98 setups of `04_setups/setups.json` (a copy under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/"
        "setups_copy/`) built again with `05_improve/build_found.py`, the same builder that made `found.json` on 2026-10-25,"
        " on the base folder `%LOCALAPPDATA%/nexus-cockpit/research/autopsy-s1-full` (2022-10-25 to 2026-10-25, the dates of"
        " `found.json`, whose orders run from 2022-10-25 to 2026-10-24, built 2026-10-25 17:35 UTC, 18:35 Berlin, 13:35 New"
        " York, the folder `00_rules.md` and `08_deep/winners_losers.md` name beside `found.json`). Two base folders carry"
        " these dates, `autopsy-s1-full` (237 columns, 39 pairs) and `autopsy-final` (230 columns, 35 pairs, built 16:03 UTC,"
        " 17:03 Berlin, 12:03 New York). The judge (`05_improve/improve.judge`, the reading `build_found.py` uses) gives the n"
        " written in `setups.json` for all 98 setups on both, 11,308 in all (`found_rerun_judge_autopsy-s1-full.json`,"
        " `found_rerun_judge_autopsy-final.json`), so the trades do not depend on the choice. `autopsy-s1-full` is the one"
        " with every column `found_l.js` reads today (the scenario columns openPosPD, seqLondon, seqNYAM, m5Before, depthAtr)."
        " The Kraken history was opened read only by the builder (`found_l.js`, `new DatabaseSync(T.HISTORY, { readOnly:"
        " true })`). The job ran detached as `found-rerun`. Nothing under `04_setups/` was written: `build_found.py` writes"
        " its FOUND_OUT argument and two files in a temp folder, `found_l.js` writes FOUND_OUT only.",
        "",
        f"Git commit `{res['commit']}`. Output `concepts/audit/found_rerun.json`, the comparison"
        " `concepts/audit/found_rerun_compare.json`.",
        "",
        "The item says the learning years. `found.json` holds the four years ending 2026-10-25, not the program's learning set"
        " (2022-04-25 to 2026-04-25, whose base is `autopsy-s1`). The one for one match is with `found.json` as it stands,"
        " so the rerun uses its dates. The six used up months (2026-04-25 to 2026-10-24) are inside both files and compared"
        " like the rest, never read as evidence.",
        "",
        "## The counts",
        "",
        "| What | found.json | the rerun |",
        "|---|---|---|",
        f"| Trades | {res['found']:,} | {res['rerun']:,} |",
        f"| Distinct ids | {res['found'] - res['duplicateIdsFound']:,} | {res['rerun'] - res['duplicateIdsRerun']:,} |",
        f"| Won | {res['wonFound']:,} ({pct(res['wonFound'], res['found'])} percent) | "
        f"{res['wonRerun']:,} ({pct(res['wonRerun'], res['rerun'])} percent) |",
        f"| Distinct days with an order | {res['daysFound']:,} | {res['daysRerun']:,} |",
        "",
        "| Comparison on id, coin, side, orderAt, entry, stop, target and result.R | Count |",
        "|---|---|",
        f"| In both files by id | {res['inBoth']:,} |",
        f"| In both and every field equal | {res['inBoth'] - res['differing']:,} |",
        f"| Only in found.json | {res['onlyFound']:,} |",
        f"| Only in the rerun | {res['onlyRerun']:,} |",
        f"| In both with a differing field | {res['differing']:,} |",
        f"| Mismatches in all (the bar is 0) | {res['mismatch']:,} |",
        "",
        f"**{res['inBoth'] - res['differing']:,} of {res['found']:,} one for one.** "
        + (
            "The item passes."
            if res["mismatch"] == 0
            else "The item does not pass, every difference is traced below."
        ),
        "",
        "## Outside the compared fields",
        "",
    ]
    if res["otherKeysTrades"]:
        ex = res["otherExample"]
        lines += [
            f"{res['otherKeysTrades']:,} trades differ in a key outside the eight compared fields: "
            + ", ".join(f"`{k}` on {v:,}" for k, v in sorted(res["otherKeys"].items()))
            + ". These are the setup's name and the facts' wording (`04_setups/words.js` was edited on 2026-10-25 after"
            " `found.json` was written), never the trade. Example `"
            + ex["id"]
            + "`, key `"
            + ex["key"]
            + '`: found.json says "'
            + ex["found"]
            + '", the rerun says "'
            + ex["rerun"]
            + '".',
            "",
        ]
    else:
        lines += ["No trade differs in any key outside the eight compared fields.", ""]
    if res["perSetup"]:
        lines += [
            "## Differences per setup",
            "",
            "| Setup | Only in found.json | Only in the rerun | Differing |",
            "|---|---|---|---|",
        ]
        for k, v in sorted(res["perSetup"].items()):
            lines.append(f"| {k} | {v[0]} | {v[1]} | {v[2]} |")
        lines.append("")
    if res["onlyFoundIds"] or res["onlyRerunIds"]:
        lines += ["## Trades in one file only (the first 200 of each)", ""]
        for i in res["onlyFoundIds"]:
            lines.append(
                f"- only in found.json: `{i}` ({day_of(int(i.split('|')[2]))})"
            )
        for i in res["onlyRerunIds"]:
            lines.append(f"- only in the rerun: `{i}` ({day_of(int(i.split('|')[2]))})")
        lines.append("")
    if res["diffs"]:
        lines += ["## Trades with a differing field (the first 500)", ""]
        for d in res["diffs"]:
            parts = ", ".join(
                f"{k} {v[0]} against {v[1]}" for k, v in d["fields"].items()
            )
            lines.append(
                f"- `{d['id']}` ({day_of(int(d['id'].split('|')[2]))}): {parts}"
            )
        lines.append("")
    pathlib.Path(os.path.join(HERE, "families_rerun.md")).write_text(
        "\n".join(lines), encoding="utf-8"
    )


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "judge":
        judge(sys.argv[2])
    elif len(sys.argv) >= 2 and sys.argv[1] == "compare":
        compare()
    else:
        print(__doc__)
        sys.exit(2)

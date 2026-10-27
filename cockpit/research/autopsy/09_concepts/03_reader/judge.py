"""Items s3.2 and s3.3: the chart reader judged against the machine and against itself.

Reads, under %LOCALAPPDATA%/nexus-cockpit/research/concepts/reader:

- s32-key.json      the id to coin, minute, touch, repeat and the machine's reading
- s32-answers.json  the blind readers' answers, in batches of moments

and questions.json beside this file (the questions, their steps, the machine map).

The machine is the reading.js row of the touch as the key holds it. The key was drawn from
the v35 build (now in v35-build/learning), and `--check` proves the key equals those rows.
`--rebuilt` also judges q07 against the learning set rebuilt after the definitions of
2026-10-27 03:15 Berlin, matching each touch through its events file.

For every question: Cohen's kappa between the reader and the machine on the 60 first
moments, the agreement share, the unreadable count apart (an unreadable is its own
category and a disagreement) and the confusion table. Per step of program 5.5: the pooled
kappa (every answer written as <question>:<answer>) and the lowest question kappa. For the
10 repeats: the share of questions answered the same both times.

    python -I cockpit/research/autopsy/09_concepts/03_reader/judge.py [--check] [--rebuilt]
      -> reader/s32-judge.json, and a summary on the screen

Round 2 (questions.json version 2, rules.md 2026-10-27 04:25 Berlin) reads s32b-key.json and
s32b-answers.json. A "too close" answer is left out of the pairs and counted apart per
question on the first moments, and a question whose too close share passes 15 percent fails
its step whatever its kappa. The lowest question kappa governs a step. `--second` writes the
disagreeing (id, question) pairs for the second blind reader, without either answer.

    python -I cockpit/research/autopsy/09_concepts/03_reader/judge.py --round b --check --second
      -> reader/s32b-judge.json and reader/s32b-second.json
"""

import argparse
import json
import os
import sys
from collections import Counter
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
LOCAL = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
ROOT = LOCAL / "nexus-cockpit" / "research" / "concepts"
READER = ROOT / "reader"
UNREADABLE = "unreadable"
SAME_AS_UNREADABLE = {"unreadable", "cannot tell"}
TOO_CLOSE = "too close"
TOO_CLOSE_MAX = 0.15
BAR = 0.8
ROUNDS = {"a": "s32", "b": "s32b"}


def norm(answer: str | None) -> str | None:
    """A reader's answer in the questionnaire's words: cannot tell is unreadable."""
    if answer is None:
        return None
    a = answer.strip()
    return UNREADABLE if a.lower() in SAME_AS_UNREADABLE else a


def machine_answer(q: dict, row: dict) -> str | None:
    """The machine's answer to a question, None when it has none (null or no rule)."""
    m = q["machine"]
    if "map" in m:
        v = row.get(m["col"])
        if v is None:
            return None
        key = str(int(v)) if float(v).is_integer() else str(v)
        return m["map"].get(key)
    for rule in m["rules"]:
        if all(row.get(c) is not None and row[c] == v for c, v in rule["when"].items()):
            return rule["answer"]
    return None


def kappa(pairs: list[tuple[str, str]]) -> float | None:
    """Cohen's kappa of (reader, machine) pairs. None when it is not defined."""
    n = len(pairs)
    if n == 0:
        return None
    po = sum(1 for a, b in pairs if a == b) / n
    ra = Counter(a for a, _ in pairs)
    mb = Counter(b for _, b in pairs)
    pe = sum(ra[c] * mb.get(c, 0) for c in ra) / (n * n)
    if pe >= 1.0:
        return 1.0 if po == 1.0 else None
    return (po - pe) / (1 - pe)


def confusion(pairs: list[tuple[str, str]], order: list[str]) -> dict:
    """Rows the machine, columns the reader, only the categories that occur."""
    seen = {x for p in pairs for x in p}
    cats = [c for c in order if c in seen] + sorted(seen - set(order))
    table = {m: {r: 0 for r in cats} for m in cats}
    for r, m in pairs:
        table[m][r] += 1
    return {"order": cats, "rows_machine_cols_reader": table}


def load_answers(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf8"))
    out = {}
    for batch in data["batches"]:
        for mo in batch["moments"]:
            if mo["id"] in out:
                sys.exit(f"{mo['id']} answered twice")
            out[mo["id"]] = {
                "answers": {q: norm(a) for q, a in mo["answers"].items()},
                "note": mo.get("note", ""),
            }
    return out


def check_key(key: dict, folder: Path) -> dict:
    """Every key row against the reading.js file it was drawn from."""
    cache, same, differ = {}, 0, []
    for rid, k in key.items():
        coin = k["coin"]
        if coin not in cache:
            meta = json.loads((folder / f"reading-{coin}.json").read_text("utf8"))
            raw = np.fromfile(folder / f"reading-{coin}.f32", dtype="<f4")
            cache[coin] = (meta["cols"], raw.reshape(meta["n"], len(meta["cols"])))
        cols, arr = cache[coin]
        row = arr[k["touchIndex"]]
        bad = []
        for c, v in zip(cols, row, strict=True):
            kv = k["machine"].get(c)
            if np.isnan(v):
                if kv is not None:
                    bad.append(c)
            elif kv is None or abs(float(v) - float(kv)) > 1e-4 * max(1, abs(kv)):
                bad.append(c)
        if bad:
            differ.append({"id": rid, "cols": bad})
        else:
            same += 1
    return {"folder": str(folder), "same": same, "differ": differ}


def rebuilt_rows(key: dict, folder: Path) -> dict:
    """The rebuilt set's reading row of every key touch, found by minute and level."""
    want: dict = {}
    for rid, k in key.items():
        want.setdefault(k["coin"], {}).setdefault((k["at"], k["levelId"]), []).append(
            rid
        )
    out = {}
    for coin, need in want.items():
        meta = json.loads((folder / f"reading-{coin}.json").read_text("utf8"))
        raw = np.fromfile(folder / f"reading-{coin}.f32", dtype="<f4")
        arr = raw.reshape(meta["n"], len(meta["cols"]))
        i = 0
        with open(folder / f"events-{coin}.jsonl", encoding="utf8") as f:
            for line in f:
                if '"kind":"touch"' not in line:
                    continue
                e = json.loads(line)
                if e.get("kind") != "touch":
                    continue
                for rid in need.get((e["tTouch"], e["level"]), []):
                    out[rid] = {
                        c: (None if np.isnan(v) else float(v))
                        for c, v in zip(meta["cols"], arr[i], strict=True)
                    }
                i += 1
        if i != meta["n"]:
            sys.exit(f"{coin}: {i} touches, {meta['n']} reading rows")
    return out


def judge(questions: dict, key: dict, answers: dict, rows: dict | None = None) -> dict:
    """The whole judgement as one dict. rows overrides the key's machine per id."""
    firsts = sorted(r for r, k in key.items() if not k["repeat"])
    repeats = sorted(r for r, k in key.items() if k["repeat"])
    missing = [r for r in key if r not in answers]
    qs = {q["id"]: q for q in questions["questions"]}
    per_q, per_moment, pairs_by_q = {}, {}, {}
    for qid, q in qs.items():
        order = list(q["answers"]) + [UNREADABLE]
        pairs, left_out, rows_out, too_close = [], [], [], []
        for rid in firsts:
            if rid not in answers:
                continue
            mrow = (
                rows[rid] if rows is not None and rid in rows else key[rid]["machine"]
            )
            m = machine_answer(q, mrow)
            r = answers[rid]["answers"].get(qid)
            if r == TOO_CLOSE:
                too_close.append({"id": rid, "machine": m})
                continue
            if m is None or r is None:
                left_out.append(rid)
                continue
            pairs.append((r, m))
            rows_out.append({"id": rid, "reader": r, "machine": m})
            if r != m:
                per_moment.setdefault(rid, []).append(qid)
        k = kappa(pairs)
        pairs_by_q[qid] = pairs
        read = sum(1 for rid in firsts if rid in answers)
        tc_share = len(too_close) / read if read else 0.0
        per_q[qid] = {
            "step": q["step"],
            "factor": q["factor"],
            "n": len(pairs),
            "agree": sum(1 for a, b in pairs if a == b),
            "share": round(sum(1 for a, b in pairs if a == b) / len(pairs), 4)
            if pairs
            else None,
            "kappa": None if k is None else round(k, 4),
            "unreadable": sum(1 for a, _ in pairs if a == UNREADABLE),
            "tooClose": len(too_close),
            "tooCloseShare": round(tc_share, 4),
            "tooCloseFails": tc_share > TOO_CLOSE_MAX,
            "tooCloseRows": too_close,
            "leftOut": left_out,
            "confusion": confusion(pairs, order),
            "disagreements": [x for x in rows_out if x["reader"] != x["machine"]],
        }
    steps = []
    for s in questions["steps"]:
        ids = s["questions"]
        if not ids:
            steps.append({"step": s["step"], "questions": [], "why": s.get("why")})
            continue
        pooled = [(f"{q}:{r}", f"{q}:{m}") for q in ids for r, m in pairs_by_q[q]]
        kq = [per_q[q]["kappa"] for q in ids if per_q[q]["kappa"] is not None]
        kp = kappa(pooled)
        tc_fail = [q for q in ids if per_q[q]["tooCloseFails"]]
        steps.append(
            {
                "step": s["step"],
                "questions": ids,
                "n": len(pooled),
                "kappaPooled": None if kp is None else round(kp, 4),
                "kappaLowest": round(min(kq), 4) if kq else None,
                "lowestQuestion": min(ids, key=lambda q: per_q[q]["kappa"] or -9),
                "share": round(sum(1 for a, b in pooled if a == b) / len(pooled), 4),
                "unreadable": sum(per_q[q]["unreadable"] for q in ids),
                "passPooled": kp is not None and kp >= BAR,
                "passLowest": bool(kq) and min(kq) >= BAR,
                "tooClose": sum(per_q[q]["tooClose"] for q in ids),
                "tooCloseFails": tc_fail,
                "pass": bool(kq) and min(kq) >= BAR and not tc_fail,
            }
        )
    same = total = 0
    rep_rows = []
    for rid in repeats:
        first = key[rid]["repeatOf"]
        if rid not in answers or first not in answers:
            continue
        a, b = answers[first]["answers"], answers[rid]["answers"]
        differ = [q for q in qs if a.get(q) != b.get(q)]
        same += len(qs) - len(differ)
        total += len(qs)
        rep_rows.append(
            {
                "id": rid,
                "first": first,
                "coin": key[rid]["coin"],
                "berlin": key[rid]["berlin"],
                "differ": [
                    {"q": q, "first": a.get(q), "again": b.get(q)} for q in differ
                ],
            }
        )
    by_q = Counter(d["q"] for r in rep_rows for d in r["differ"])
    judged = [s for s in steps if s["questions"]]
    return {
        "moments": len(firsts),
        "repeats": len(repeats),
        "answered": len(answers),
        "missing": missing,
        "questions": per_q,
        "steps": steps,
        "kappaMinPooled": min(s["kappaPooled"] for s in judged),
        "kappaMinQuestion": min(s["kappaLowest"] for s in judged),
        "disagreementsByMoment": per_moment,
        "repeat": {
            "same": same,
            "total": total,
            "share": round(same / total, 4) if total else None,
            "byQuestion": dict(sorted(by_q.items())),
            "moments": rep_rows,
        },
    }


def second_list(questions: dict, res: dict) -> list[dict]:
    """The (id, question) pairs the second blind reader reads: every disagreement on the
    first moments, an unreadable included. Neither answer is written, only what to look at."""
    charts = {q["id"]: q.get("chart", []) for q in questions["questions"]}
    out = []
    for qid, v in res["questions"].items():
        for d in v["disagreements"]:
            out.append(
                {
                    "id": d["id"],
                    "question": qid,
                    "step": v["step"],
                    "pictures": [f"{d['id']}-{tf}.png" for tf in charts[qid]],
                }
            )
    return sorted(out, key=lambda x: (x["id"], x["question"]))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--check", action="store_true", help="prove the key equals its rows"
    )
    ap.add_argument("--rebuilt", action="store_true", help="also judge the rebuilt set")
    ap.add_argument("--round", choices=sorted(ROUNDS), default="a")
    ap.add_argument(
        "--second", action="store_true", help="write the second reading list"
    )
    ap.add_argument("--built", default=None, help="the build --check reads")
    ap.add_argument("--answers", default=None)
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    stem = ROUNDS[a.round]
    a.answers = a.answers or str(READER / f"{stem}-answers.json")
    a.out = a.out or str(READER / f"{stem}-judge.json")
    qfile = "questions-v1.json" if a.round == "a" else "questions.json"
    questions = json.loads((HERE / qfile).read_text(encoding="utf8"))
    head = json.loads((READER / f"{stem}-key.json").read_text(encoding="utf8"))
    key = head["ids"]
    answers = load_answers(Path(a.answers))
    res = {"item": ["s3.2", "s3.3"], "keyWritten": head["written"], "bar": BAR}
    res["round"] = a.round
    res["questionsVersion"] = questions.get("version", 1)
    built = ROOT / "v35-build" / "learning"
    if a.round != "a":
        # the key names learning, which held the v36b build at 04:47 Berlin (moved 05:06)
        built = ROOT / "v36b-build" / "learning"
    if a.built:
        built = Path(a.built)
    res["machine"] = f"the key's machine reading, drawn from {built}"
    if a.check:
        res["check"] = check_key(key, built)
        print(f"key against {built}:", res["check"]["same"], "rows equal,",
              len(res["check"]["differ"]), "differ")  # fmt: skip
    res.update(judge(questions, key, answers))
    if a.second:
        pairs = second_list(questions, res)
        second = {
            "item": "s3.2",
            "round": a.round,
            "note": "the disagreeing (id, question) pairs for a second blind reader on the "
            "same pictures, blind to both answers (00_program.md 0.1). Neither answer is here.",
            "pictures": str(READER / stem),
            "levels": str(READER / f"{stem}-levels.json"),
            "pairs": pairs,
        }
        path = READER / f"{stem}-second.json"
        path.write_text(json.dumps(second, indent=1), encoding="utf8")
        print("second reading:", len(pairs), "pairs written", path)
    if a.rebuilt:
        rows = rebuilt_rows(key, ROOT / "learning")
        rb = judge(questions, key, answers, rows)
        res["rebuilt"] = {
            "folder": str(ROOT / "learning"),
            "found": len(rows),
            "questions": {
                q: {k: v[k] for k in ("n", "agree", "share", "kappa")}
                for q, v in rb["questions"].items()
            },
            "steps": [
                {k: s.get(k) for k in ("step", "kappaPooled", "kappaLowest")}
                for s in rb["steps"]
                if s["questions"]
            ],
            "changed": {
                rid: [
                    c
                    for c in ("fvg15m_cont", "fvg15m_rev", "sw_4h", "sw_1h", "in_15m",
                              "ema_1h", "ema_15m", "dayPos", "eq", "w", "minBand",
                              "openRange", "vol", "rsi15")
                    if rows[rid].get(c) != key[rid]["machine"].get(c)
                ]
                for rid in sorted(rows)
            },
        }  # fmt: skip
        res["rebuilt"]["changed"] = {
            k: v for k, v in res["rebuilt"]["changed"].items() if v
        }
    Path(a.out).write_text(json.dumps(res, indent=1), encoding="utf8")
    print(
        f"moments {res['moments']}, repeats {res['repeats']}, answered {res['answered']}"
    )
    for qid, v in res["questions"].items():
        print(f"{qid} {v['step']:<9} n {v['n']:>2} agree {v['agree']:>2} share "
              f"{v['share']:.3f} kappa {v['kappa']} unreadable {v['unreadable']} "
              f"too close {v['tooClose']}")  # fmt: skip
    for s in res["steps"]:
        if s["questions"]:
            print(f"{s['step']:<9} pooled {s['kappaPooled']} lowest {s['kappaLowest']} "
                  f"({s['lowestQuestion']}) share {s['share']} too close fails "
                  f"{s['tooCloseFails']} pass {s['pass']}")  # fmt: skip
    r = res["repeat"]
    print(f"repeats {r['same']} of {r['total']} the same, share {r['share']}")
    if "rebuilt" in res:
        print("rebuilt", json.dumps(res["rebuilt"]["steps"]), res["rebuilt"]["changed"])
    print("written", a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())

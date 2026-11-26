"""The score of Claude's translations (docs/simulator/plan-additions.md A11): each statement of the translation set is asked
through the server's own way (simulator_conditions.ask, then proposal, which the reader checks), and each answer is
judged by what it finds (translation-judge.js). The score is the share judged the same, with every miss and its reason.

NEXUS_CLAUDE_CMD names the Claude asked: the real one by default, the mock chat in tests. Once a chapter it runs with the
real Claude and its score is written in that chapter's review.

    python translation-score.py <report.json> [ids,...]

The server's modules are pointed at a temporary data folder before they load: the trader's data is never read here."""

import json
import os
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.join(HERE, "..", "..")
os.environ["NEXUS_JOURNAL_DIR"] = tempfile.mkdtemp(prefix="nexus-translation-")
os.environ.setdefault("NEXUS_WARM", "0")
sys.path.insert(0, os.path.join(COCKPIT, "server"))

import claude_runner  # noqa: E402
import simulator_conditions as K  # noqa: E402


def translate(part, words):
    """(condition or None, words said back, gap, seconds, error) of one statement, as the server asks it."""
    t0 = time.time()
    try:
        cond, said, gap = K.proposal(part, K.ask(part, words, []), [])
        return cond, said, gap, round(time.time() - t0, 1), None
    except Exception as e:  # noqa: BLE001 - a call that fails is a miss of the score, said with its reason
        return (
            None,
            "",
            None,
            round(time.time() - t0, 1),
            str(getattr(e, "detail", e))[:200],
        )


def main():
    out = sys.argv[1]
    only = set(sys.argv[2].split(",")) if len(sys.argv) > 2 else None
    # NEXUS_TRANSLATION_SET names another set beside this one: translation-stress.json, the 50 variants with typos and
    # mixed languages of UPDATE-1.md c16-s10. His own statements by default
    which = os.environ.get("NEXUS_TRANSLATION_SET") or "translation-set.json"
    with open(os.path.join(HERE, os.path.basename(which)), encoding="utf-8") as f:
        items = [x for x in json.load(f)["items"] if not only or x["id"] in only]
    rows = []
    for x in items:
        cond, said, gap, s, err = translate(x["part"], x["words"])
        # a level part comes back as its level, the grammar's whole part as the server keeps it
        rows.append({**x, "got": cond, "said": said, "gap": gap, "s": s, "error": err})
    q = os.path.join(os.environ["NEXUS_JOURNAL_DIR"], "judge-in.json")
    with open(q, "w", encoding="utf-8") as f:
        json.dump(
            {
                "items": [
                    {k: r[k] for k in ("id", "part", "expected", "got")} for r in rows
                ],
                "dir": os.path.join(os.environ["NEXUS_JOURNAL_DIR"], "world"),
            },
            f,
        )
    p = subprocess.run(
        ["node", "--no-warnings", os.path.join(HERE, "translation-judge.js"), q],
        capture_output=True,
        text=True,
        timeout=1800,
    )
    if p.returncode != 0:
        raise SystemExit(p.stderr[-500:])
    verdicts = {v["id"]: v for v in json.loads(p.stdout)}
    for r in rows:
        r["same"], r["why"] = verdicts[r["id"]]["same"], verdicts[r["id"]]["why"]
    score = sum(r["same"] for r in rows)
    report = {
        "claude": claude_runner.CLAUDE_CMD,
        "score": f"{score} of {len(rows)}",
        "items": rows,
    }
    with open(out, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=1, ensure_ascii=False)
    print(
        json.dumps(
            {
                "score": report["score"],
                "misses": [(r["id"], r["why"]) for r in rows if not r["same"]],
            }
        )
    )


if __name__ == "__main__":
    main()

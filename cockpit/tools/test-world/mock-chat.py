"""The test world's mock chat (PLAN.md Chapter 15, part 4): a stand-in for Claude, started by server/claude_runner.py
when NEXUS_CLAUDE_CMD points here. It reads the prompt on its standard input and answers as the call's mode says.

The mode of each call:
  NEXUS_MOCK_CHAT_SCRIPT  a JSON file {"modes": [...]}: the calls take its modes in order, one each (the count is kept in
                          the file beside it, <script>.n), and the last mode repeats
  NEXUS_MOCK_CHAT         one mode for every call, when there is no script
  neither                 "good"

The modes:
  good         the answer the browser tests' stand-in gives (e2e/fake-claude.py), so every prompt of the platform is met
  long         a good answer followed by forty paragraphs
  slow         a good answer after NEXUS_MOCK_CHAT_SLOW seconds (20 by default)
  cut          half a good answer, then the stream stops (exit 1)
  error        an error on the error stream (exit 1)
  rate_limit   the CLI's usage limit message on its standard output (exit 1)
  false_claim  an answer with a claim about the chart that the engine can show false
  look_past    an answer that speaks of what came after the cursor
  draws        an answer that draws: the DO: lines of reviews_claude.py
  silent       nothing at all (exit 0)

Every call is logged to NEXUS_MOCK_CHAT_LOG (one JSON line: the call's number, its mode, the prompt's first line and the
answer), so a test knows what was said. No network, no Claude."""

import io
import json
import os
import runpy
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
FAKE = os.path.join(HERE, "..", "..", "e2e", "fake-claude.py")
MODES = (
    "good",
    "long",
    "slow",
    "cut",
    "error",
    "rate_limit",
    "false_claim",
    "look_past",
    "draws",
    "silent",
)


def mode_of_call():
    script = os.environ.get("NEXUS_MOCK_CHAT_SCRIPT")
    if script:
        with open(script, encoding="utf-8") as f:
            modes = json.load(f)["modes"] or ["good"]
        counter = script + ".n"
        try:
            with open(counter, encoding="utf-8") as f:
                n = int(f.read().strip() or 0)
        except (OSError, ValueError):
            n = 0
        with open(counter, "w", encoding="utf-8") as f:
            f.write(str(n + 1))
        return n + 1, modes[min(n, len(modes) - 1)]
    return 1, os.environ.get("NEXUS_MOCK_CHAT", "good")


def good(prompt):
    """What e2e/fake-claude.py answers to this prompt."""
    out, real_in, real_out = io.StringIO(), sys.stdin, sys.stdout
    sys.stdin, sys.stdout = io.StringIO(prompt), out
    try:
        runpy.run_path(FAKE, run_name="__main__")
    except SystemExit:
        pass
    finally:
        sys.stdin, sys.stdout = real_in, real_out
    return (
        out.getvalue().strip()
        or "The chart is read: nothing in it calls for a trade yet."
    )


def answer(mode, prompt):
    """(standard output, error stream, exit code) of one call."""
    if mode == "good":
        return good(prompt), "", 0
    if mode == "long":
        para = "This paragraph is here to make the answer long, as a real answer can be when it explains every level."
        return (
            good(prompt) + "\n\n" + "\n\n".join(f"{i + 1}. {para}" for i in range(40)),
            "",
            0,
        )
    if mode == "slow":
        time.sleep(float(os.environ.get("NEXUS_MOCK_CHAT_SLOW", "20")))
        return good(prompt), "", 0
    if mode == "cut":
        text = good(prompt)
        return text[: max(1, len(text) // 2)], "", 1
    if mode == "error":
        return "", "API Error: 500 the service had an internal error", 1
    if mode == "rate_limit":
        return (
            "Claude usage limit reached. Your limit will reset at 5pm (Europe/Berlin).",
            "",
            1,
        )
    if mode == "false_claim":
        return (
            (
                "The 15m chart shows a gap between 250.00 and 251.00 that price never came back into, and the Asia low "
                "was taken at 03:15."
            ),
            "",
            0,
        )
    if mode == "look_past":
        return (
            (
                "Later that day the price rallied 4 percent to the London high, so the long would have reached its target."
            ),
            "",
            0,
        )
    if mode == "draws":
        return (
            (
                "The gap under the price is where the plan starts.\n"
                "DO: box | the gap | 101.20 | 100.80 | 08:15 | 09:00\n"
                "DO: leg | the last leg | 07:00 | 99.50 | 08:00 | 101.40"
            ),
            "",
            0,
        )
    if mode == "silent":
        return "", "", 0
    return "", f"the mock chat has no mode {mode!r}", 2


def main():
    prompt = sys.stdin.read()
    n, mode = mode_of_call()
    out, err, code = answer(mode, prompt)
    log = os.environ.get("NEXUS_MOCK_CHAT_LOG")
    if log:
        with open(log, "a", encoding="utf-8") as f:
            first = next((ln for ln in prompt.splitlines() if ln.strip()), "")
            f.write(
                json.dumps({"n": n, "mode": mode, "prompt": first[:200], "answer": out})
                + "\n"
            )
    if out:
        sys.stdout.write(out)
        sys.stdout.flush()
    if err:
        sys.stderr.write(err)
    sys.exit(code)


if __name__ == "__main__":
    main()

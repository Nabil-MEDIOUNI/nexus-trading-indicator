"""A stand-in for the Claude Code executable in the tests (server and e2e). It reads the prompt from stdin.

Pre-entry prompts: FAKE_CLAUDE_MODE says take, watch, skip, review (a valid JSON answer), garbage (not JSON), bad (a wrong
decision), sleep (never answers in time), fail (exit code 3). FAKE_CLAUDE_CONFIDENCE the confidence.
Post-trade prompts ("Trade:" followed by the snapshot): FAKE_CLAUDE_POST_MODE says
  correction  a valid entry, a stop placement issue, and a correction on the first allowed condition
  normal      a normal loss, no correction
  shadow      the first same-time alternative (a variant or another setup) as the counterfactual
  badcand     a candidate id that does not exist
  extra       a valid answer plus a field that tries to move the stop
  manual      for a manual trade: outside the strategy, no correction
  missed      for a manual trade Nexus did not show: the first failed check blocked it, relax it as the correction
  badrelax    a relax: correction on a check that passed (must be refused)
  garbage     not JSON
FAKE_CLAUDE_DELAY seconds to wait first, FAKE_CLAUDE_COUNT a file that counts the calls, FAKE_CLAUDE_ARGS a file that gets the
arguments, FAKE_CLAUDE_PROMPT a file that gets the prompt."""

import json
import os
import sys
import time

prompt = sys.stdin.read()
count = os.environ.get("FAKE_CLAUDE_COUNT")
if count:
    with open(count, "a", encoding="utf-8") as f:
        f.write("x")
args = os.environ.get("FAKE_CLAUDE_ARGS")
if args:
    with open(args, "w", encoding="utf-8") as f:
        json.dump(
            {"args": sys.argv[1:], "cwd": os.getcwd(), "promptChars": len(prompt)}, f
        )
if os.environ.get("FAKE_CLAUDE_PROMPT"):
    with open(os.environ["FAKE_CLAUDE_PROMPT"], "w", encoding="utf-8") as f:
        f.write(prompt)
time.sleep(float(os.environ.get("FAKE_CLAUDE_DELAY", "0")))


def post(snap):
    mode = os.environ.get("FAKE_CLAUDE_POST_MODE", "correction")
    if mode == "garbage":
        return "The trade was fine I guess."
    manual = snap.get("source") == "manual"
    won = ((snap.get("after") or {}).get("rMultiple") or 0) > 0
    base = {
        "entryVerdict": "valid",
        "lossType": "not_a_loss" if won else "normal_loss",
        "counterfactual": "original_setup"
        if any(c["id"] == "original" for c in snap["candidates"])
        else "no_trade",
        "candidateId": None,
        "correction": "",
        "condition": "",
        "reason": "Fake review: a valid setup and a normal loss.",
        "nexusEvidence": ["1H swing with the trade"],
        "confidence": 0.7,
        "risks": ["one case"],
        "manualCompliance": "followed_strategy" if manual else None,
    }
    allowed = snap.get("allowedConditions") or []
    if mode == "correction" and allowed:
        base.update(
            entryVerdict="uncertain",
            lossType="stop_placement_issue",
            correction=f"Avoid this setup when {allowed[0]}.",
            condition=f"skip:{allowed[0]}",
            reason="Fake review: the stop sat inside a nearby low.",
        )
    elif mode == "shadow":
        alt = [c for c in snap["candidates"] if c["kind"] in ("variant", "setup")]
        if alt:
            base.update(
                counterfactual="same_time_candidate",
                candidateId=alt[0]["id"],
                reason="Fake review: the variant had room.",
            )
    elif mode == "badcand":
        base.update(
            counterfactual="same_time_candidate", candidateId="made-up-later-entry"
        )
    elif mode == "extra":
        base["stop"] = 1.23
    elif mode == "manual":
        base.update(
            lossType="rule_violation",
            manualCompliance="outside_strategy",
            reason="Fake review: no Nexus setup at that moment.",
        )
    elif mode in ("missed", "badrelax"):
        checks = ((snap.get("entry") or {}).get("nexusChecks") or {}).get(
            "checks"
        ) or []
        failed = [c["id"] for c in checks if not c["pass"]]
        passed = [c["id"] for c in checks if c["pass"]]
        relax = (snap.get("allowedRelax") or [None])[0]
        base.update(
            manualCompliance="partially_followed",
            blockingCheck=failed[0] if failed else None,
            correction="Test the trade without this check." if relax else "",
            condition=(passed[0] if mode == "badrelax" and passed else relax) or "",
            reason="Fake review: Nexus saw the sweep, one live check failed.",
        )
    return json.dumps(base)


if "\nTrade:\n" in prompt:
    print(post(json.loads(prompt.split("\nTrade:\n", 1)[1])))
    sys.exit(0)

mode = os.environ.get("FAKE_CLAUDE_MODE", "take")
if mode == "sleep":
    time.sleep(60)
elif mode == "fail":
    sys.stderr.write("something broke")
    sys.exit(3)
elif mode == "garbage":
    print("I think this looks good, go for it!")
elif mode == "bad":
    print(
        json.dumps({"decision": "buy", "confidence": 0.9, "reason": "x", "risks": []})
    )
else:
    conf = float(os.environ.get("FAKE_CLAUDE_CONFIDENCE", "0.82"))
    print(
        json.dumps(
            {
                "decision": mode,
                "confidence": conf,
                "reason": f"Fake {mode} answer.",
                "risks": ["test risk"],
            }
        )
    )

"""A stand-in for the local Claude in the browser tests (the server's NEXUS_CLAUDE_CMD): it answers at once and says whether the
prompt held the trader's words and position, so a test can check what the review page sent."""

import sys

prompt = sys.stdin.read()
print(
    "What I understood: "
    + ("you moved the position" if "entryTime" in prompt else "no position")
)
print(
    "The rule I would change: "
    + ("the sweep must take the Asia low" if "Asia low" in prompt else "none")
)
print("My question: None")
print(
    "The chart: "
    + (
        "seen with the table and the position"
        if '"nexusTable"' in prompt and "the rules' position" in prompt
        else "not sent"
    )
)
print("Conclusion: skip when the sweep is not the Asia low")

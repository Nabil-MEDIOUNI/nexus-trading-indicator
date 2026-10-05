"""A stand-in for the local Claude in the browser tests (the server's NEXUS_CLAUDE_CMD): it answers at once and says what the
prompt held, so a test can check what the Lab sent (server/lab_claude.py builds the prompt)."""

import sys

prompt = sys.stdin.read()
args = sys.argv
if "Suggest three short names" in prompt:  # names (/api/lab/trades/names)
    print("1. London Asia sweep")
    print("2. 1H FVG reclaim")
    print("3. NY AM retrace")
    sys.exit(0)
if "Suggest three different one-line reasons" in prompt:  # whys (/api/lab/trades/why)
    print("1. Swept the Asia low and closed back")
    print("2. With the 4H and 1H")
    print("3. Stop beyond the leg")
    sys.exit(0)
if "THE TRADER'S TEXT" in prompt:  # phrasing (/api/lab/phrase)
    print("Phrased: " + prompt.split("THE TRADER'S TEXT", 1)[1].strip()[:80])
    sys.exit(0)
print(
    "model "
    + args[args.index("--model") + 1]
    + ", effort "
    + args[args.index("--effort") + 1]
)
print("first answer" if "THIS IS THE FIRST ANSWER" in prompt else "a follow-up")
print("chart seen" if '"nexusTable"' in prompt else "no chart")
print("my line seen" if "horzray" in prompt else "no line")
print("old words seen" if "OLD WORDS" in prompt else "old words gone")
print(
    "picture seen" if "eyes-" in prompt and "--allowedTools" in args else "no picture"
)
print("DO: show | the entry | 0.0968 | ")
print("DO: goto | 05:00 | where it turned")
print("DO: try | 0.0950 |  | a wider stop")
print("DO: why | The sweep took the low and the 15m turned")
print("DO: remember | A tap of a session low to the tick counts as a sweep")
print("REPLY: A tap is enough; It needs a wick through")
print("CHECK: yes | Entry after the turn")
print("CHECK: no | Stop beyond the sweep")
print("Quick answers: clean sweep; 1H with the trade")

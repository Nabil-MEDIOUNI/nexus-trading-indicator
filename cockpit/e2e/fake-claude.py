"""A stand-in for the local Claude in the browser tests (the server's NEXUS_CLAUDE_CMD): it answers at once and says what the
prompt held, so a test can check what the Lab sent (server/lab_claude.py builds the prompt)."""

import sys

prompt = sys.stdin.read()
args = sys.argv
if "wait long" in prompt:  # D107: a slow answer, for the Stop test
    import time

    time.sleep(30)
if (
    "CHECK THE FLAG" in prompt
):  # a flag checked again after its fix (/api/lab/flags/check, D123)
    print("GONE: the sweep check now reads the Asia low taken at 05:00.")
    sys.exit(0)
if (
    "REDO THIS REVIEW" in prompt
):  # Claude's whole new review (/api/lab/trades/redo, D88); first: it carries the whole talk
    print("STORY: 05:00 | London took the Asia low and closed back above it")
    print("STORY: 05:30 | The 15m turned up and the rules bought")
    print("RIGHT: Real liquidity taken")
    print("RIGHT: Clean CHoCH")
    print("BETTER: Sweep too small")
    print("GRADE: A+ | The sweep and the turn as the script says")
    print("NAME: London Asia low sweep")
    print(
        "STEP: must | London takes the Asia low and closes back above it | 05:00 | session level"
    )
    print("STEP: nice | The 15m changes character up | 05:30 | structure")
    print("INVALID: The 15m closes below the Asia low")
    print(
        "SYSTEM: 05:00 | The line missed that the sweep candle closed back above the Asia low"
    )
    sys.exit(0)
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
if (
    "WRITE WHAT HAPPENED" in prompt and "slow story" in prompt
):  # a story that takes its time, for the waits' test
    import time

    time.sleep(30)
if (
    "You write the trader's side" in prompt
):  # D162: the trader's turn of the reviewer's talk
    talk = prompt.split("THE TALK SO FAR:", 1)[1]
    n = talk.count("TRADER:")
    if "(Claude says it is done)" in talk or n >= 2:
        print("FINISH")
    elif n == 0:
        print(
            "I saw London take the Asia low and the 5m turn up, so the system bought the retest. What do you see?"
        )
    else:
        print(
            "The target sat under the 15m zone, the facts say nothing more about it. My doubt is the stop, it was tight."
        )
    sys.exit(0)
if "WRITE WHAT HAPPENED" in prompt:  # the story of a trade (/api/lab/trades/story)
    print("STORY: 05:00 | The Asia low was taken and price turned up")
    print("STORY: 05:30 | The rules bought after the 15m turned")
    sys.exit(0)
if "PROPOSE THE VERDICT" in prompt:  # the verdict (/api/lab/trades/verdict)
    print("RIGHT: Real liquidity taken")
    print("RIGHT: Clean CHoCH")
    print("BETTER: Sweep too small")
    print("BETTER: Not real liquidity")
    print("BETTER: Chasing, no retracement")
    print("GRADE: A | A clean turn after a small sweep")
    print("NAME: London Asia low sweep")
    if "RAISED BY THE SYSTEM" in prompt:  # D160: a system trade's lesson
        print("CAUSE: stop | the stop sat inside the wick of the London high at 09:40")
        print("LESSON: same | 101.5 | same | past the wick")
        print("CONFIDENCE: medium | a second wick above")
    sys.exit(0)
if (
    "WRITE THE SCRIPT" in prompt
):  # the draft of a setup's script (/api/lab/trades/script)
    print("STEP: must | The level is taken in the killzone | 05:00 | session level")
    print("STEP: nice | The 1H is with the trade | | structure")
    print("VALID: Against the 4H when the 1H has turned")
    print("INVALID: The sweep closes beyond the level")
    print("ASK: Does the entry wait for the retrace?")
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
print("moved seen" if "THE TRADER MOVED THE POSITION" in prompt else "no move")
print(
    "old talk gone"
    if "the sweep took the Asia low, flag it" not in prompt
    else "old talk read"
)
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
print("CHECK: yes | Entry after the turn | 05:00")
print("CHECK: no | Stop beyond the sweep")
print("Quick answers: clean sweep; 1H with the trade")
print("SETTLED: must | The level is taken in London")
print("SETTLED: invalid | Price trades beyond the sweep before the fill")
if "flag it" in prompt:  # D100: the talk flags what the system missed
    print(
        "SYSTEM: 05:00 | The checklist read the 5m swing where this setup trades the 5m internal"
    )
if "that is all" in prompt or "Finish the talk now" in prompt:
    print("DONE: I have what the script needs.")
else:
    print("OPEN: the target")
if "draw it" in prompt:
    print("DO: box | the 0.5 zone | 0.0970 | 0.0966 | 05:00 | 05:30")
    print("DO: leg | the leg | 05:00 | 0.0975 | 05:30 | 0.0960")
    print("DO: fib | the fib of the leg | 05:00 | 0.0975 | 05:30 | 0.0960")
print(
    "my zone seen"
    if '"by":"claude"' in prompt and '"rect"' in prompt
    else "no zone of mine"
)

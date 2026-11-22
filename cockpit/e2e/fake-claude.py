"""A stand-in for the local Claude in the browser tests (the server's NEXUS_CLAUDE_CMD): it answers at once and says what the
prompt held, so a test can check what Reviews sent (server/reviews_claude.py builds the prompt)."""

import sys

prompt = sys.stdin.read()
args = sys.argv
if "wait long" in prompt:  # a slow answer, for the Stop test
    import time

    time.sleep(30)
if (
    "You are learning how this trader finds his trades" in prompt
):  # the Simulator's talk of a trade (server/simulator_talk.py)
    print(
        "Your stop sat under the sweep, where the story is wrong. What did you look at first?"
    )
    sys.exit(0)
if (
    "Write the reasons he gave" in prompt
):  # the Simulator: his reasons read from his words
    print("REASON: new: London swept the Asia low")
    print("REASON: new: The 15m gap held")
    sys.exit(0)
if "Group the trades that share" in prompt:  # the Simulator: his setups drafted
    import re

    keys = re.findall(r"^(r[0-9]+#[0-9]+):", prompt, re.M)
    print("SETUP: London sweep")
    print("CONTEXT: The 4H going up")
    print("WHERE: London")
    print("ENTRY: The 15m gap holds after the sweep")
    print("STOP: Under the sweep")
    print("TARGET: The Asia high")
    print("PASS: No sweep before 10:00")
    print("TRADES: " + " ".join(keys))
    sys.exit(0)
if (
    "You write one of this trader's setups as code" in prompt
):  # a system's rule (server/system_rules.py)
    print(
        chr(10).join(
            [
                "```js",
                "const K = require(KIT);",
                "exports.scan = ({ candles, now, since }) => {",
                "  const out = [];",
                "  for (const { t } of K.closes(candles, since, now)) {",
                "    const f = K.at(candles, t), e = f.tf['5m'];",
                "    if (!e || e.ema !== 1 || t % (30 * 60000) !== 0) continue;",
                "    const tr = K.trade({ key: t, side: 'long', t, entry: f.price, stop: f.price * 0.995, target: f.price * 1.005, facts: ['The 5m EMA channel is up'] });",
                "    if (tr) out.push(tr);",
                "  }",
                "  return out;",
                "};",
                "```",
                "SAYS: A long at a half hour close while the 5m EMA channel is up",
                "SAYS: Stop half a percent under the entry, target half a percent over",
            ]
        )
    )
    sys.exit(0)
if (
    "Say whether the trade follows the setup" in prompt
):  # the Simulator: a trade checked
    print("FOLLOWS: yes")
    print("NOTE: The entry came after the sweep, as you wrote.")
    sys.exit(0)
if (
    "CHECK THE FLAG" in prompt
):  # a flag checked again after its fix (/api/reviews/flags/check)
    print("GONE: the sweep check now reads the Asia low taken at 05:00.")
    sys.exit(0)
if (
    "REDO THIS REVIEW" in prompt
):  # Claude's whole new review (/api/reviews/trades/redo); first: it carries the whole talk
    print("STORY: 05:00 | London took the Asia low and closed back above it")
    print("STORY: 05:30 | The 15m turned up and the rules bought")
    print(
        "SYSTEM: 05:00 | The line missed that the sweep candle closed back above the Asia low"
    )
    sys.exit(0)
if "Suggest three short names" in prompt:  # names (/api/reviews/trades/names)
    print("1. London Asia sweep")
    print("2. 1H FVG reclaim")
    print("3. NY AM retrace")
    sys.exit(0)
if (
    "WRITE WHAT HAPPENED" in prompt and "slow story" in prompt
):  # a story that takes its time, for the waits' test
    import time

    time.sleep(30)
if "WRITE WHAT HAPPENED" in prompt:  # the story of a trade (/api/reviews/trades/story)
    print("STORY: 05:00 | The Asia low was taken and price turned up")
    print("STORY: 05:30 | The rules bought after the 15m turned")
    sys.exit(0)
if "THE TRADER'S TEXT" in prompt:  # phrasing (/api/reviews/phrase)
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
print("REPLY: A tap is enough; It needs a wick through")
if "flag it" in prompt:  # the talk flags what the system missed
    print(
        "SYSTEM: 05:00 | The line read the 5m swing where this setup trades the 5m internal"
    )
if "that is all" in prompt or "Finish the talk now" in prompt:
    print("DONE: I have what I need.")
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

"""A stand-in for the local Claude in the browser tests (the server's NEXUS_CLAUDE_CMD): it answers at once and says what the
prompt held, so a test can check what Reviews sent (server/reviews_claude.py builds the prompt)."""

import sys

prompt = sys.stdin.read()
args = sys.argv
if "wait long" in prompt:  # a slow answer, for the Stop test
    import time

    time.sleep(30)
if (
    "READ THE TRADE" in prompt
):  # a trade's story read into six parts (server/simulator_how.py)
    story = prompt.split("HIS STORY", 1)[1].lower()
    if "asia low" in story:
        print("context: London took the Asia low and closed back above it")
        print("point of interest: the 15m gap under the price")
        print("entry: a limit at the gap's top")
        print("stop: under the low that was taken")
        print("target: the Asia high")
        print("invalidation: a 15m close under the gap")
    else:
        print("context: the 4H trend up")
        print("point of interest: the daily level")
        print("entry: not said")
        print("stop: under the level")
        print("target: the next high")
        print("invalidation: not said")
    sys.exit(0)
if (
    "READ HIS DRAWING" in prompt
):  # an idea from his drawing (plan-additions A3): two readings fit
    import json

    seen = (
        "HIS DRAWINGS: [" in prompt
        and '"tool": "horzray"' in prompt
        and "THE FACTS AT THAT MOMENT: {" in prompt
    )
    print(
        json.dumps(
            {
                "name": "His line at the Asia low",
                "condition": [],
                "readings": [
                    {
                        "name": "London takes the Asia low, the swing up",
                        "condition": [
                            {"part": "context", "words": "London takes the Asia low"},
                            {"part": "context", "words": "the 4H swing is up"},
                        ],
                    },
                    {
                        "name": "London takes the Asia low, the swing down",
                        "condition": [
                            {"part": "context", "words": "London takes the Asia low"},
                            {"part": "context", "words": "the 4H swing is down"},
                        ],
                    },
                ],
                "why": ""
                if seen
                else "the drawing or the facts were not in the prompt",
                "expect": "",
                "drop_if": "",
                "window": {
                    "opens": "the close that takes his line",
                    "expires": "London close",
                },
                "questions": [],
            }
        )
    )
    sys.exit(0)
if "WRITE THE IDEA CARD" in prompt and "leg down" in prompt:  # a shape 2 idea (A1)
    import json

    print(
        json.dumps(
            {
                "name": "A 1H leg down",
                "condition": [
                    {
                        "part": "context",
                        "words": "the 1H swing leg is down, 4 percent or more",
                    }
                ],
                "why": "",
                "expect": "",
                "drop_if": "",
                "window": {
                    "opens": "the close of the hour that confirms the leg's low",
                    "expires": "the next leg",
                },
                "how_often": "one a leg",
                "questions": [],
            }
        )
    )
    sys.exit(0)
if "WRITE THE IDEA CARD" in prompt:  # an idea card (server/simulator_ideas.py)
    import json

    answered = "HE ANSWERED:" in prompt
    if "reverses" in prompt.split("HIS WORDS:")[-1].split("\n")[0]:
        # hindsight left in the condition, as a careless answer would: the server moves it to the outcomes (c16-s07)
        print(
            json.dumps(
                {
                    "name": "The sweep that reverses",
                    "condition": [
                        {"part": "context", "words": "London takes the Asia low"},
                        {"part": "context", "words": "the sweep reverses"},
                    ],
                    "questions": [],
                }
            )
        )
        sys.exit(0)
    if "either" in prompt.split("HIS WORDS:")[-1].split("\n")[0]:
        # words that fit two searches: two readings, none picked (c16-s08)
        print(
            json.dumps(
                {
                    "name": "London takes Asia",
                    "condition": [],
                    "readings": [
                        {
                            "name": "The Asia low",
                            "condition": [
                                {
                                    "part": "context",
                                    "words": "London takes the Asia low only",
                                }
                            ],
                        },
                        {
                            "name": "The Asia high",
                            "condition": [
                                {
                                    "part": "context",
                                    "words": "London takes the Asia high only",
                                }
                            ],
                        },
                    ],
                    "questions": [],
                }
            )
        )
        sys.exit(0)
    if "well tested" in prompt.split("HIS WORDS:")[-1].split("\n")[0]:
        # a part the engine has no fact for: its condition comes back CANNOT, named as missing (c16-s09)
        print(
            json.dumps(
                {
                    "name": "Asia low at a tested level",
                    "condition": [
                        {"part": "context", "words": "London takes the Asia low"},
                        {"part": "context", "words": "at a well tested level"},
                    ],
                    "questions": [],
                }
            )
        )
        sys.exit(0)
    print(
        json.dumps(
            {
                "name": "London takes Asia",
                "condition": [
                    {"part": "context", "words": "London takes the Asia high or low"},
                    {
                        "part": "context",
                        "words": "untouched by a 1m wick since Asia closed"
                        if answered
                        else "untouched since Asia closed",
                    },
                ],
                "why": "Stops above and below Asia are taken, and the move runs out",
                "expect": "",
                "drop_if": "",
                "window": {
                    "opens": "the close of the 1m candle that touches the level",
                    "expires": "London close",
                },
                "questions": []
                if answered
                else ["Untouched by a wick, or by a close?"],
            }
        )
    )
    sys.exit(0)
if (
    "WRITE THE CONDITION" in prompt
):  # a line's condition (server/simulator_conditions.py)
    import json
    import os
    import re

    part = re.search(r"^PART: (.*)$", prompt, re.M).group(1)
    line = re.search(r"^LINE: (.*)$", prompt, re.M).group(1).lower()
    fixed = "HIS CORRECTION" in prompt
    # "the asia high only": the second of two readings (c16-s08) reads the Asia high, every other line the Asia low
    side = "high" if "the asia high only" in line else "low"
    SW = {"tf": "5m", "fact": "taken", "where": {"key": "Asia", "side": side}}
    if "1h swing leg is down" in line:  # a shape 2 idea's leg (plan-additions A1)
        LEG = {"tf": "1h", "fact": "leg", "kind": "swing", "pivot": 10}
        print(
            json.dumps(
                {
                    "steps": [
                        {
                            "checks": [
                                {"ref": {**LEG, "field": "dir"}, "is": -1},
                                {
                                    "ref": {**LEG, "field": "size"},
                                    "op": ">=",
                                    "than": 4,
                                },
                            ]
                        }
                    ]
                }
            )
        )
    elif "well tested" in line:
        print("CANNOT: a well tested level is not a fact the engine gives")
    elif part == "context" and "london" in line:
        print(
            json.dumps(
                {
                    "steps": [
                        {
                            "checks": [
                                {"ref": {"fact": "session"}, "is": "London"},
                                {"ref": SW, "exists": True},
                            ],
                            "keep": {"swept": SW},
                        }
                    ]
                }
            )
        )
    elif part == "context":
        print(
            json.dumps(
                {
                    "steps": [
                        {
                            "checks": [
                                {"ref": {"tf": "4h", "fact": "swingBias"}, "is": 1}
                            ]
                        }
                    ]
                }
            )
        )
    elif part == "entry":
        print(
            json.dumps(
                # NEXUS_FAKE_SCOUT: a buy above the price, filled at once, for the backtest's test
                {
                    "level": {
                        "ref": {"kept": "swept", "field": "price"},
                        "pct": 0.25 if os.environ.get("NEXUS_FAKE_SCOUT") else -0.5,
                    }
                }
            )
        )
    elif part == "stop":
        print(
            json.dumps(
                {
                    "level": {
                        "ref": {"kept": "swept", "field": "price"},
                        "pct": -2 if fixed else -1,
                    }
                }
            )
        )
    elif part == "target":
        print(
            json.dumps(
                {"level": {"r": 0.5 if os.environ.get("NEXUS_FAKE_SCOUT") else 2}}
            )
        )
    else:
        print(json.dumps({"checks": [{"ref": {"fact": "session"}, "is": "Out1"}]}))
    sys.exit(0)
if (
    "READ HIS DAYS" in prompt
):  # his days read into lines, setups and families (server/simulator_how.py)
    import re

    trades = re.findall(
        r"^TRADE (p\d+) \| day \d+ \| (long|short) \| [^\n]*\ncontext: ([^\n]*)",
        prompt,
        re.M,
    )
    passes = re.findall(r"^PASS (r\d+) \|", prompt, re.M)
    named = re.findall(
        r"^SETUP (s\d+) \| [^|]+ \| (long|short) \| trades: ([^\n]*)", prompt, re.M
    )
    by = {}
    for pid, side, ctx in trades:
        by.setdefault(ctx.strip(), []).append((pid, side))
    for ctx, ts in by.items():
        print(
            "LINE context | You trade when "
            + ctx
            + " | trades: "
            + ", ".join(p for p, _ in ts)
            + " | passes: "
        )
    if passes:
        print(
            "LINE context | You pass when London never takes the Asia low | trades: | passes: "
            + ", ".join(passes)
        )
    print(
        "LINE stop | Your stop goes under the low that was taken | trades: "
        + ", ".join(p for p, _, _ in trades)
        + " | passes: "
    )
    every = ", ".join(p for p, _, _ in trades)
    print(
        "LINE entry | Your entry waits under the low that was taken | trades: "
        + every
        + " | passes: "
    )
    print(
        "LINE target | Your target is twice your risk | trades: "
        + every
        + " | passes: "
    )
    print(
        "LINE invalidation | You call it off once London is over | trades: "
        + every
        + " | passes: "
    )
    print(
        "LINE point of interest | You want a level that is well tested | trades: "
        + every
        + " | passes: "
    )
    in_setup = set(x for _, _, ts in named for x in re.findall(r"p\d+", ts))
    for ctx, ts in by.items():
        for side in ("long", "short"):
            group = [p for p, s in ts if p not in in_setup and s == side]
            if len(group) >= 3:
                print(
                    "SETUP "
                    + ", ".join(group)
                    + " | varies: the window / the time of the order"
                )
    longs = [sid for sid, side, _ in named if side == "long"]
    shorts = [sid for sid, side, _ in named if side == "short"]
    if longs and shorts:
        print(
            "FAMILY "
            + longs[0]
            + ", "
            + shorts[0]
            + " | open: side | London takes a session's extreme and closes back inside"
        )
    sys.exit(0)
if (
    "You are learning how this trader finds his trades" in prompt
):  # the Simulator's talk of a trade (server/simulator_talk.py)
    print(
        "Your stop sat under the sweep, where the story is wrong. What did you look at first?"
    )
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

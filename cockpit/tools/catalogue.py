"""The catalogue (FULL_RUN_PROMPT.md section 6, phase 3): the whole test space of the research, written before any result,
so what is tested is known in advance.

Every cell has a stable id, its words (one plain sentence) and its kind. Small parts are listed row by row. Large parts are
written as products: a list of base rows times a list of factors, with the rule that expands them and the exact count. Every
count is computed here from the enumerations, never typed in.

The kinds, in the order of the work:
  liquidity_turn  the trader's liquidity turn (section 5), all its axes, run first
  named           the trader's named families (the entry model, the London setup, strategies A to D, O1 to O8)
  level_base      the level touches of program 5.1 and 5.2, both sides
  level_geometry  every base cell times the geometries of program 5.4 (a product)
  top_down        the top down triggers (a product)
  htf_chain       the higher timeframe chain of program 5.7
  one_factor      every cell times one factor state of program 5.5 (a product)
  deeper          deeper combinations, counted by the run (the rule only)
  trader_ideas    every cell times one state of the trader's ideas of 2026-11-01 (a product, like one_factor)

The trader's additions of 2026-11-01 (FULL_RUN_PROMPT.md section 5) come after the rows of build 2, so every earlier row keeps
its id and its place: the liquidity turn on a 1m and a 4H CHoCH (parts LTX, LTAX, LTHX), the top down on a 1m CHoCH, a 1m
BOS and a 4H CHoCH, the ideas as the kind trader_ideas, and the result card's time to exit with the 36 hour rule ("card").

The codes are the builder's wherever it has them (02_common/touches.js ENTRIES, STOPS, TARGETS, SIDES and events.js
WINDOWS), so a cell id maps to builder columns.

Run: python cockpit/tools/catalogue.py [--out docs/catalogue.json]
"""

import argparse
import datetime as dt
import hashlib
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(REPO, "docs", "catalogue.json")

KINDS = [
    "liquidity_turn",
    "named",
    "level_base",
    "level_geometry",
    "top_down",
    "htf_chain",
    "one_factor",
    "deeper",
    "trader_ideas",
]
ABOUT = {
    "liquidity_turn": None,
    "named": 15,
    "level_base": 2500,
    "level_geometry": 1200000,
    "top_down": 26400,
    "htf_chain": 180,
    "one_factor": 100000000,
    "deeper": None,
    "trader_ideas": None,
}

# ---- the windows (events.js WINDOWS, the New York clock)
WINDOWS = [
    ("Asia", "Asia"),
    ("Gap", "the gap before London"),
    ("London", "London"),
    ("AfterLondon", "after London"),
    ("NYAM", "New York AM"),
    ("BeforeLunch", "before Lunch"),
    ("Lunch", "New York Lunch"),
    ("BeforePM", "before PM"),
    ("NYPM", "New York PM"),
    ("AfterPM", "after New York PM"),
]
WIN_WORDS = dict(WINDOWS)
WIN_WORDS["any"] = "any hour"
WIN_IN = {w: "In " + words for w, words in WINDOWS}
WIN_IN.update(
    {
        "AfterLondon": "In the window after London",
        "BeforeLunch": "In the window before Lunch",
        "BeforePM": "In the window before PM",
        "AfterPM": "In the window after New York PM",
        "any": "At any hour",
    }
)

# ---- the levels (program 5.1): the killzone boxes each window reads, then the daily levels
BOX_WORDS = {
    "Asia": "Asia",
    "London": "London",
    "NYAM": "New York AM",
    "Lunch": "New York Lunch",
    "NYPM": "New York PM",
}
READS = {
    "Asia": ["NYPM"],  # yesterday's New York PM
    "Gap": ["Asia"],
    "London": ["Asia"],
    "AfterLondon": ["London", "Asia"],
    "NYAM": ["London", "Asia"],
    "BeforeLunch": ["NYAM", "London", "Asia"],
    "Lunch": ["NYAM", "London", "Asia"],
    "BeforePM": ["Lunch", "NYAM", "London", "Asia"],
    "NYPM": ["Lunch", "NYAM", "London", "Asia"],
    "AfterPM": ["NYPM", "Lunch", "NYAM", "London", "Asia"],
}
DAILY = [
    ("PDH", "the previous Daily high", "high"),
    ("PDL", "the previous Daily low", "low"),
    ("P4HH", "the previous 4H high", "high"),
    ("P4HL", "the previous 4H low", "low"),
    ("PWH", "the previous Weekly high", "high"),
    ("PWL", "the previous Weekly low", "low"),
]
# the 260 other chart levels: 13 kinds, each above and below price, in each window
OTHER = [
    ("FVG15m", "the 15m FVG edge"),
    ("FVG1h", "the 1H FVG edge"),
    ("FVG4h", "the 4H FVG edge"),
    ("FVG1d", "the Daily FVG edge"),
    ("SR15m", "the 15m S/R channel edge"),
    ("SR1h", "the 1H S/R channel edge"),
    ("SR4h", "the 4H S/R channel edge"),
    ("LS15m", "the 15m Liquidity Swings level"),
    ("LS1h", "the 1H Liquidity Swings level"),
    ("LS4h", "the 4H Liquidity Swings level"),
    ("EQ5m", "the 5m equal"),
    ("EQ15m", "the 15m equal"),
    ("EQ1h", "the 1H equal"),
]
# the swing points of every timeframe: liquidity for the liquidity turn only (section 5, "all liquidity")
SWINGS = [
    ("SW5m", "5m"),
    ("SW15m", "15m"),
    ("SW1h", "1H"),
    ("SW4h", "4H"),
    ("SW1d", "Daily"),
]


def box_levels(box, yesterday=False):
    when = "yesterday's " if yesterday else "today's "
    w = BOX_WORDS[box]
    return [
        (box + "H", f"{when}{w} high", "high"),
        (box + "L", f"{when}{w} low", "low"),
    ]


def other_levels():
    out = []
    for code, words in OTHER:
        eq = code.startswith("EQ")
        hi, lo = (f"{words} highs", f"{words} lows") if eq else (words, words)
        out.append((code + "_above", f"{hi} above price", "high"))
        out.append((code + "_below", f"{lo} below price", "low"))
    return out


def window_levels(win):
    """The 112 killzone and daily levels of a window, then its 26 other chart levels: (code, words, high or low)."""
    out = []
    for box in READS[win]:
        out += box_levels(box, yesterday=(win == "Asia"))
    out += DAILY
    return out, other_levels()


def any_hour_levels():
    """The same levels touched at any hour: each distinct level once, the latest box that has ended."""
    out = []
    for box in BOX_WORDS:
        for code, _, hl in box_levels(box):
            out.append((code, f"the latest ended {BOX_WORDS[box]} {hl}", hl))
    out += DAILY
    return out + other_levels()


# ---- the geometry (program 5.4, touches.js)
SIDES = [("cont", "a continuation"), ("rev", "a reversal")]
ENTRIES = {
    "N1": "entered on the 5m close",
    "N2": "entered on the 15m close",
    "N3": "entered on the 5m close confirmed by the next 15m close",
    "N4": "entered on a limit at the level after the deciding close",
    "N5": "entered on a limit at the middle of the breakout or sweep candle",
    "N6": "entered on a limit at the FVG the move left",
    "N7": "entered on a 1m CHoCH confirming the 5m close",
    "N8": "entered on a limit at the fib 0.5 of the swing leg into the touch",
}
STOPS = {
    "P1": "the stop past the sweep's extreme or past the breakout candle",
    "P2": "the stop past the far side of the 15 minutes before the entry",
    "P3": "the stop past the last 5m swing",
    "P4": "the stop past the last 15m swing",
    "P5": "the stop past the swing leg",
    "P6": "the stop back inside the level by the sweep's depth",
}
TARGETS = {
    "G1": "the target 1.5R",
    "G2_1.2": "the target 1.2R",
    "G2_2": "the target 2R",
    "G2_2.5": "the target 2.5R",
    "G2_3": "the target 3R",
    "G3": "the target the other side of the box",
    "G4": "the target the next untouched level in the trade's direction",
    "G5": "the target the nearest liquidity in the trade's direction",
    "G6a": "the target the fib extension 0.236 beyond the swing leg",
    "G6b": "the target the fib extension 0.618 beyond the swing leg",
}
FILLS = {
    "f0": "a market at the next 1m open, a limit placed at the signal",
    "f1": "a market 1 minute later",
    "f2": "a market or a limit 2 minutes later",
    "f5": "a market 5 minutes later",
}
TOUCHES = {
    "before": "touched before the window opens",
    "within": "touched inside the window",
    "after": "touched after the window ended untouched",
}
STOPS_OF_SIDE = {"cont": list(STOPS), "rev": [s for s in STOPS if s != "P6"]}

# ---- the liquidity turn (section 5)
LT_WINDOWS = {  # the windows of the trader's version and the sessions each reads
    "London": ["Asia"],
    "NYAM": ["London", "Asia"],
    "NYPM": ["NYAM", "London", "Asia"],
}
LT_TAKES = {
    "before": "is taken before the window opens",
    "inside": "is taken inside the window",
    "any": "is taken at any hour",
}
LT_ENTRIES = {
    "E1": "entered on a limit at the retest of the level the CHoCH broke",
    "E2": "entered on a limit at the middle of the CHoCH candle",
    "E3": "entered on a limit at the 0.5 of the CHoCH leg",
    "E4": "entered at the CHoCH close",
}
LT_TRADES = {
    "T1": "one trade per take",
    "T2": "a second trade on a second CHoCH against the same take after the first lost",
}
LT_WAITS = {
    "W1": "the come back awaited until the next window opens",
    "W2": "the come back awaited until price reaches where the 1.5R target would be",
}
LT_STOPS = {"turn": STOPS_OF_SIDE["rev"], "twin": STOPS_OF_SIDE["cont"]}
BIAS_TFS = ["1D", "4H", "1H", "15m"]
BIAS_TF_WORDS = {"1D": "Daily", "4H": "4H", "1H": "1H", "15m": "15m"}
BIAS_METHODS = {
    "swing": "swing structure",
    "internal": "internal structure",
    "ema": "EMA channel",
    "break": "last high or low broken",
}


def bias_readings():
    """Every reading of the bias, as an axis of the liquidity turn: (code, words)."""
    out = [("none", "with no bias condition")]
    for m in ("swing", "internal", "ema"):
        for tf in BIAS_TFS:
            for st in ("with", "against", "mixed"):
                out.append(
                    (
                        f"{m}.{tf}.{st}",
                        f"with the {BIAS_TF_WORDS[tf]} {BIAS_METHODS[m]} {st}"
                        + ("" if st == "mixed" else " the trade"),
                    )
                )
    for tf in BIAS_TFS:
        for st in ("with", "against"):
            out.append(
                (
                    f"break.{tf}.{st}",
                    f"with the {BIAS_TF_WORDS[tf]} {BIAS_METHODS['break']} {st} the trade",
                )
            )
    for code, words in (
        ("prevday", "previous day's direction"),
        ("prevsession", "previous session's direction"),
    ):
        for st in ("with", "against"):
            out.append((f"{code}.{st}", f"with the {words} {st} the trade"))
    for m in BIAS_METHODS:
        for k in range(4):
            out.append(
                (
                    f"count.{m}.{k}of3",
                    f"with exactly {k} of the Daily, 4H and 1H {BIAS_METHODS[m]} with the trade",
                )
            )
    return out


# the trigger timeframes added by the trader on 2026-11-01 (FULL_RUN_PROMPT.md section 5, point 1): new rows after the
# existing ones, under their own parts, so every row of build 2 keeps its id and its place
ADDED_TFS = ("1m", "4h")
ADDED_PART = {"LT": "LTX", "LTA": "LTAX", "LTH": "LTHX"}
ADDED_TF_WORDS = {"1m": "1m", "4h": "4H"}


def lt_rows(tfs=("15m", "5m"), lth_tfs=("1h",), added=False):
    """The listed rows of the liquidity turn: window, level, take, CHoCH timeframe, side. The other axes are a product.

    With added=True: the rows of the CHoCH timeframes added on 2026-11-01 (pass tfs and lth_tfs ADDED_TFS), under the parts
    LTX, LTAX and LTHX, each row marked with its base part and the day it was added."""
    rows = []

    def add(part, win, code, words, hl, take, tf):
        tfw = ADDED_TF_WORDS[tf] if added else tf
        for side in ("short", "long"):
            play = "turn" if (hl == "high") == (side == "short") else "twin"
            how = (
                f"the first closed {tfw} CHoCH against the take turns it"
                if play == "turn"
                else f"the take holds and the first closed {tfw} CHoCH with the take carries it on"
            )
            row = {
                "id": f"{ADDED_PART[part] if added else part}|{win}|{code}|{take}|{tf}|{side}",
                "kind": "liquidity_turn",
                "part": ADDED_PART[part] if added else part,
                "window": win,
                "level": code,
                "take": take,
                "choch": tf,
                "side": side,
                "play": play,
                "words": f"{WIN_IN[win]}, {words} {LT_TAKES[take]}, {how}, and the trade goes {side}.",
            }
            if added:
                row["base_part"] = part
                row["added"] = "2026-11-01"
            rows.append(row)

    # the trader's version: London, New York AM, New York PM and any hour, the sessions each reads
    for win, sessions in LT_WINDOWS.items():
        levels = []
        for s in sessions:
            levels += box_levels(s)
        levels += DAILY[:2]
        levels += [
            ("AnyH", "any high the window reads", "high"),
            ("AnyL", "any low the window reads", "low"),
        ]
        for code, words, hl in levels:
            for take in ("before", "inside"):
                for tf in tfs:
                    add("LT", win, code, words, hl, take, tf)
    any_levels = []
    for box in BOX_WORDS:
        for code, _, hl in box_levels(box):
            any_levels.append(
                (code, f"the {BOX_WORDS[box]} {hl} of the last 24 hours", hl)
            )
    any_levels += DAILY[:2]
    any_levels += [
        ("AnyH", "any of these highs", "high"),
        ("AnyL", "any of these lows", "low"),
    ]
    for code, words, hl in any_levels:
        for tf in tfs:
            add("LT", "any", code, words, hl, "any", tf)
    taken = {(r["window"], r["level"]) for r in rows}

    # all liquidity: every level of the 372, the swing points of every timeframe, each window, before or inside
    for win, _ in WINDOWS:
        kz, other = window_levels(win)
        swings = []
        for code, tfw in SWINGS:
            swings.append((code + "_high", f"the last {tfw} swing high", "high"))
            swings.append((code + "_low", f"the last {tfw} swing low", "low"))
        for code, words, hl in kz + other + swings:
            if (win, code) in taken:
                continue  # already a cell of the trader's version
            for take in ("before", "inside"):
                for tf in tfs:
                    add("LTA", win, code, words, hl, take, tf)

    # the higher timeframe version: a 1H or 4H level taken, a 1H CHoCH (added: a 1m or a 4H CHoCH, on every one of the 20)
    htf = []
    for tf, tfw in (("1h", "1H"), ("4h", "4H")):
        htf += [
            (f"SW{tf}_high", f"the last {tfw} swing high", "high"),
            (f"SW{tf}_low", f"the last {tfw} swing low", "low"),
            (f"P{tfw}H", f"the previous {tfw} high", "high"),
            (f"P{tfw}L", f"the previous {tfw} low", "low"),
            (f"FVG{tf}_above", f"the {tfw} FVG edge above price", "high"),
            (f"FVG{tf}_below", f"the {tfw} FVG edge below price", "low"),
            (f"SR{tf}_above", f"the {tfw} S/R channel edge above price", "high"),
            (f"SR{tf}_below", f"the {tfw} S/R channel edge below price", "low"),
            (f"LS{tf}_above", f"the {tfw} Liquidity Swings level above price", "high"),
            (f"LS{tf}_below", f"the {tfw} Liquidity Swings level below price", "low"),
        ]
    for code, words, hl in htf:
        for tf in lth_tfs:
            add("LTH", "any", code, words, hl, "any", tf)
    return rows


# ---- the named families (section 5)
NAMED = [
    (
        "EM0812",
        "The entry model of 2026-08-12: the Daily, 4H and 1H swing set the direction locked at the killzone's open, "
        "a closed 5m CHoCH or BOS with the bias fires in London, New York AM or New York PM while the 5m EMA is not neutral.",
    ),
    (
        "LONDON",
        "The London setup of engine/killzone-setups.js: London sweeps the Asia high or low and the trade is taken back the other way.",
    ),
    ("A", "Strategy A: a sweep, then the continuation."),
    ("B", "Strategy B: a 1H continuation from a zone."),
    ("C", "Strategy C: the higher timeframe CHoCH retracement."),
    ("D", "Strategy D: a flip after the setup is invalidated."),
    (
        "O1",
        "Observation O1: the Asia high broken with a bullish bias, London carries on.",
    ),
    ("O2", "Observation O2: London sweeps the Asia low, a 5m CHoCH, a reversal."),
    ("O3", "Observation O3: a clean 4H CHoCH, the 1H sweeps a clean swing, the A+."),
    (
        "O4",
        "Observation O4: London sweeps its high, a 15m CHoCH, the first New York AM candles confirm.",
    ),
    ("O5", "Observation O5: the 1H swing carries to the nearest 4H point of interest."),
    ("O6", "Observation O6: after a 4H CHoCH, the retrace into the follow through."),
    (
        "O7",
        "Observation O7: the Asia low swept in London, a 15m CHoCH, entry at the retest.",
    ),
    (
        "O8",
        "Observation O8: the 4H and 1H swing aligned, the fib 0.5 timed at the New York AM open.",
    ),
]

# ---- the top down trades
TD_TRIGGERS = {
    "CHoCH5m": "a closed 5m CHoCH",
    "BOS5m": "a closed 5m BOS",
    "CHoCH15m": "a closed 15m CHoCH",
    "BOS15m": "a closed 15m BOS",
    "SWB1h": "a 1H swing break",
    "SWB4h": "a 4H swing break",
}
# the triggers added by the trader on 2026-11-01: rows after the existing top down rows
TD_ADDED = {
    "CHoCH1m": "a closed 1m CHoCH",
    "BOS1m": "a closed 1m BOS",
    "CHoCH4h": "a closed 4H CHoCH",
}
TD_ENTRIES = {
    "close": "entered at the close",
    "half": "entered on a limit at the leg's 0.5",
    "fvg": "entered on a limit at the leg's FVG",
    "ema": "entered on a limit at the EMA channel",
    "zone": "entered on a limit at the zone it runs into",
}
TD_STOPS = {
    "P3": "the stop past the last 5m swing",
    "P4": "the stop past the last 15m swing",
    "P1h": "the stop past the last 1H swing",
    "P2": "the stop past the far side of the 15 minutes before the entry",
}

# ---- the higher timeframe chain (program 5.7)
HC_ZONES = {"SR1h": "1H", "SR4h": "4H", "SR1d": "Daily"}
HC_CHOCH = {"1h": "1H", "4h": "4H"}
HC_ENTRIES = {
    "half": "a limit at the leg's fib 0.5",
    "fvg": "a limit at the leg's FVG",
    "both": "a limit where the fib 0.5 and the leg's FVG meet",
}


# ---- the factor states (program 5.5): 28 factors, each state one condition
def factor_states():
    """(code, step, words) for every state of the 28 factors of program 5.5."""
    out = []

    def add(step, code, words):
        out.append((code, step, words))

    tfs5 = [
        ("1W", "Weekly"),
        ("1D", "Daily"),
        ("4H", "4H"),
        ("1H", "1H"),
        ("15m", "15m"),
    ]
    for fc, name in (
        ("F01", "swing structure"),
        ("F02", "internal structure"),
        ("F03", "EMA channel"),
    ):
        for tf, tfw in tfs5:
            for st in ("with", "against", "mixed"):
                tail = "mixed" if st == "mixed" else f"{st} the trade"
                add("Bias", f"{fc}.{tf}.{st}", f"the {tfw} {name} {tail}")
    for k in range(5):
        add(
            "Bias",
            f"F04.{k}",
            f"{k} of the Daily, 4H, 1H and 15m swing agree with the trade",
        )
    for tf in ("4H", "1H"):
        for st in ("agree", "disagree"):
            add("Bias", f"F05.{tf}.{st}", f"the {tf} swing and internal structure {st}")
    for fc, rng in (("F06", "yesterday's range"), ("F07", "today's range so far")):
        for st, w in (
            ("below", "below"),
            ("lowerhalf", "in the lower half of"),
            ("upperhalf", "in the upper half of"),
            ("above", "above"),
        ):
            add("Location", f"{fc}.{st}", f"price {w} {rng}")
    for st in ("discount", "premium"):
        add("Location", f"F08.{st}", f"price in the box's {st} with the bias")
    for lv, lw in (("PD", "Daily"), ("P4H", "4H"), ("PW", "Weekly")):
        for st, w in (
            ("near1", "nearest band"),
            ("near2", "middle band"),
            ("near3", "far band"),
        ):
            add(
                "Location",
                f"F09.{lv}.{st}",
                f"the previous {lw} level near, in the {w}",
            )
        add("Location", f"F09.{lv}.far", f"the previous {lw} level far")
    places = (
        ("at", "at the level"),
        ("between", "between the level and the target"),
        ("none", "none"),
    )
    for tf, tfw in (("15m", "15m"), ("1H", "1H"), ("4H", "4H"), ("1D", "Daily")):
        for st, w in places:
            add("Location", f"F10.{tf}.{st}", f"a {tfw} FVG {w}")
    for tf in ("15m", "1H", "4H"):
        for st, w in places:
            add("Location", f"F11.{tf}.{st}", f"a {tf} S/R channel {w}")
    for tf, tfw in (("1H", "1H"), ("4H", "4H"), ("1D", "Daily")):
        for st, w in (("reached", "reached"), ("notreached", "not reached")):
            add("Location", f"F12.{tf}.{st}", f"a {tfw} S/R channel with the trade {w}")
    for tf in ("15m", "1H", "4H"):
        for st, w in places:
            add("Location", f"F13.{tf}.{st}", f"a {tf} Liquidity Swings level {w}")
        for st in ("high", "low"):
            add(
                "Location",
                f"F13.{tf}.vol{st}",
                f"the {tf} Liquidity Swings zone volume {st}",
            )
    for st, w in (("at", "at the level"), ("none", "none")):
        add("Location", f"F14.{st}", f"equal highs or lows {w}")
    for d in ("with", "against"):
        for st, w in (("d1", "near"), ("d2", "middle"), ("d3", "far")):
            add(
                "Location",
                f"F15.{d}.{st}",
                f"the nearest untouched level {d} the bias {w}",
            )
    for st, w in (
        ("u15", "under 15 minutes"),
        ("15to60", "15 to 60 minutes"),
        ("o60", "over 60 minutes"),
        ("yday", "born yesterday"),
    ):
        add("Location", f"F16.{st}", f"the level's age {w}")
    for st, w in (
        ("first30", "the first 30 minutes"),
        ("middle", "the middle"),
        ("last10", "the last 10 minutes"),
    ):
        add("Time", f"F17.{st}", f"in {w} of the window")
    for st, w in (
        ("one", "took one side"),
        ("both", "took both sides"),
        ("neither", "took neither side"),
        ("cont", "continued"),
        ("rev", "reversed"),
    ):
        add("Time", f"F18.{st}", f"the ended killzone before {w}")
    for st, w in (
        ("none", "none"),
        ("with", "with the bias"),
        ("against", "against the bias"),
    ):
        add(
            "Time", f"F19.{st}", f"a level taken in the window just before the open {w}"
        )
    for st, w in (("0", "0"), ("1", "1"), ("2plus", "2 or more")):
        add("Time", f"F20.{st}", f"whipsaws today so far {w}")
    for st, w in (("sat", "a Saturday"), ("sun", "a Sunday"), ("weekday", "a weekday")):
        add("Time", f"F21.{st}", f"on {w}")
    for st, w in (("cont", "a continuation"), ("rev", "a reversal"), ("none", "none")):
        add("Time", f"F22.{st}", f"the last take today {w}")
    for st, w in (("0", "0"), ("1", "1"), ("2plus", "2 or more")):
        add("Approach", f"F23.{st}", f"levels taken on the way to the touch {w}")
    for st, w in (("yes", "left"), ("no", "did not leave")):
        add("Approach", f"F24.{st}", f"the move into the level {w} an FVG")
    for st in ("tight", "normal", "wide"):
        add("Approach", f"F25.{st}", f"the box's range {st} against its last 20 days")
    for st, w in (("inside", "inside"), ("up", "broken up"), ("down", "broken down")):
        add("Approach", f"F26.{st}", f"the killzone's opening range so far {w}")
    for st in ("high", "normal"):
        add(
            "Approach",
            f"F27.{st}",
            f"the touch candle's volume {st} against its average",
        )
    for st, w in (
        ("above70", "above 70"),
        ("below30", "below 30"),
        ("between", "between 30 and 70"),
    ):
        add("Approach", f"F28.{st}", f"the 15m RSI {w}")
    for st, w in (("divwith", "with"), ("divagainst", "against"), ("divnone", "none")):
        add("Approach", f"F28.{st}", f"the 15m RSI divergence {w}")
    return out


# ---- the trader's ideas of 2026-11-01 (FULL_RUN_PROMPT.md section 5, point 3): one factor per reading, fixed states
APPROVAL = (
    "The trader's approval of 2026-11-01 covers it: program.md 5.5's line \"a factor the data proposes joins only with "
    "the trader's approval\" no longer waits (rules.md 2026-11-01 15:40)."
)
ALL_OF = ["liquidity_turn", "named", "level_geometry", "top_down", "htf_chain"]
TAKE_OF = ["liquidity_turn", "level_geometry"]
TURN_OF = ["liquidity_turn", "top_down"]
ATR15 = "the 15m 14 ATR at the last 15m candle closed at or before the take"
IDEAS = [
    {
        "code": "I01",
        "idea": "SMT divergence",
        "applies": TAKE_OF,
        "reads": (
            "The reference coin (BTC, or ETH when the coin is BTC) and its own level of the same code, in the same window "
            "on the same New York day, its first 1m touch as engine/level-ledger.js reads it."
        ),
        "known": "A touch of the reference coin counts only when it is at or before the signal candle close.",
        "not_judged": "",
        "states": [
            (
                "ref_first",
                "the reference coin took its matching level first or in the same minute",
            ),
            (
                "ref_later",
                "the reference coin took its matching level after this coin did, by the signal candle close",
            ),
            (
                "ref_not",
                "the reference coin has not taken its matching level by the signal candle close, a divergence",
            ),
            (
                "unknown",
                "the reference coin has no candle at the take or no such level",
            ),
        ],
    },
    {
        "code": "I02",
        "idea": "the market wide take",
        "applies": TAKE_OF,
        "reads": (
            "The other coins with candles that New York day, each one's first 1m touch of its own level of the same code "
            "in the same window, within 15 minutes before or after this coin's take."
        ),
        "known": "A touch of another coin counts only when it is at or before the signal candle close.",
        "not_judged": "A set with fewer than 9 coins cannot hold the state most, the final exam holds 9 at most.",
        "states": [
            ("alone", "no other coin took its same level within 15 minutes"),
            ("few", "1 to 3 other coins took their same level within 15 minutes"),
            ("many", "4 to 7 other coins took their same level within 15 minutes"),
            ("most", "8 or more other coins took their same level within 15 minutes"),
        ],
    },
    {
        "code": "I03a",
        "idea": "BTC's state for the other coins",
        "applies": ALL_OF,
        "reads": (
            "BTC's master row closed at or before the coin's signal candle close: its Daily, 4H and 1H swing structure, "
            "each counted with the trade when it points the trade's way (up for a long, down for a short), mixed never with."
        ),
        "known": "BTC's row closed at or before the signal candle close.",
        "not_judged": "",
        "states": [
            ("3", "all three of BTC's Daily, 4H and 1H swing point the trade's way"),
            ("2", "two of BTC's Daily, 4H and 1H swing point the trade's way"),
            ("1", "one of BTC's Daily, 4H and 1H swing points the trade's way"),
            ("0", "none of BTC's Daily, 4H and 1H swing points the trade's way"),
            ("self", "the coin is BTC itself"),
            ("unknown", "BTC has no closed row at that moment"),
        ],
    },
    {
        "code": "I03b",
        "idea": "BTC's state for the other coins",
        "applies": ALL_OF,
        "reads": (
            "BTC's last closed 15m CHoCH (engine/market.js internal structure, as the liquidity turn reads it) closed at or "
            "before the coin's signal candle close, its direction and its age."
        ),
        "known": "BTC's CHoCH closed at or before the signal candle close.",
        "not_judged": "",
        "states": [
            (
                "with_recent",
                "BTC's last 15m CHoCH points the trade's way and closed within the last 60 minutes",
            ),
            (
                "with_old",
                "BTC's last 15m CHoCH points the trade's way and closed more than 60 minutes ago",
            ),
            (
                "against_recent",
                "BTC's last 15m CHoCH points against the trade and closed within the last 60 minutes",
            ),
            (
                "against_old",
                "BTC's last 15m CHoCH points against the trade and closed more than 60 minutes ago",
            ),
            ("self", "the coin is BTC itself"),
            (
                "unknown",
                "BTC has no 15m CHoCH in the last 7 days or no candles at that moment",
            ),
        ],
    },
    {
        "code": "I04",
        "idea": "opening prices",
        "applies": ALL_OF,
        "reads": (
            "The signal candle close against five opens: the New York midnight open (the 1m open at 00:00 New York), the "
            "Daily, Weekly and Monthly candle's open as the Cockpit builds them, and the open of the latest killzone that "
            "has opened (its first 1m open). The states are checked in the order written, the first that holds is the state."
        ),
        "known": "Every open is in the past at the signal candle close.",
        "not_judged": "",
        "states": [
            (
                "near_midnight",
                "the signal candle closes within half the 15m 14 ATR of the New York midnight open",
            ),
            ("all5", "the trade buys under (sells over) all five opens"),
            (
                "three_four",
                "the trade buys under (sells over) 3 or 4 of the five opens",
            ),
            ("one_two", "the trade buys under (sells over) 1 or 2 of the five opens"),
            ("none", "the trade buys over (sells under) all five opens"),
        ],
    },
    {
        "code": "I05a",
        "idea": "the take itself",
        "applies": TAKE_OF,
        "reads": "The 5m candles from the take (the level's first 1m touch) to the signal candle close.",
        "known": "Only candles closed by the signal candle close.",
        "not_judged": "",
        "states": [
            ("wick", "only wicks went beyond the level, no 5m candle closed beyond it"),
            (
                "closed_back",
                "a 5m candle closed beyond the level and the signal candle closes back on its first side",
            ),
            (
                "closed_held",
                "a 5m candle closed beyond the level and the signal candle still closes beyond it",
            ),
        ],
    },
    {
        "code": "I05b",
        "idea": "the take itself",
        "applies": TAKE_OF,
        "reads": f"The furthest 1m extreme beyond the level from the take to the signal candle close, in {ATR15}.",
        "known": "Only 1m candles closed by the signal candle close.",
        "not_judged": "",
        "states": [
            ("u0.25", "the take went under 0.25 ATR beyond the level"),
            ("0.25to0.5", "the take went 0.25 to under 0.5 ATR beyond the level"),
            ("0.5to1", "the take went 0.5 to under 1 ATR beyond the level"),
            ("o1", "the take went 1 ATR or more beyond the level"),
        ],
    },
    {
        "code": "I05c",
        "idea": "the take itself",
        "applies": ["liquidity_turn"],
        "reads": "The minutes from the take (the level's first 1m touch) to the CHoCH candle's close.",
        "known": "The CHoCH candle's close is the signal candle close.",
        "not_judged": "",
        "states": [
            ("u15", "the CHoCH closed under 15 minutes after the take"),
            ("15to60", "the CHoCH closed 15 to under 60 minutes after the take"),
            ("60to240", "the CHoCH closed 60 to under 240 minutes after the take"),
            ("o240", "the CHoCH closed 240 minutes or more after the take"),
        ],
    },
    {
        "code": "I06a",
        "idea": "the turn's strength",
        "applies": TURN_OF,
        "reads": (
            "The trigger candle's body (the CHoCH candle of the liquidity turn, the trigger candle of the top down), its "
            "close minus its open in size, against the 14 ATR of its own timeframe at its close."
        ),
        "known": "The trigger candle is the signal candle.",
        "not_judged": "",
        "states": [
            ("u0.5", "the trigger candle's body is under 0.5 ATR"),
            ("0.5to1", "the trigger candle's body is 0.5 to under 1 ATR"),
            ("1to1.5", "the trigger candle's body is 1 to under 1.5 ATR"),
            ("o1.5", "the trigger candle's body is 1.5 ATR or more"),
        ],
    },
    {
        "code": "I06b",
        "idea": "the turn's strength",
        "applies": TURN_OF,
        "reads": (
            "The leg from the extreme before the trigger (the swept extreme of the liquidity turn, the leg's origin of the "
            "top down) to the trigger candle's close, and the FVGs of the trigger's timeframe it left (the Cockpit's FVG, "
            "a strong middle candle with a gap of 0.1 percent or more)."
        ),
        "known": "An FVG is known when its third candle closes, at or before the signal candle close.",
        "not_judged": "",
        "states": [
            ("yes", "the leg into the trigger left an FVG"),
            ("no", "the leg into the trigger left no FVG"),
        ],
    },
    {
        "code": "I07",
        "idea": "room to run",
        "applies": ALL_OF,
        "reads": (
            "The nearest untaken level beyond the entry the trade's way, among the catalogue's 372 levels and the swing "
            "points of 5m to Daily, unused by engine/level-ledger.js at the signal candle close, its distance from the "
            "entry in R of the cell's own stop. The entry is the limit price of a limit, the signal candle close for a "
            "market entry."
        ),
        "known": "The ledger's state, the limit and the stop are all set at the signal candle close.",
        "not_judged": "",
        "states": [
            (
                "u0.5",
                "the next untaken level the trade's way sits under 0.5R from the entry",
            ),
            (
                "0.5to1",
                "the next untaken level the trade's way sits 0.5 to under 1R from the entry",
            ),
            (
                "1to1.5",
                "the next untaken level the trade's way sits 1 to under 1.5R from the entry",
            ),
            (
                "1.5to2",
                "the next untaken level the trade's way sits 1.5 to under 2R from the entry",
            ),
            (
                "2to3",
                "the next untaken level the trade's way sits 2 to under 3R from the entry",
            ),
            (
                "o3",
                "the next untaken level the trade's way sits 3R or more from the entry",
            ),
            ("none", "no untaken level lies the trade's way"),
        ],
    },
    {
        "code": "I08a",
        "idea": "the volatility regime",
        "applies": ALL_OF,
        "reads": (
            "The Daily 14 ATR at the last closed Daily candle against the mean of that ATR over the 30 closed Daily "
            "candles before it, read from candles before the set's start too."
        ),
        "known": "Only closed Daily candles.",
        "not_judged": "",
        "states": [
            ("low", "the Daily ATR is under 0.8 times its last 30 days"),
            ("normal", "the Daily ATR is 0.8 to 1.2 times its last 30 days"),
            ("high", "the Daily ATR is over 1.2 times its last 30 days"),
        ],
    },
    {
        "code": "I08b",
        "idea": "the volatility regime",
        "applies": ALL_OF,
        "reads": (
            "The 4H 14 ATR at the last closed 4H candle against the mean of that ATR over the 180 closed 4H candles "
            "(30 days) before it, read from candles before the set's start too."
        ),
        "known": "Only closed 4H candles.",
        "not_judged": "",
        "states": [
            ("low", "the 4H ATR is under 0.8 times its last 30 days"),
            ("normal", "the 4H ATR is 0.8 to 1.2 times its last 30 days"),
            ("high", "the 4H ATR is over 1.2 times its last 30 days"),
        ],
    },
    {
        "code": "I08c",
        "idea": "the volatility regime",
        "applies": ALL_OF,
        "reads": "The range (high minus low) of the last Asia box that has ended against the mean of the 20 Asia boxes before it.",
        "known": "Only an Asia box that has ended.",
        "not_judged": "",
        "states": [
            ("tight", "the last Asia range is under 0.7 times its last 20 days"),
            ("normal", "the last Asia range is 0.7 to 1.3 times its last 20 days"),
            ("wide", "the last Asia range is over 1.3 times its last 20 days"),
        ],
    },
    {
        "code": "I09a",
        "idea": "the week and the day",
        "applies": ALL_OF,
        "reads": (
            "The catalogue's PWH and PWL (the previous Weekly high and low) as engine/level-ledger.js reads them, used "
            "since the week's candle opened."
        ),
        "known": "Only touches before the signal candle close.",
        "not_judged": "",
        "states": [
            ("none", "neither the previous week's high nor its low is taken this week"),
            ("high", "only the previous week's high is taken this week"),
            ("low", "only the previous week's low is taken this week"),
            ("both", "both the previous week's high and its low are taken this week"),
        ],
    },
    {
        "code": "I09b",
        "idea": "the week and the day",
        "applies": ALL_OF,
        "reads": (
            "The catalogue's PDH and PDL (the previous Daily high and low) as engine/level-ledger.js reads them, used "
            "since the day's candle opened."
        ),
        "known": "Only touches before the signal candle close.",
        "not_judged": "",
        "states": [
            ("none", "neither the previous day's high nor its low is taken today"),
            ("high", "only the previous day's high is taken today"),
            ("low", "only the previous day's low is taken today"),
            ("both", "both the previous day's high and its low are taken today"),
        ],
    },
    {
        "code": "I09c",
        "idea": "the week and the day",
        "applies": ALL_OF,
        "reads": "The New York day of the signal candle close.",
        "known": "The clock at the signal candle close.",
        "not_judged": "",
        "states": [
            ("mon", "on a Monday"),
            ("tue", "on a Tuesday"),
            ("wed", "on a Wednesday"),
            ("thu", "on a Thursday"),
            ("fri", "on a Friday"),
            ("sat", "on a Saturday"),
            ("sun", "on a Sunday"),
        ],
    },
    {
        "code": "I09d",
        "idea": "the week and the day",
        "applies": ALL_OF,
        "reads": (
            "The closed Daily candles in a row, ending with the last closed one, that closed the same way (close over open "
            "up, close under open down), counted with the trade (up for a long, down for a short) or against it."
        ),
        "known": "Only closed Daily candles.",
        "not_judged": "",
        "states": [
            (
                "with1",
                "the last closed Daily closed the trade's way, the one before it did not",
            ),
            ("with2", "the last 2 closed Daily candles closed the trade's way, not 3"),
            (
                "with3plus",
                "the last 3 or more closed Daily candles closed the trade's way",
            ),
            (
                "against1",
                "the last closed Daily closed against the trade, the one before it did not",
            ),
            (
                "against2",
                "the last 2 closed Daily candles closed against the trade, not 3",
            ),
            (
                "against3plus",
                "the last 3 or more closed Daily candles closed against the trade",
            ),
            ("flat", "the last closed Daily closed at its open"),
        ],
    },
    {
        "code": "I10",
        "idea": "round numbers",
        "applies": TAKE_OF,
        "reads": (
            "The round step of the coin: 10 to the power of (the whole part of log10 of the signal candle close, minus 1), "
            "so 1,000 on BTC at 60,000, 100 on ETH at 3,000 and 0.01 on a coin at 0.50. A price is near a round number "
            "when it lies within 5 percent of one step of a multiple of the step. "
            "The level taken, and the cell's target price set at the signal (from the signal candle close for a market "
            "entry)."
        ),
        "known": "The level, the step and the target are set at the signal candle close.",
        "not_judged": "",
        "states": [
            ("take", "the level taken is near a round number, the target is not"),
            ("target", "the target is near a round number, the level taken is not"),
            ("both", "the level taken and the target are both near a round number"),
            (
                "neither",
                "neither the level taken nor the target is near a round number",
            ),
        ],
    },
    {
        "code": "I11",
        "idea": "the perpetual's premium",
        "applies": ALL_OF,
        "reads": (
            "The perpetual's 1m close against the spot 1m close of the same coin, in percent of the spot, at the minute of "
            "the take (the liquidity turn and the level geometry) or of the signal candle close (every other kind), from "
            "the perpetual candles read only. Read with care where the perpetual's own levels differ from spot's."
        ),
        "known": "The take's minute is at or before the signal candle close.",
        "not_judged": (
            "Read on the learning years only (the perpetual candles of 2022 to 2026). The validation and the final exam "
            "hold no perpetual candles and are written not judged."
        ),
        "states": [
            ("below_far", "the perpetual sits more than 0.15 percent under spot"),
            ("below", "the perpetual sits 0.05 to 0.15 percent under spot"),
            ("flat", "the perpetual sits within 0.05 percent of spot"),
            ("above", "the perpetual sits 0.05 to 0.15 percent over spot"),
            ("above_far", "the perpetual sits more than 0.15 percent over spot"),
            ("unknown", "the perpetual has no candle for the coin at that minute"),
        ],
    },
]
NOT_JUDGED = (
    "A state with too few days on a set (under the 80 distinct days of the screen) is written not judged on that set and "
    "kept for the new weeks."
)
for _f in IDEAS:
    _f["note"] = (
        APPROVAL
        + " "
        + (_f["not_judged"] + " " if _f["not_judged"] else "")
        + NOT_JUDGED
    )


def idea_states():
    """(code, factor, idea, words) for every state of the trader's ideas."""
    return [
        (f"{f['code']}.{s}", f["code"], f["idea"], w)
        for f in IDEAS
        for s, w in f["states"]
    ]


# ---- the result card's time to exit and the day trading rule (FULL_RUN_PROMPT.md section 5, point 2)
CARD = {
    "time_to_exit": (
        "Every result card shows the time from the fill to the exit: the median in hours, the share of trades ended within "
        "24 hours and within 36 hours, and the longest."
    ),
    "day_trading": {
        "rule": (
            "A family is kept only when at least 95 percent of its trades end within 36 hours of the fill. The verdict at "
            "90 and 98 percent is reported beside it, the 95 decides."
        ),
        "share": 95,
        "neighbours": [90, 95, 98],
        "hours": 36,
        "no_time_exit": (
            "There is never a time exit: a trade ends only at its stop or its target, by itself, and its real result counts "
            "however long it took. A cell whose trades end too late fails this point, it is never closed early."
        ),
        "open_at_the_end": (
            "A trade the data ends before it closes counts as not ended within 36 hours when it was open 36 hours or more, "
            "and is left out of the share otherwise."
        ),
        "written": "rules.md 2026-11-01 15:40",
    },
}


# ---- counting a product: rows times factors, a factor's values chosen by a row field when it has values_by
def values_for(factor, row):
    if "values_by" in factor:
        return factor["values"][row[factor["values_by"]]]
    return factor["values"]


def product_count(rows, factors):
    n = 0
    for r in rows:
        k = 1
        for f in factors:
            k *= len(values_for(f, r))
        n += k
    return n


def expand(rows, factors):
    """Every cell id of a product, in order: the row's id, then each factor's value."""
    for r in rows:
        stack = [(r["id"], 0)]
        while stack:
            cid, i = stack.pop()
            if i == len(factors):
                yield cid
                continue
            for v in reversed(values_for(factors[i], r)):
                stack.append((f"{cid}|{v}", i + 1))


def level_base_rows():
    rows = []
    for win, _ in WINDOWS:
        kz, other = window_levels(win)
        for code, words, _ in kz + other:
            for touch in TOUCHES:
                for side, sw in SIDES:
                    rows.append(
                        {
                            "id": f"LB|{win}|{code}|{touch}|{side}",
                            "kind": "level_base",
                            "window": win,
                            "level": code,
                            "touch": touch,
                            "side": side,
                            "words": f"{WIN_IN[win]}, {words} is {TOUCHES[touch]}, traded as {sw}.",
                        }
                    )
    for code, words, _ in any_hour_levels():
        for side, sw in SIDES:
            rows.append(
                {
                    "id": f"LB|any|{code}|any|{side}",
                    "kind": "level_base",
                    "window": "any",
                    "level": code,
                    "touch": "any",
                    "side": side,
                    "words": f"At any hour, {words} is touched, traded as {sw}.",
                }
            )
    return rows


def top_down_rows(triggers=None):
    rows = []
    for win in ["any"] + [w for w, _ in WINDOWS]:
        for trig, tw in (triggers or TD_TRIGGERS).items():
            for b in ("with", "against"):
                rows.append(
                    {
                        "id": f"TD|{win}|{trig}|{b}",
                        "kind": "top_down",
                        "window": win,
                        "trigger": trig,
                        "bias": b,
                        "words": f"{WIN_IN[win]}, {tw} {b} the Daily, 4H and 1H swing bias fires the trade.",
                    }
                )
    return rows


def htf_rows():
    rows = []
    for z, zw in HC_ZONES.items():
        for c, cw in HC_CHOCH.items():
            for e, ew in HC_ENTRIES.items():
                for g, gw in TARGETS.items():
                    rows.append(
                        {
                            "id": f"HC|{z}|{c}|{e}|{g}",
                            "kind": "htf_chain",
                            "zone": z,
                            "choch": c,
                            "entry": e,
                            "stop": "origin",
                            "target": g,
                            "words": f"A {zw} S/R zone is reached, a {cw} internal CHoCH closes away from it, "
                            f"entered on {ew}, the stop past the leg's origin, {gw}.",
                        }
                    )
    return rows


def named_rows():
    return [
        {"id": f"NF|{code}", "kind": "named", "family": code, "words": words}
        for code, words in NAMED
    ]


def fingerprint(doc):
    body = {k: v for k, v in doc.items() if k != "fingerprint"}
    text = json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def build(written=None):
    """The catalogue as a dict. Nothing is written."""
    written = written or dt.date.today().isoformat()
    lt_old = lt_rows()
    lt_new = lt_rows(ADDED_TFS, ADDED_TFS, added=True)
    lt = lt_old + lt_new
    named = named_rows()
    lb = level_base_rows()
    td_old = top_down_rows()
    td_new = top_down_rows(TD_ADDED)
    for r in td_new:
        r["added"] = "2026-11-01"
    td = td_old + td_new
    hc = htf_rows()
    bias = bias_readings()
    states = factor_states()
    non_bias_states = [c for c, step, _ in states if step != "Bias"]
    all_states = [c for c, _, _ in states]

    lt_factors = [
        {"name": "entry", "values": list(LT_ENTRIES)},
        {"name": "trades", "values": list(LT_TRADES)},
        {"name": "wait", "values": list(LT_WAITS)},
        {"name": "bias", "values": ["bias:" + c for c, _ in bias]},
        {"name": "stop", "values_by": "play", "values": LT_STOPS},
        {"name": "target", "values": list(TARGETS)},
    ]
    lg_factors = [
        {"name": "entry", "values": list(ENTRIES)},
        {"name": "stop", "values_by": "side", "values": STOPS_OF_SIDE},
        {"name": "target", "values": list(TARGETS)},
    ]
    td_factors = [
        {"name": "entry", "values": list(TD_ENTRIES)},
        {"name": "stop", "values": list(TD_STOPS)},
        {"name": "target", "values": list(TARGETS)},
    ]
    n_lt = product_count(lt, lt_factors)
    n_lt_first = product_count(
        lt, lt_factors[:4]
    )  # at P1 and G1, the trader's stop and target
    n_lt_bare = product_count(lt, lt_factors[:3] + lt_factors[4:])  # bias none only
    n_lg = product_count(lb, lg_factors)
    n_td = product_count(td, td_factors)
    of_parts = [
        {
            "of": "liquidity_turn",
            "where": "bias:none, the bare form (a cell with a bias reading already holds one condition)",
            "cells": n_lt_bare,
            "states": "every state outside the Bias step",
            "n_states": len(non_bias_states),
        },
        {
            "of": "named",
            "cells": len(named),
            "states": "every state",
            "n_states": len(all_states),
        },
        {
            "of": "level_geometry",
            "cells": n_lg,
            "states": "every state",
            "n_states": len(all_states),
        },
        {
            "of": "top_down",
            "cells": n_td,
            "states": "every state",
            "n_states": len(all_states),
        },
        {
            "of": "htf_chain",
            "cells": len(hc),
            "states": "every state",
            "n_states": len(all_states),
        },
    ]
    for p in of_parts:
        p["count"] = p["cells"] * p["n_states"]
    n_of = sum(p["count"] for p in of_parts)
    istates = idea_states()
    ti_parts = []
    for p in of_parts:
        on = [f["code"] for f in IDEAS if p["of"] in f["applies"]]
        n_states = sum(len(f["states"]) for f in IDEAS if f["code"] in on)
        part = {"of": p["of"], "cells": p["cells"], "factors": on, "n_states": n_states}
        if "where" in p:
            part["where"] = p["where"]
        part["count"] = part["cells"] * n_states
        ti_parts.append(part)
    n_ti = sum(p["count"] for p in ti_parts)

    counts = {
        "liquidity_turn": n_lt,
        "named": len(named),
        "level_base": len(lb),
        "level_geometry": n_lg,
        "top_down": n_td,
        "htf_chain": len(hc),
        "one_factor": n_of,
        "deeper": None,
        "trader_ideas": n_ti,
    }
    parts_lt = {
        p: sum(1 for r in lt if r["part"] == p)
        for p in ("LT", "LTA", "LTH", "LTX", "LTAX", "LTHX")
    }
    notes = {
        "liquidity_turn": (
            f"{len(lt)} listed rows (LT the trader's version {parts_lt['LT']}, LTA all liquidity {parts_lt['LTA']}, "
            f"LTH the higher timeframe version {parts_lt['LTH']}) times 4 entries, 2 trade rules, 2 waits, "
            f"{len(bias)} bias readings, the stops (P1 to P5 on the turn, P1 to P6 on the twin) and 10 targets. "
            f"At the trader's stop P1 and target G1 alone it is {n_lt_first:,} cells. LTA leaves out the levels LT "
            "already reads in the same window, so no cell is counted twice. "
            f"Added on 2026-11-01, after the {len(lt_old):,} rows of build 2: the same rows on a closed 1m and a 4H CHoCH, "
            f"LTX {parts_lt['LTX']}, LTAX {parts_lt['LTAX']:,} and LTHX {parts_lt['LTHX']} ({len(lt_new):,} rows, each with its "
            "base part). LTHX reads the same 20 levels of 1H and 4H as LTH: the 1H CHoCH of LTH stays, the 1m CHoCH turns "
            "a 1H or 4H level on the smallest candles, the 4H CHoCH turns a 4H level on its own timeframe and a 1H level "
            "one step above it. lturn.js builds the part LT only until the builder of task 3.12."
        ),
        "named": "The entry model, the London setup, strategies A to D and O1 to O8 make 14, not 15.",
        "level_base": (
            "372 levels x 3 touch times x 2 sides is 2,232. The same levels at any hour are 42 distinct levels "
            "(16 killzone and daily, 26 other) x 2 sides with no touch time, 84 more. The total is 2,316."
        ),
        "level_geometry": (
            "8 entries x 6 stops x 10 targets is 480 on a continuation but 400 on a reversal, since P6 is for "
            "continuation only, so 2,316 base cells give 1,019,040, not 2,500 x 480. The fills are reported beside "
            "each cell and are not tries."
        ),
        "top_down": (
            f"The prompt's {len(td_old)} rows of 6 triggers give 26,400. Added on 2026-11-01: a closed 1m CHoCH, a closed "
            f"1m BOS and a closed 4H CHoCH, {len(td_new)} rows after them, {len(td)} rows in all."
        ),
        "htf_chain": "Equal to the prompt. Each cell holds the demand zones (longs) and the supply zones (shorts) together.",
        "one_factor": (
            f"Each factor with timeframes is split per timeframe, so the 28 factors hold {len(all_states)} states, "
            f"not about 95 ({len(non_bias_states)} outside the Bias step). The cells are every cell of the "
            "geometry, top down, chain and named kinds, and the bare liquidity turn."
        ),
        "deeper": "Counted by the run.",
        "trader_ideas": (
            f"The trader's ideas of 2026-11-01 as {len(IDEAS)} factors of {len(istates)} states (an idea with readings "
            "that do not depend on each other is one factor per reading, so no state mixes two readings). Each factor "
            "is applied alone to the cells of one factor it can be read on (its applies list), the liquidity turn at "
            "bias none. The trader's approval of 2026-11-01 covers every one of them: program.md 5.5's line no longer "
            "waits. Every state is known at the signal candle close (rules.md 2026-11-01 15:40)."
        ),
    }
    kinds = {}
    for k in KINDS:
        kinds[k] = {"count": counts[k], "about": ABOUT[k], "note": notes[k]}
    kinds["liquidity_turn"]["listed_rows"] = len(lt)
    kinds["liquidity_turn"]["first_count"] = n_lt_first
    kinds["liquidity_turn"]["bare_count"] = n_lt_bare
    kinds["deeper"]["rule"] = (
        "Under a parent cell with at least 80 distinct days whose factor state lifts it by 2 points or more, one "
        "state of another factor is added, up to three deep by the pruned tree of program 5.9. Every child is "
        "counted as tried by the run and written to the run's record with its parent's id and the state added."
    )

    kinds["trader_ideas"]["factors"] = len(IDEAS)
    kinds["trader_ideas"]["states"] = len(istates)

    products = [
        {
            "kind": "liquidity_turn",
            "rows": "every listed row of kind liquidity_turn",
            "factors": lt_factors,
            "first": {"stop": "P1", "target": "G1"},
            "count": n_lt,
        },
        {
            "kind": "level_geometry",
            "rows": "every listed row of kind level_base",
            "factors": lg_factors,
            "count": n_lg,
        },
        {
            "kind": "top_down",
            "rows": "every listed row of kind top_down",
            "factors": td_factors,
            "count": n_td,
        },
        {
            "kind": "one_factor",
            "rows": "every cell of the kinds below, its id then the state's code",
            "parts": of_parts,
            "count": n_of,
        },
        {
            "kind": "trader_ideas",
            "rows": "every cell of the kinds below, its id then the idea state's code, only the factors in its part",
            "parts": ti_parts,
            "count": n_ti,
        },
    ]

    doc = {
        "about": (
            "The whole test space of the research, written before any result (FULL_RUN_PROMPT.md section 6, "
            "phase 3). Written by cockpit/tools/catalogue.py. The trader's additions of 2026-11-01 (FULL_RUN_PROMPT.md "
            "section 5) are rows after build 2's, a new kind trader_ideas and the card below (rules.md 2026-11-01 15:40)."
        ),
        "card": CARD,
        "written": written,
        "order": KINDS,
        "counts": counts,
        "kinds": kinds,
        "expand": (
            "A product cell's id is its row's id, then each factor's value in the order of the factors, joined by "
            "a bar. A factor with values_by takes the list named by that field of the row. Its words are the row's "
            "words followed by the words of each value from the codes section. A one factor cell is a cell's id, "
            "then a bar and the state's code."
        ),
        "codes": {
            "windows": WIN_WORDS,
            "touches": TOUCHES,
            "sides": dict(SIDES),
            "entries": ENTRIES,
            "stops": STOPS,
            "targets": TARGETS,
            "fills": FILLS,
            "fills_rule": "f0 is the cell. The other delays are reported beside it as a check and are never chosen among.",
            "lt_takes": LT_TAKES,
            "lt_entries": LT_ENTRIES,
            "lt_trades": LT_TRADES,
            "lt_waits": LT_WAITS,
            "lt_any_hour": "At any hour the turn and the come back are awaited until 24 hours after the take.",
            "bias": {"bias:" + c: w for c, w in bias},
            "td_triggers": TD_TRIGGERS,
            "td_entries": TD_ENTRIES,
            "td_stops": TD_STOPS,
            "hc_entries": HC_ENTRIES,
            "factor_states": {c: {"step": s, "words": w} for c, s, w in states},
            "td_added": TD_ADDED,
            "lt_added_parts": {
                v: f"the rows of {k} on a closed 1m or 4H CHoCH, added on 2026-11-01"
                for k, v in ADDED_PART.items()
            },
            "ideas": [
                {k: f[k] for k in ("code", "idea", "applies", "reads", "known", "note")}
                for f in IDEAS
            ],
            "idea_states": {
                c: {"factor": fc, "idea": i, "words": w} for c, fc, i, w in istates
            },
        },
        # the rows of build 2 first, in their order, then the rows added on 2026-11-01
        "rows": lt_old + named + lb + td_old + hc + lt_new + td_new,
        "products": products,
    }
    doc["fingerprint"] = fingerprint(doc)
    return doc


def write(doc, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write("\n")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--out", default=OUT)
    a = ap.parse_args()
    doc = build()
    write(doc, a.out)
    for k in KINDS:
        c = doc["counts"][k]
        print(f"{k:16} {c if c is None else format(c, ',')}")
    print(f"{a.out}  {os.path.getsize(a.out):,} bytes  {doc['fingerprint']}")


if __name__ == "__main__":
    main()

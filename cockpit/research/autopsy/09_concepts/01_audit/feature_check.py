# The feature check of stage 0 (item s0.9 of 09_concepts/00_program.md).
#
# What it does: reads the 98 setups of 04_setups/setups.json, collects every distinct rule feature with the setups that use
# it, every stop kind, entry, confirmation, kind and window pair, and says for each feature what it is on the Cockpit chart
# under section 4.3 of the program: an indicator the chart draws (the module of web/indicators.js and engine/drawn.js and the
# engine column of engine/features.js or the field of engine/session-edge2.js behind the words of engine/autopsy-rules.js),
# the chart's clock and session boxes, a drawing tool with its rule, or neither. Then it lists every case of section 5 of the
# program the same way, counts the setups with at least one feature that is neither and the order block setups, and writes
# the report and the result file.
#
# How to run (from anywhere, the paths are absolute):
#   python -I "<repo>/cockpit/research/autopsy/09_concepts/01_audit/feature_check.py"
#
# What it writes:
#   <repo>/cockpit/research/autopsy/09_concepts/01_audit/features.md   the report
#   <repo>/cockpit/research/autopsy/09_concepts/results/s0.9.json       the result file for check.py
#
# It reads nothing else and changes nothing else.
import json
import re
import collections
import os
import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
CONCEPTS = os.path.dirname(HERE)
AUTOPSY = os.path.dirname(CONCEPTS)
SETUPS = os.path.join(AUTOPSY, "04_setups", "setups.json")
REPORT = os.path.join(HERE, "features.md")
RESULT = os.path.join(CONCEPTS, "results", "s0.9.json")
TODAY = "2026-10-26"

IND = "indicator"
CLK = "clock"
TOOL = "tool"
NO = "neither"

TF_COL = {
    "5m": "own",
    "15m": "15m",
    "1H": "1h",
    "4H": "4h",
    "Daily": "1d",
    "Weekly": "1w",
}
SESS = {
    "Asia": "asia",
    "London": "london",
    "New York AM": "nyam",
    "New York PM": "nypm",
}
PREV = {"day": ("pdh", "pdl"), "4H": ("p4h", "p4l"), "week": ("pwh", "pwl")}


def classify(feature, conds):
    """Returns (class, what it is on the chart, the engine column or field) for one feature name."""
    f = feature
    m = re.match(r"^FVG (5m|1H|4H) (distance|size) (ahead|behind)$", f)
    if m:
        tf, what = m.group(1), m.group(2)
        col = f"fvgAbove{'Size' if what == 'size' else ''}_{TF_COL[tf]} or fvgBelow{'Size' if what == 'size' else ''}_{TF_COL[tf]} by the trade's side"
        return (
            IND,
            f"the FVG module ({tf} gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two)",
            col,
        )
    m = re.match(r"^order block (5m|1H|4H) (distance|size) (ahead|behind)$", f)
    if m:
        tf, what = m.group(1), m.group(2)
        col = f"obAbove{'Size' if what == 'size' else ''}_{TF_COL[tf]} or obBelow{'Size' if what == 'size' else ''}_{TF_COL[tf]}"
        return (
            NO,
            "an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26)",
            col,
        )
    m = re.match(r"^S/R channel (15m|1H|4H) distance (ahead|behind)$", f)
    if m:
        tf = m.group(1)
        return (
            IND,
            f"the S/R channels module ({tf} channels on lower charts, sr-channels.js, drawn.srShown), the distance to the nearest channel edge",
            f"srAbove_{TF_COL[tf]} or srBelow_{TF_COL[tf]}",
        )
    m = re.match(r"^inside an S/R channel (15m|1H|4H)$", f)
    if m:
        tf = m.group(1)
        return (
            IND,
            f"the S/R channels module ({tf}), the close inside a channel",
            f"srInside_{TF_COL[tf]}",
        )
    m = re.match(r"^Liquidity Swings (15m|1H) distance (ahead|behind)$", f)
    if m:
        tf = m.group(1)
        return (
            IND,
            f"the Liquidity Swings module ({tf} levels on lower charts, liquidity-swings.js, drawn.liquidityShown), the distance to the nearest live level",
            f"liqAbove_{TF_COL[tf]} or liqBelow_{TF_COL[tf]}",
        )
    m = re.match(r"^equal highs or lows (5m|15m|1H) distance (ahead|behind)$", f)
    if m:
        tf = m.group(1)
        return (
            IND,
            f"the equal highs and lows module ({tf}, pivots of 3 within 0.1 ATR, market.js), the distance to the nearest standing pair",
            f"eqhDist_{TF_COL[tf]} or eqlDist_{TF_COL[tf]}",
        )
    m = re.match(r"^previous (day|4H|week) level distance (ahead|behind)$", f)
    if m:
        hi, lo = PREV[m.group(1)]
        return (
            IND,
            "the previous period levels module (the previous Daily, 4H and Weekly high and low, killzone-setups.js), the distance to the level",
            f"{hi}Dist or {lo}Dist",
        )
    m = re.match(r"^previous (day|4H|week) level (ahead|behind) taken$", f)
    if m:
        hi, lo = PREV[m.group(1)]
        return (
            IND,
            "the previous period levels module with the level ledger (the level taken or standing)",
            f"{hi}Taken or {lo}Taken",
        )
    m = re.match(
        r"^(Asia|London|New York AM|New York PM) session level distance (ahead|behind)$",
        f,
    )
    if m:
        s = SESS[m.group(1)]
        return (
            IND,
            f"the sessions module (the {m.group(1)} box's high and low), the distance to the box edge",
            f"{s}HighDist or {s}LowDist",
        )
    m = re.match(
        r"^(Asia|London|New York AM|New York PM) level (ahead|behind) taken$", f
    )
    if m:
        s = SESS[m.group(1)]
        return (
            IND,
            f"the sessions module with the level ledger (the {m.group(1)} box edge taken or standing)",
            f"{s}HighTaken or {s}LowTaken",
        )
    m = re.match(r"^(15m|1H|4H|Daily|Weekly) swing$", f)
    if m:
        return (
            IND,
            f"the market structure module and the market direction table ({m.group(1)} swing: up, down or mixed, with or against the trade)",
            f"sw_{TF_COL[m.group(1)]}",
        )
    m = re.match(r"^(15m|1H|4H|Daily|Weekly) internal$", f)
    if m:
        return (
            IND,
            f"the CHoCH and BOS module and the market direction table ({m.group(1)} internal state)",
            f"in_{TF_COL[m.group(1)]}",
        )
    m = re.match(r"^(15m|1H|4H|Daily|Weekly) EMA$", f)
    if m:
        return (
            IND,
            f"the EMA channel module and the market direction table ({m.group(1)} EMA state)",
            f"ema_{TF_COL[m.group(1)]}",
        )
    m = re.match(r"^candles since the (5m|15m|1H|4H|Daily) change of character$", f)
    if m:
        tf = m.group(1)
        return (
            IND,
            f"the CHoCH and BOS module: the age of the last drawn {tf} CHoCH label, counted in {tf} candles on the chart",
            f"chochAge_{TF_COL[tf] if tf != '5m' else '5m'}",
        )
    m = re.match(r"^(5m|15m|1H|4H) RSI on the trade's side$", f)
    if m:
        tf = m.group(1)
        col = "rsi" if tf == "5m" else f"htf.rsi_{TF_COL[tf]} (the {tf} row's rsi)"
        return (
            IND,
            f"the RSI pane on the {tf} chart (RSI 14), read as its distance from 50 toward the trade",
            col,
        )
    m = re.match(r"^(5m|15m|1H|4H) relative volume$", f)
    if m:
        tf = m.group(1)
        col = (
            "relVol"
            if tf == "5m"
            else f"htf.relVol_{TF_COL[tf]} (the {tf} row's relVol)"
        )
        return (
            IND,
            f"the Volume indicator on the {tf} chart: the candle's bar against the mean of the 20 bars before it. The chart draws the bars and no average line, so the trader reads the bar against the bars before it (5.5 uses the same reading, the threshold 1.5 fixed in rules.md)",
            col,
        )
    m = re.match(r"^(5m|15m|1H|4H) ATR percent$", f)
    if m:
        tf = m.group(1)
        col = (
            "atrPct"
            if tf == "5m"
            else f"htf.atrPct_{TF_COL[tf]} (the {tf} row's atrPct)"
        )
        return (
            NO,
            "the ATR 14 as a percent of price. The chart draws no ATR and no module shows it as a number",
            col,
        )
    if f == "position in the swing leg":
        return (
            TOOL,
            "the fib retracement drawn on the swing leg (4.3): 0 at the leg's start, 1 at its running extreme, the leg from the market structure module. The setups' thresholds (0.112, 0.37 and so on) are not the tool's levels, and the tool's rule awaits the trader's approval and the blind test of stage 3",
            "swLegPos",
        )
    if f == "position in the previous day's range toward the trade":
        return (
            IND,
            "the previous period levels module: where price sits between the previous Daily low and high, 0 to 1, turned toward the trade",
            "dayPos (1 minus dayPos for a sell)",
        )
    if f == "position in today's range toward the trade":
        return (
            IND,
            "the sessions module: where price sits between today's low and high so far (from Asia's start), read off the session boxes' edges. An extreme made between two boxes is not drawn, stage 1 defines the reading exactly",
            "todayPos (1 minus todayPos for a sell)",
        )
    if f == "minutes into the window":
        return (
            CLK,
            "the session box and the chart's clock: minutes since the window opened",
            "minIntoWindow",
        )
    if f == "hour New York":
        return CLK, "the chart's clock, the hour in New York", "hourNY"
    if f == "weekday":
        return (
            CLK,
            "the chart's clock, the trading day's weekday (0 Sunday to 6 Saturday)",
            "weekday",
        )
    if f == "minutes from the window's start to the take":
        return (
            CLK,
            "the session box and the chart's clock: minutes from the window's open to the 1m wick that reached the level",
            "lvl.touchMin (session-edge2 label, x.touchAt)",
        )
    if f == "minutes from the window's start to the confirmation":
        return (
            CLK,
            "the session box and the chart's clock: minutes from the window's open to the confirming close",
            "lvl.confMin (session-edge2 label, T minus x.start)",
        )
    if f == "before the window":
        return (
            IND,
            "the sessions module with the level ledger: which edge of the reference box was taken before the window opened (0 neither, 1 the high, 2 the low, 3 both)",
            "lvl.before (base_l.js BEFORE codes)",
        )
    if f == "the reference range percent":
        return (
            IND,
            "the sessions module: the reference box's height as a percent of price, a distance between its drawn high and low",
            "lvl.refRangePct (base_l.js, 100 times refHigh minus refLow over the close)",
        )
    if f in (
        "levels in the path before 1.5R",
        "nearest level ahead in R",
        "nearest level behind in R",
    ):
        return (
            IND,
            "distances in R to the drawn levels (previous period levels, FVG, S/R channels, Liquidity Swings, equal highs and lows, session boxes). The level list of autopsy-rules.js LEVELS also holds the order block columns, which the chart does not draw: the feature must be rebuilt without them before it decides a trade",
            "autopsy-rules.path over LEVELS with risk.riskPctSweep",
        )
    if f == "inside a zone":
        vals = sorted(set(c["value"] for c in conds))
        names = {0: "none", 1: "an FVG", 2: "an order block", 3: "an S/R channel"}
        used = ", ".join(names.get(int(v), str(v)) for v in vals)
        if vals == [2]:
            return (
                NO,
                "the close inside a standing zone, the setups ask for an order block (value 2). The chart draws no order blocks",
                "inZoneKind",
            )
        return IND, f"the close inside a standing zone ({used})", "inZoneKind"
    if f == "the zone's timeframe":
        return (
            IND,
            "the timeframe of the nearest standing zone the close sits in (FVG, S/R channel, or an order block, the nearest timeframe first). The order block share is not drawn, the feature must be rebuilt without it before it decides a trade",
            "inZoneTf (1 own, 2 1H, 3 4H, 4 15m)",
        )
    if f == "risk percent with the sweep stop":
        return (
            TOOL,
            "the position tool: the trade's own distance from the entry to a stop past the sweep's extreme, in percent (4.1, a stop beyond 3 percent is not a trade)",
            "risk.riskPctSweep",
        )
    if f == "second round: h1With":
        return (
            IND,
            "the market structure module and the market direction table: the 1H swing with the trade",
            "session-edge2 f.h1With (h1.swing equals side)",
        )
    if f == "second round: trendWith":
        return (
            IND,
            "the market structure module and the market direction table: the Daily and the 4H swing both with the trade",
            "session-edge2 f.trendWith",
        )
    if f == "second round: trendAgainst":
        return (
            IND,
            "the market structure module and the market direction table: the Daily and the 4H swing both against the trade",
            "session-edge2 f.trendAgainst",
        )
    if f == "second round: d1IntWith":
        return (
            IND,
            "the CHoCH and BOS module and the market direction table: the Daily internal state with the trade",
            "session-edge2 f.d1IntWith",
        )
    if f == "second round: lateTake":
        return (
            CLK,
            "the session box and the chart's clock: the take 30 minutes or more after the window opened",
            "session-edge2 f.lateTake",
        )
    if f == "second round: shallow":
        return (
            NO,
            "the sweep's depth past the level under 0.25 of the 1H ATR. The distance to the level is drawn, the ATR is not, so the trader cannot read the threshold from the chart",
            "session-edge2 f.shallow",
        )
    if f == "second round: takesP4":
        return (
            IND,
            "the previous period levels module with the level ledger: the sweep took the previous 4H high or low and closed back inside by the order",
            "session-edge2 f.takesP4",
        )
    raise SystemExit(f"unclassified feature: {f}")


# The cases of section 5 of the program, each with its class and what it is on the chart.
CASES = [
    (
        "5.1",
        "Killzone levels: yesterday's New York PM, today's Asia, London, New York AM, Lunch, New York PM high and low",
        IND,
        "the sessions module (the killzone boxes), alive while the level ledger says so",
    ),
    (
        "5.1",
        "Daily levels: previous Daily, 4H and Weekly high and low",
        IND,
        "the previous period levels module, alive while the level ledger says so",
    ),
    (
        "5.4",
        "N1 the 5m close, N2 the 15m close, N3 the 5m close confirmed by the next 15m close",
        TOOL,
        "the trade's own entry (the position tool), decided on a closed candle",
    ),
    (
        "5.4",
        "N4 a limit at the level after the deciding close",
        IND,
        "the drawn level itself (sessions or previous period levels)",
    ),
    (
        "5.4",
        "N5 a limit at the middle of the breakout or sweep candle",
        TOOL,
        "a fib 0.5 on one candle. Not the fib rule of 4.3 (the swing leg), so it needs its own rule from the trader before it decides a trade",
    ),
    ("5.4", "N6 a limit at the FVG the move left", IND, "the FVG module"),
    (
        "5.4",
        "N7 a 1m CHoCH confirming the 5m close",
        IND,
        "the CHoCH and BOS module on the 1m chart",
    ),
    (
        "5.4",
        "N8 a limit at the fib 0.5 of the swing leg into the touch",
        TOOL,
        "the fib retracement with its rule of 4.3, after the blind test",
    ),
    (
        "5.4",
        "P1 past the sweep's extreme or the breakout candle",
        TOOL,
        "the trade's own stop on the candles (the position tool)",
    ),
    (
        "5.4",
        "P2 past the far side of the 15 minutes before the entry",
        TOOL,
        "the trade's own stop on the candles",
    ),
    (
        "5.4",
        "P3 past the last 5m swing, P4 past the last 15m swing, P5 past the swing leg",
        IND,
        "the market structure module (the drawn pivots and the leg)",
    ),
    (
        "5.4",
        "P6 back inside the level by the sweep's depth",
        IND,
        "a distance from the drawn level (sessions or previous period levels) by the sweep's own depth on the candles",
    ),
    (
        "5.4",
        "G1 1.5R and G2 1.2R, 2R, 2.5R, 3R",
        TOOL,
        "the trade's own target in R (the position tool and the ruler)",
    ),
    ("5.4", "G3 the other side of the box", IND, "the sessions module"),
    (
        "5.4",
        "G4 the next untouched level in the trade's direction",
        IND,
        "every drawn level with the level ledger",
    ),
    (
        "5.4",
        "G5 the nearest liquidity: a Liquidity Swings level, equal highs or lows",
        IND,
        "the Liquidity Swings module and the equal highs and lows module (the liquidity line of 4.3)",
    ),
    (
        "5.4",
        "G6 the fib extension 0.236 or 0.618 beyond the swing leg",
        TOOL,
        "the fib retracement with its rule of 4.3, after the blind test",
    ),
    (
        "5.5",
        "Bias: swing structure on 1W, 1D, 4H, 1H, 15m",
        IND,
        "the market structure module and the market direction table",
    ),
    (
        "5.5",
        "Bias: internal structure on the same",
        IND,
        "the CHoCH and BOS module and the market direction table",
    ),
    (
        "5.5",
        "Bias: EMA channel on the same",
        IND,
        "the EMA channel module and the market direction table",
    ),
    (
        "5.5",
        "Bias: alignment of the 1D, 4H, 1H and 15m swing, 0 to 4 agree",
        IND,
        "the market direction table, how many rows agree",
    ),
    (
        "5.5",
        "Bias: swing against internal on 4H and 1H",
        IND,
        "the market direction table, two of its rows compared",
    ),
    (
        "5.5",
        "Location: price in yesterday's range",
        IND,
        "the previous period levels module (the previous Daily high and low)",
    ),
    (
        "5.5",
        "Location: price in today's range so far",
        IND,
        "the sessions module, the day's extremes read off the session boxes. An extreme made between two boxes is not drawn, the definition of s0.11 must say what is read then",
    ),
    (
        "5.5",
        "Location: price against the box's middle, discount or premium",
        IND,
        "the sessions module, the middle of the drawn box",
    ),
    (
        "5.5",
        "Location: previous Daily, 4H, Weekly level near or far, three distances",
        IND,
        "the previous period levels module, distances in percent of price",
    ),
    (
        "5.5",
        "Location: FVG of 15m, 1H, 4H, Daily at the level, between the level and the target, none",
        IND,
        "the FVG module",
    ),
    (
        "5.5",
        "Location: S/R channel of 15m, 1H, 4H, the same",
        IND,
        "the S/R channels module",
    ),
    (
        "5.5",
        "Location: a 1H, 4H or Daily S/R channel reached, demand or supply",
        IND,
        "the S/R channels module (the demand and supply zones of 4.3)",
    ),
    (
        "5.5",
        "Location: Liquidity Swings level of 15m, 1H, 4H and its zone volume high or low",
        IND,
        "the Liquidity Swings module, which draws the zone's traded volume",
    ),
    (
        "5.5",
        "Location: equal highs or lows at the level",
        IND,
        "the equal highs and lows module",
    ),
    (
        "5.5",
        "Location: the nearest untouched level with the bias and against it, three distances",
        IND,
        "every drawn level with the level ledger",
    ),
    (
        "5.5",
        "Location: the level's age, minutes since its box ended",
        CLK,
        "the session box and the chart's clock",
    ),
    (
        "5.5",
        "Time: the window and the minute into it",
        CLK,
        "the session box and the chart's clock",
    ),
    (
        "5.5",
        "Time: the sequence, what each ended killzone did today and yesterday's New York PM",
        IND,
        "the sessions module with the level ledger: which edges of the earlier boxes were taken and what followed",
    ),
    (
        "5.5",
        "Time: a level taken in the window just before the open",
        IND,
        "the sessions and previous period levels modules with the level ledger",
    ),
    (
        "5.5",
        "Time: whipsaws today so far",
        IND,
        "the sessions module with the level ledger: touches of drawn levels that went both ways (5.3)",
    ),
    ("5.5", "Time: the day of the week", CLK, "the chart's clock"),
    (
        "5.5",
        "Time: the last take today before this one",
        IND,
        "the sessions module with the level ledger",
    ),
    (
        "5.5",
        "Approach: levels taken on the way to the touch",
        IND,
        "every drawn level with the level ledger",
    ),
    ("5.5", "Approach: the move into the level left an FVG", IND, "the FVG module"),
    (
        "5.5",
        "Approach: the box's range against its own last 20 days, tight, normal, wide",
        NO,
        "the box's height is drawn, the 33rd and 67th percentile of the last 20 days is a statistic the chart does not show. The trader decides whether a reading over 20 boxes counts",
    ),
    (
        "5.5",
        "Approach: the killzone's opening range so far, inside, broken up, broken down",
        NO,
        "no module draws an opening range. If s0.11 defines it as the box's own high and low so far it becomes the sessions module, otherwise it stays neither",
    ),
    (
        "5.5",
        "Approach: the touch candle's volume against its average, high or normal",
        IND,
        "the Volume indicator: the bar against the 20 bars before it, the threshold 1.5 fixed in rules.md. The chart draws no average line (the same reading as the setups' relative volume)",
    ),
    (
        "5.5",
        "Approach: RSI 15m and its divergence",
        IND,
        "the RSI pane on the 15m chart with regular divergence",
    ),
    ("5.5", "Trigger: the entry N1 to N8", TOOL, "see 5.4"),
    ("5.5", "Risk: the stop P1 to P6 and the target G1 to G6", TOOL, "see 5.4"),
    (
        "5.6",
        "Took the previous box's high, low, both or neither, and which first",
        IND,
        "the sessions module with the level ledger",
    ),
    (
        "5.6",
        "Continued the previous killzone's direction or reversed it",
        IND,
        "the sessions module",
    ),
    (
        "5.6",
        "Reached the other side of the previous box or not",
        IND,
        "the sessions module",
    ),
    (
        "5.6",
        "Expanded or contracted against its own last 20 days",
        NO,
        "a statistic over 20 boxes the chart does not show (the same as the box's range factor)",
    ),
    (
        "5.6",
        "Extended its opening range by 50 or 100 percent, or stayed inside, and in which direction",
        NO,
        "no module draws an opening range, see the opening range factor of 5.5",
    ),
    (
        "5.6",
        "Its 15m internal structure broke up, down or neither",
        IND,
        "the CHoCH and BOS module on the 15m chart",
    ),
    (
        "5.6",
        "Closed above or below its open",
        IND,
        "the sessions module, the box's first and last candle",
    ),
    (
        "5.6",
        "Speed: minutes to the first level taken",
        CLK,
        "the session box, the level ledger and the chart's clock",
    ),
    (
        "5.6",
        "Speed: minutes to run 1.5 times the typical stop (the median sweep stop over 20 days)",
        NO,
        "a statistic over 20 days the chart does not show",
    ),
    (
        "5.6",
        "Which liquidity it took: with the bias, against it, both or none",
        IND,
        "the Liquidity Swings and equal highs and lows modules with the level ledger",
    ),
    (
        "5.6",
        "Whether it made the day's high or low (an outcome, never context)",
        IND,
        "the day's candles, known at the day's end",
    ),
    (
        "5.7",
        "1 The point of interest: a 1H, 4H or Daily S/R channel reached, demand below price, supply above",
        IND,
        "the S/R channels module (the demand and supply zones of 4.3)",
    ),
    (
        "5.7",
        "2 The CHoCH: an internal CHoCH closes on the 1H or 4H away from the zone",
        IND,
        "the CHoCH and BOS module",
    ),
    (
        "5.7",
        "3 The leg: from the extreme at the zone to the candle that broke structure",
        IND,
        "the CHoCH and BOS module and the candles",
    ),
    (
        "5.7",
        "4 The entry: a limit at the fib 0.5 of the leg, at the leg's FVG, or both, filled on the 1m",
        TOOL,
        "the fib retracement with its rule (the 0.5 of the leg) and the FVG module. The fib on the CHoCH leg is a second fib rule beside the swing leg rule of 4.3, the trader approves it",
    ),
    (
        "5.7",
        "5 The stop past the leg's origin",
        TOOL,
        "the trade's own stop (the position tool)",
    ),
    (
        "5.7",
        "6 The target: 1.5R, then the targets of 5.4",
        TOOL,
        "the trade's own target, see 5.4",
    ),
    (
        "5.7",
        "7 Cancelled: target reached, a close past the stop, or structure turned back before the fill",
        IND,
        "the trade's own levels and the CHoCH and BOS module",
    ),
    (
        "5.8",
        "The other chart levels as levels of their own: FVG edges, S/R channel edges, Liquidity Swings levels, equal highs and lows, by timeframe",
        IND,
        "the FVG, S/R channels, Liquidity Swings and equal highs and lows modules",
    ),
    (
        "5.8",
        "The retracement after a 5m or 15m CHoCH, to the leg's 0.5 or its FVG",
        TOOL,
        "the fib retracement on the CHoCH leg (a rule to approve) and the FVG module",
    ),
    ("5.8", "The move back to the EMA channel", IND, "the EMA channel module"),
    (
        "5.8",
        "The BTC structure as context for the other coins",
        IND,
        "the market direction table on the BTC chart",
    ),
]

PAIR_KEYS = {
    0: "London against Asia",
    3: "New York PM against New York AM",
    5: "after London against London",
    7: "New York midday against New York AM",
    9: "after New York PM against New York PM",
    11: "Asia against yesterday's New York PM",
    13: "Asia against yesterday's whole day",
}


def main():
    with open(SETUPS, encoding="utf-8") as fh:
        doc = json.load(fh)
    setups = doc["setups"]
    assert len(setups) == 98, len(setups)
    by_feat = collections.defaultdict(list)
    conds_of = collections.defaultdict(list)
    for s in setups:
        for c in s["rule"]["conds"]:
            conds_of[c["feature"]].append(c)
            if s["key"] not in by_feat[c["feature"]]:
                by_feat[c["feature"]].append(s["key"])
    rows = []
    for f in sorted(by_feat, key=lambda k: (-len(by_feat[k]), k)):
        cls, chart, col = classify(f, conds_of[f])
        rows.append((f, by_feat[f], cls, chart, col))
    cls_of = {r[0]: r[2] for r in rows}
    counts = collections.Counter(r[2] for r in rows)

    def ob_words(s):
        text = (
            s["name"]
            + " "
            + " ".join(s["rule"]["words"])
            + " "
            + " ".join(c["feature"] for c in s["rule"]["conds"])
        ).lower()
        return "order block" in text

    ob = [s["key"] for s in setups if ob_words(s)]
    flagged = []
    for s in setups:
        bad = sorted(
            set(c["feature"] for c in s["rule"]["conds"] if cls_of[c["feature"]] == NO)
        )
        if bad or s["key"] in ob:
            flagged.append((s["key"], s["family"], bad, s["key"] in ob))
    neither_setups = [k for k, _, bad, _ in flagged if bad]
    path_feats = {
        "levels in the path before 1.5R",
        "nearest level ahead in R",
        "nearest level behind in R",
        "the zone's timeframe",
    }
    path_setups = sorted(
        set(
            s["key"]
            for s in setups
            if any(c["feature"] in path_feats for c in s["rule"]["conds"])
        ),
        key=lambda k: int(k[1:]),
    )
    path_extra = [k for k in path_setups if k not in ob]
    zone_stop = [s["key"] for s in setups if s["rule"]["stopKind"] == "zone"]
    zone_stop_extra = [k for k in zone_stop if k not in ob and k not in neither_setups]
    case_counts = collections.Counter(c[2] for c in CASES)

    stop = collections.Counter(s["rule"]["stopKind"] for s in setups)
    entry = collections.Counter(
        s["rule"].get("entry") or "close (the key missing, read as close)"
        for s in setups
    )
    conf = collections.Counter(s["rule"]["conf"] for s in setups)
    kind = collections.Counter(s["rule"]["kind"] for s in setups)
    pair = collections.Counter(s["rule"]["pair"] for s in setups)
    target = collections.Counter(s["rule"]["target"] for s in setups)
    fam = collections.Counter(s["family"] for s in setups)

    L = []
    w = L.append
    w("# The feature check (s0.9)")
    w("")
    written = doc["written"]
    try:
        from zoneinfo import ZoneInfo

        t = datetime.datetime.fromisoformat(written)
        written = f"{t.astimezone(ZoneInfo('Europe/Berlin')):%Y-%m-%d %H:%M} Berlin ({t.astimezone(ZoneInfo('America/New_York')):%H:%M} New York)"
    except Exception:
        written = written[:16].replace("T", " ") + " UTC"
    w(
        f"Written {TODAY} by `01_audit/feature_check.py` from `04_setups/setups.json` (written {written}, 98 setups of 8 families, all of base L, all at 1.5R). The question of section 4.3 of the program for every feature: is it an indicator the Cockpit chart draws, the chart's clock and session boxes, a drawing tool with its rule, or neither."
    )
    w("")
    w("The four classes:")
    w("")
    w(
        "- **indicator**: a drawn module of `web/indicators.js` (market structure, CHoCH and BOS, EMA channel, sessions, previous period levels, equal highs and lows, the market direction table, FVG, Liquidity Swings, S/R channels, RSI, Volume) with the rules of `engine/drawn.js`, or a distance, a ratio or a state read from what it draws, with the level ledger for whether a level stands."
    )
    w(
        "- **clock**: the chart's time axis and the session boxes (the window, the minutes into it, the hour, the weekday). Not computed from the candles, allowed by the Time factors of 5.5."
    )
    w(
        "- **tool**: one of the seven drawing tools of 4.3 under its rule. The fib retracement needs the trader's approval and the blind test of stage 3 before it decides a trade. The position tool is the trade's own entry, stop and target."
    )
    w(
        "- **neither**: a number no module draws and no tool gives. A setup with such a feature is judged and reported, flagged, and never one of the trader's trades."
    )
    w("")
    w("## The counts")
    w("")
    w(
        f"- Distinct features used by the 98 setups: {len(rows)}. Indicator {counts[IND]}, clock {counts[CLK]}, tool {counts[TOOL]}, neither {counts[NO]}."
    )
    w(
        f"- Setups with at least one feature that is neither: {len(neither_setups)} ({', '.join(neither_setups)})."
    )
    w(
        f"- Order block setups (order block in a feature or in the words): {len(ob)} ({', '.join(ob)}). {len([k for k in ob if any(c['feature'].startswith('order block') for s in setups if s['key'] == k for c in s['rule']['conds'])])} read an order block distance or size, {len([k for k in ob if k in ('F87', 'F92')])} ask for the close inside an order block (`inside a zone` equal to 2). They stay learning only."
    )
    w(f"- Setups flagged in all (neither or order block): {len(flagged)}.")
    w(
        f"- Setups that read order blocks hidden inside a mixed feature (the path features and the zone's timeframe, whose level list holds the order block columns) and are not among the {len(ob)}: {len(path_extra)} ({', '.join(path_extra)}). These features are indicator features once rebuilt without order blocks, stage 1 does it. Until then these setups are reported with the flag too."
    )
    w(
        f"- Setups whose stop is the zone stop (past the far side of the FVG, S/R channel or order block holding the sweep's extreme) and are not flagged otherwise: {len(zone_stop_extra)} ({', '.join(zone_stop_extra)}). The order block share of that stop is not drawn, stage 1 rebuilds the stop without it."
    )
    w(
        f"- The cases of section 5: {len(CASES)} rows. Indicator {case_counts[IND]}, clock {case_counts[CLK]}, tool {case_counts[TOOL]}, neither {case_counts[NO]}. The neither rows are statistics over the last 20 days and the opening range, which no module draws: the trader decides in s0.11 whether they get a drawn definition or leave the factor table."
    )
    w("")
    w("## The 98 setups' features")
    w("")
    w(
        "| Feature | Setups using it | Class | On the chart as | The engine column or field |"
    )
    w("|---|---|---|---|---|")
    for f, keys, cls, chart, col in rows:
        w(f"| {f} | {len(keys)} | {cls} | {chart} | `{col}` |")
    w("")
    w("## The setups' geometry")
    w("")
    w("| Field | Values and setups | On the chart as |")
    w("|---|---|---|")
    w(
        f"| stopKind | {', '.join(f'{k} {v}' for k, v in stop.most_common())} | sweep: past the sweep's extreme up to the order (P1 of 5.4, the trade's own stop on the candles). swing: past the last confirmed 15m swing that stands (P4, the market structure module). zone: past the far side of the FVG, S/R channel or order block holding the sweep's extreme (the FVG and S/R modules, the order block share not drawn) |"
    )
    w(
        f"| entry | {', '.join(f'{k} {v}' for k, v in entry.most_common())} | close: a market entry at the confirming close (N1 or N2 of 5.4). mid: a limit at the middle between the sweep's extreme and the confirming close (N5, the fib 0.5 of the turn, needs its own rule) |"
    )
    w(
        f"| conf | {', '.join(f'{k} {v}' for k, v in sorted(conf.items()))} | 1: the 5m close confirms (N1). 2: the 15m close confirms (N2) |"
    )
    w(
        f"| kind | {', '.join(f'{k} {v}' for k, v in sorted(kind.items()))} | 1: reversal from the reference level. 2: break through it (continuation) |"
    )
    w(f"| target | {', '.join(f'{k}R {v}' for k, v in target.items())} | G1 of 5.4 |")
    w(
        f"| pair | {', '.join(f'{PAIR_KEYS[k]} {v}' for k, v in sorted(pair.items()))} | the window and its reference session: the sessions module (the boxes) |"
    )
    w("")
    w("Families: " + ", ".join(f"{k} ({v})" for k, v in fam.most_common()) + ".")
    w("")
    w("## The cases of section 5")
    w("")
    w("| Section | Case | Class | On the chart as |")
    w("|---|---|---|---|")
    for sec, case, cls, chart in CASES:
        w(f"| {sec} | {case} | {cls} | {chart} |")
    w("")
    w("## The flagged setups")
    w("")
    w(
        "Every setup below is judged and reported like the others and never one of the trader's trades until the reason is gone. The order block setups stay learning only."
    )
    w("")
    w("| Setup | Family | Reason |")
    w("|---|---|---|")
    for k, family, bad, is_ob in flagged:
        reasons = []
        if is_ob:
            reasons.append("order block")
        for b in bad:
            if not b.startswith("order block") and b != "inside a zone":
                reasons.append(b)
        w(f"| {k} | {family} | {', '.join(reasons)} |")
    w("")
    w("## What stage 1 must check from this")
    w("")
    w(
        "1. The FVG columns of `engine/features.js` read every standing gap of the trader's definition. The chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (`engine/drawn.js`). The research must read what the chart draws."
    )
    w(
        "2. The path features (`levels in the path before 1.5R`, `nearest level ahead in R`, `nearest level behind in R`), `the zone's timeframe` and the zone stop hold order blocks in their level list. They are rebuilt without them."
    )
    w(
        "3. The Volume indicator draws no average line. The relative volume reading (the bar against the 20 before it, high over 1.5) is the one 5.5 uses. The trader says whether that reading counts as read from the chart or the Volume module gets an average line."
    )
    w(
        "4. The ATR is drawn nowhere. The ATR percent features and the shallow sweep are neither, and no definition of s0.11 may rest on an ATR the trader cannot see, except inside a drawn module's own settings (equal highs 0.1 ATR, FVG 0.25 ATR)."
    )
    w(
        "5. The fib retracement rule of 4.3 covers the swing leg into the touch. The chain of 5.7 and the retracement of 5.8 put the fib on a CHoCH leg, and N5 puts its 0.5 on one candle: two more fib rules for the trader to approve before the blind test."
    )
    w(
        "6. Today's range so far and the opening range are not drawn as such. s0.11 defines both from the session boxes or drops them."
    )
    w("")
    with open(REPORT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(L))
    os.makedirs(os.path.dirname(RESULT), exist_ok=True)
    number = f"{len(rows)} features: {counts[IND]} indicator, {counts[CLK]} clock, {counts[TOOL]} tool, {counts[NO]} neither. {len(neither_setups)} setups with a neither feature, {len(ob)} order block setups, {len(flagged)} flagged in all. Section 5: {len(CASES)} cases, {case_counts[IND]} indicator, {case_counts[CLK]} clock, {case_counts[TOOL]} tool, {case_counts[NO]} neither"
    result = {
        "item": "s0.9",
        "date": TODAY,
        "number": number,
        "pass": True,
        "evidence": ["01_audit/features.md", "01_audit/feature_check.py"],
        "note": f"Every feature of the 98 setups and every case of section 5 classified against the chart. {len(neither_setups)} setups carry a feature the chart does not draw (ATR percent, the shallow sweep or an order block), the {len(ob)} order block setups stay learning only, {len(path_extra)} more read order blocks through the path features and are rebuilt in stage 1.",
    }
    with open(RESULT, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(result, fh, indent=2)
    print("features", len(rows), dict(counts))
    print(
        "neither setups",
        len(neither_setups),
        "order block",
        len(ob),
        "flagged",
        len(flagged),
        "path extra",
        len(path_extra),
        path_extra,
        "zone stop extra",
        len(zone_stop_extra),
        zone_stop_extra,
    )
    print("cases", len(CASES), dict(case_counts))
    print("wrote", REPORT, os.path.getsize(REPORT), "bytes and", RESULT)


if __name__ == "__main__":
    main()

# Idea 3: how every event is read

Written 2026-11-07 17:50, before the first case file. The order is the trader's: "look at the range of candles, up to a
full day to a week, see what happens before, have the full picture, all the timeframes, all the Nexus features, RSI and
volume. The change of character after the Asia sweep is the final piece of the puzzle." The skill
`studying-trade-ideas` (`references/reading-events.md`) holds the general form. This file is the form fixed for this
idea, so the code (`cases.js`, step 2) and the hand (the sample of step 2) read the same fields in the same order.

Every value comes from candles closed before the moment, through `engine/entry-state.js` (every indicator on every
timeframe at a moment), `engine/drawn.js` (the FVGs, the Liquidity Swings and the S/R channels as the chart draws them)
and `research/ideas/lib/levels.js` (the session levels and the day levels). Never from an image. Where a value spans an
exchange silence it is unknown.

## The order and the fields

1. **The week before the day.** `w_swing`, `w_internal`, `d_swing`, `d_internal`, `d_ema` (up, down, mixed), `pw_high`
   and `pw_low` with `taken`, `d_rsi` and `d_div`, `d_range_rel` (the day's range against the 20 day median), `week_story`
   (trend up, trend down, range, reversal in progress, from the last five daily candles).
2. **The day before.** `pd_dir`, `pd_high`, `pd_low` with `taken`, `pd_close_pos` (where it closed in its range, 0 to 1),
   `h4_swing`, `h4_internal`, `h4_last_break` (kind, direction, minutes ago), `h4_fvg_above` and `h4_fvg_below`,
   `h4_liq_above` and `h4_liq_below`, `h4_sr_in`, `h4_sr_above`, `h4_sr_below`.
3. **The night.** `asia_dir`, `asia_range_rel`, `asia_close_pos`, `h1_swing`, `h1_internal`, `h1_last_break`,
   `h1_fvg_above`, `h1_fvg_below`, `h1_liq_above`, `h1_liq_below`, `h1_rsi`, `asia_vol_rel` (the box's volume against the
   box of the day before).
4. **London until the touch.** `london_open_pos` (the open against the Asia box, in Asia ranges from the box's low),
   `path_to_touch` (straight, retrace first, fake first), `minutes_in`, `same_side_by_now` (other coins that touched
   the same side by the touch minute, known at the minute before), `btc_swing_d`, `btc_swing_h4`, `btc_swing_h1`, `smt`.
5. **The sweep.** `depth_r` and `depth_asia` (the extreme beyond the level, in R of the trade and in Asia ranges, read
   up to the moment, never after), `sweep_minutes`, `touch_vol_rel` (the 1m volume of the 5 minutes from the touch
   against the hour before), `first_5m_close` (inside, beyond), `m15_swing`, `m15_internal`, `m15_rsi`, `m5_rsi`,
   `m5_div`, `m15_div`.
6. **The trigger.** `choch_at` (the close), `choch_line`, `choch_minutes_after_touch`, `m15_state_at_choch` (turned
   first, turned too, not turned), `ema5_fast`, `ema5_slow`, `ema15_fast`, `ema15_slow` as distances in R from the
   close, `fvg_at_entry` (inside, near, none, with the timeframe), `turn_leg_vol_rel` (the turning leg against the sweep
   leg, per candle).
7. **The map.** Every level within 4R of the close: kind, price, distance in R, alive. Kinds: Asia high, Asia low,
   London open, PDH, PDL, P4HH, P4HL, PWH, PWL, the 5m and 15m swing points, the FVG edges on the 5m, 15m, 1H and 4H,
   the S/R channel edges on the 15m, 1H and 4H, the Liquidity Swings on the 15m, 1H and 4H, EQH and EQL, the 5m and 15m
   EMAs. `stop_candidate` (the sweep extreme and the next level beyond it), `targets` in order of distance.
8. **What happened** (written after, marked after). `mae_r`, `mfe_r`, `first_level_reached`, `time_to_1r`, `time_to_15r`,
   `time_to_2r`, `time_to_3r`, `london_open_reached` (by London close, by 14:00 Berlin, by day end), `other_asia_reached`,
   `pd_level_reached`, `back_beyond_extreme`, `move_end` (price and time), `end_level`.
9. **The story.** `story` (five to eight sentences, code written from the fields with `lab_claude.story` as the base),
   `judgement` (the trade as the trader would take it, or no trade and why), kept apart from the story.

## The hand reading (step 2)

A seeded sample on the Cockpit's replay chart on a probe server (`NEXUS_WARM=0`, a copy of the data, another port,
stopped by its pid), each case written in `docs/ideas/idea-03/cases/<coin>-<day>.md` with the same nine headings. Then
each hand case is compared with the code's line, field by field. A field the hand needed that the code lacked is added
to this file with a dated line, to `cases.js`, and the sample is read again. The hand sample calibrates the code, it
counts nothing.

## Sources

The order of the timeframes is the common practice of discretionary traders (regime on the weekly, direction on the
daily, zones on the 4H, mechanics on the 1H, timing on the 15m and 5m). The reading of configurations rather than
pieces is de Groot and Chase and Simon on expert perception. Structured named features over raw numbers or pictures:
Agent Trading Arena (EMNLP 2025 Findings) and the vision model tests of 2026-11-07 (51 to 57 percent on chart images).
The session levels and the stops behind them: Osler (2000, 2003). The cut test and the second reading: lessons 2 and 3
of `docs/ideas/README.md`.

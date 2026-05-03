# Nexus Indicator Settings Organization Design

## Context

The Nexus Trading Indicator has grown into a combined trading tool with market structure, EMA bias, sessions, HTF levels, Smart Money Concepts, order blocks, fair value gaps, premium/discount zones, liquidity sweeps, candlestick patterns, and a trade readiness table.

The current TradingView settings page mostly follows implementation modules and older script names. The goal is to make it easier to scan and adjust without changing trading behavior.

## Goals

- Keep all current defaults exactly as they are.
- Keep all current colors exactly as they are.
- Improve group names and input labels so the settings page reads like a polished trading indicator.
- Keep settings close to their feature modules, not in a separate display toggle group.
- Use tooltips to explain mechanics, so labels can stay confident and readable.

## Non-Goals

- Do not change signal logic.
- Do not change drawing behavior.
- Do not change default visibility states.
- Do not remove existing adjustable settings.
- Do not redesign the chart visuals in this pass.

## Group Layout

### Market Structure

This group contains swing structure and structure-break controls.

Settings:
- Show Swing Structure
- Swing Lookback
- Swing Source
- Swing Line Color
- Swing Line Width
- Swing Label Size
- Show CHoCH / BOS
- Breakout Sensitivity
- Bullish Break Color
- Bearish Break Color
- Show Strong / Weak Highs & Lows
- Show Equal Highs & Lows
- Equal High/Low Confirmation
- Equal High/Low Sensitivity

### EMA Trend Bias

This group replaces the plain `Trend` or `Triple EMA` naming. It makes clear that the EMAs are used for directional bias.

Settings:
- Show EMA Trend Bias
- Fast EMA Length
- Fast EMA Color
- Medium EMA Length
- Medium EMA Color
- Slow EMA Length
- Slow EMA Color

### Smart Money Zones

This group contains the core SMC zone tools from the Lux-style additions and Nexus zone logic.

Settings:
- Mode
- Style
- Show Swing Points
- Swing Points Length
- Show Internal Order Blocks
- Internal Order Blocks Shown
- Show Swing Order Blocks
- Swing Order Blocks Shown
- Order Block Filter
- Order Block Mitigation
- Internal Bullish Order Block Color
- Internal Bearish Order Block Color
- Swing Bullish Order Block Color
- Swing Bearish Order Block Color
- Show Fair Value Gaps
- Threshold %
- Auto Threshold
- Unmitigated Levels
- Mitigation Levels
- FVG Timeframe
- FVG Extend
- Dynamic FVG
- Bullish FVG Color
- Bearish FVG Color
- Show FVG Dashboard
- FVG Dashboard Location
- FVG Dashboard Size
- Show Premium / Discount Zones
- Premium Zone Color
- Equilibrium Zone Color
- Discount Zone Color

### Liquidity Sweeps

This group contains liquidity sweep pivots, sweep areas, intrabar precision, filtering, and buy-side/sell-side styling.

Settings:
- Show Liquidity Sweep Levels
- Liquidity Pivot Lookback
- Sweep Zone Source
- Use Intrabar Precision
- Intrabar Timeframe
- Filter Sweeps By
- Filter Threshold
- Show Buy-Side Liquidity
- Buy-Side Line Color
- Buy-Side Area Color
- Show Sell-Side Liquidity
- Sell-Side Line Color
- Sell-Side Area Color
- Liquidity Label Size

### Sessions

This group keeps session controls together.

Settings:
- Show Session Markers
- Show New York Session
- New York Session Time
- New York Session Color
- Show London Session
- London Session Time
- London Session Color
- Show Asia Session
- Asia Session Time
- Asia Session Color
- Show Session High / Low Lines
- Session Line Extension

### Candlestick Patterns

Use the full name, not `Candles`, so the group is clear in TradingView.

Settings:
- Show Candlestick Patterns
- Hammer
- Inverted Hammer
- Shooting Star
- Hanging Man
- Bullish Engulfing
- Bearish Engulfing
- White Marubozu
- Black Marubozu
- Bullish Pattern Color
- Bearish Pattern Color

### Trade Readiness Table

This group contains only table and readiness-model controls.

Settings:
- Show Trade Readiness Table
- Show Detailed Checklist
- Table Position
- Table Text Size
- Ready Score
- Setup Timeframe
- Trigger Timeframe
- Sweep Valid For
- Structure Sensitivity

## Naming Rules

- Prefer direct trading language over implementation names.
- Keep labels short enough for TradingView's settings panel.
- Use tooltips for definitions and strategy context.
- Use consistent verbs: `Show`, `Use`, `Filter`, and `Set` only where useful.
- Prefer `Buy-Side` and `Sell-Side` in liquidity labels instead of generic top/bottom naming.
- Prefer `Bullish` and `Bearish` in color labels where direction matters.

## Implementation Notes

- The change should be mostly input label/group/tooltip edits.
- Constants for group names should be centralized near the top of the Pine file.
- Inline pairings should be preserved where they improve compactness, especially color pairs and enabled/count pairs.
- Any renamed input variable should avoid changing downstream logic.
- If TradingView treats renamed inputs as new user settings, this is acceptable because the requested outcome is a cleaner settings page.

## Validation

After implementation:
- Run `scripts/validate-pine.sh src/nexus-indicator.pine`.
- Run the TradingView MCP static analyzer.
- Attempt the TradingView server-side Pine check if the MCP endpoint is reachable.
- Confirm no defaults or color values changed unintentionally by reviewing input declarations.

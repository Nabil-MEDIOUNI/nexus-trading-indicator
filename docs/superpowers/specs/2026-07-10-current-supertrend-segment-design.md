# Current Supertrend Segment Design

## Goal

Show only the currently active Supertrend regime, beginning at the most recent bullish or bearish reversal. Hide every earlier Supertrend segment while retaining the active regime's matching highlight.

## Scope

- Keep the existing ATR calculation, source, multiplier, direction logic, colors, module toggle, and highlighter toggle unchanged.
- Replace only the Supertrend rendering implementation.
- Add no new user-facing settings.
- Leave all other Nexus modules unchanged.

## Rendering

The indicator will collect Supertrend and ohlc4 chart points for the active regime. When supertrend_dir changes, it will clear both point collections before adding the new regime's first point.

On the chart's last bar, Nexus will recreate:

1. One open polyline for the active Supertrend line.
2. One closed polygon tracing the Supertrend points and returning along the reversed ohlc4 points, using the existing translucent trend color as its fill.

The polygon border will be transparent so the visible boundary remains the dedicated two-pixel Supertrend polyline. When Supertrend or highlighting is disabled, its corresponding drawing is deleted.

## Lifecycle And Limits

Only the two current Supertrend drawing objects are retained. Recreating them on the last bar supports live updates without accumulating historical objects. Point collections are cleared at each reversal, so old regimes cannot remain visible or interfere with the current one.

## Verification

- Compile the complete Nexus script in TradingView with zero Pine errors.
- Confirm a bearish active regime shows only its latest red line and red highlight.
- Confirm a bullish active regime shows only its latest green line and green highlight.
- Confirm toggling the module or highlighter removes the corresponding drawing.
- Confirm prior Supertrend regimes remain hidden after chart reload and during live-bar updates.

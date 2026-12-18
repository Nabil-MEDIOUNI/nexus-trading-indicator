# The London family card

Written on 13 December 2026, from your answers of 12 and 13 December (LAB.md Step 2). Every choice is fixed before any
count. A change after a result is a new version, with its reason, and the old one stays.

## Version 2, 18 December 2026

Your word of 18 December: "card v2 with seven for counting and four for batch". The reason: you do not trade charts full
of gaps, and the gap check of 13 December (sheets 2.2) shows which markets are whole.

- **Counting** (the outcome sheets, the cone of the playground, every look and try from now on): the seven markets with
  the fewest gaps, BTC, ETH, SOL, XRP, DOGE, ADA and LTC. 77 to 99 in 100 of their minutes from 00:00 to 14:30 UTC had a
  candle in the last Study year. The rest had 73 or fewer.
- **Your blind batches** (batch 1, 2 and 3): the four whole markets, BTC, ETH, SOL and XRP, on a day whose chart was
  whole in the month before it: 90 in 100 of the minutes from 00:00 to 14:30 UTC had a candle in the 30 days before.
  Known before the morning. A market may come back, never on a date already dealt.
- **Nothing else changes.** The setups, the lines, the touch, the boxes and the labels stay as version 1 wrote them.
- **What it costs.** Fewer cases. On the facts half, before the usual exclusions: Early Sweep 2,456 on the seven (8,262
  used on every market), London Sweep 1,064 (3,370 used), Late Sweep 459 (1,521 used).
- **Version 1** counted every market of your list with a whole Asia session that day. Its sheets of Step 4 stay as they
  are. Batch 1 of London Sweep as version 1 dealt it, never traded, is kept aside (5.1-batch1-london.v1.json), and none
  of its days is dealt again.

## The idea

An Asia line is taken. Then you trade. No side is written: going on or coming back comes out of the count.

## The setups, in the order they are worked

1. **London Sweep.** Both Asia lines are alive at the London open. One is first taken in London, 08:00 to 11:00.
2. **Early Sweep.** A line is first taken from the Asia close to the London open, 06:00 to 08:00. The touch is context.
   The watch starts at 08:00, and each case says where price stands then: still beyond the line, or back inside the box.
3. **Late Sweep.** Both lines are alive at 11:00. One is first taken from 11:00 to 15:30.

The 1m candle that opens on the hour belongs to the later box. In the weeks the US and Europe change clocks on different
dates, every box is one hour earlier: 05:00 to 07:00, 07:00 to 10:00, 10:00 to 14:30. The clock is worked out from each
date by itself (`research/lab/clocks.js`).

## The lines and the touch

- **The lines.** The Asia high and the Asia low, fixed at the Asia close, 06:00. The lines of today only.
- **Taken.** A 1m candle reaches the line. A price exactly at the line takes it. A touch is a touch, and TradingView and
  the Cockpit must draw it the same way (a tested change, below).
- **The yardstick.** The Asia range, high minus low.
- **How often.** One case at most for a market and a day, in one setup.
- **An inside morning.** No line taken by 15:30. No case.

## What is measured after a touch

- **The two distances.** A quarter of the Asia range, beyond the line and back inside. The one reached first is the
  outcome: went on, came back, neither, or order unknown (one minute reaches both). Step 4 also shows one step smaller
  and one step larger.
- **How long.** From the touch, or 08:00 for an Early Sweep, to 23:59. Read twice: at the New York AM open (15:30, or
  14:30) and at 23:59. Nothing of the facts after 23:59.

## A trade, from Step 5 on

- **The end of an entry.** An order not filled by the New York AM open is cancelled. You may move it to 23:59 once, in
  Step 5. You do not expect to: it is a morning family.
- **The end of a trade.** Its stop or its target. Its two orders rest at Kraken and never move. Nothing is closed by hand
  or by the clock. A trade open at 23:59 runs on, the next day if it must.
- **The style.** Day trading. A trade is expected to end within 24 hours. The lab counts the ones that run longer, and
  closes none.
- **Your time.** 2 minutes from the forming alert to your orders resting at Kraken. A fill sooner is a trade you cannot
  take: shown, never played in the accounts.
- **Judged on the trades you can take.** A variant whose result lives in the fills too fast to take is parked. Each
  variant's sheet shows its formings and what became of them (filled, called off, expired), and its results by the time
  from the forming alert to the fill.

## The labels, each shown apart and never a filter

- **Markets.** Version 2: the seven for counting, the four for your batches (above). In each, a market counts on a day
  with a whole Asia session. Version 1: every market of your list with a whole Asia session that day. A quiet minute is no hole. A silence of the
  exchange is: a morning with one before the touch is unknown, and left out.
- **Young.** A market's first 90 days after its first trade on Kraken.
- **Weekend.** A Saturday or Sunday morning, Berlin date.
- **Thin.** A quarter of the Asia range under 5 ticks.
- **Late.** A touch in the last hour of Late Sweep, 14:30 to 15:30.
- **At the line.** A touch exactly at the line. Every one is listed. The platform takes it as the lab does since 13
  December (item 1 below).
- **No side, both taken, both sides.** One candle took both lines. Or both before 08:00. Or the other line later, to 23:59.
- **The bias.** The swing direction on the daily, the 4H and the 1H at the last candle closed before the touch: with,
  against or mixed. Recorded beside it as plain facts, with no group: the swing, the internal structure and the EMA
  channel on the 5m, 15m, 1H, 4H and daily. Your full reading comes from the replay, later.
- **The levels.** For the previous day and the liquidity levels, where each sits at the touch: beyond the line and live
  (near within half an Asia range, or far), at the line (within a tenth of the Asia range), already taken during Asia,
  already taken before Asia, or none on that side. The previous 4H is recorded only: in summer it is Asia itself.
- **The previous day.** The exchange day, 00:00 to 24:00 UTC, as your chart draws it.

## The span, the proof and the replay

- **The span.** Study on the whole history back to 2013, its four recent years shown apart. Check on those four years.
- **The proof.** Your decision of 2 December: Approved on its history, by Gates 1, 3, 4 and 5, then the bridge test.
  Gates 2 and 6 keep growing, watch, and never approve.
- **The replay.** A quick page of the lab, built on the platform's own chart, engine and candles. Each blind morning
  opens at the touch, the setup named, as an alert would say it live. It plays to 23:59, and an open position on to
  its stop or its target. The Simulator is not changed for the lab (your word of 13 December).

## The map

`research/lab/family-map.js` puts every morning of a market in one box: no box, unknown, inside, Early, London or Late.
The box is the minute of the first touch, so one morning cannot land in two. The one reader knows a touch at the close of
its 5m candle, and the alert leaves 40 seconds later. A touch known only when the window ends has no trade.

Its tests (`research/lab/tests/family-map.test.js`) answer every hand-made case of LAB.md, A to N, and the edge cases. On
your three mornings it gives 10 December Early Sweep at 06:03 (back inside at 08:00), 11 December London Sweep at 08:48,
24 November Late Sweep at 11:53.

## What the lab must build or gain for this family

Your word of 13 December: the lab leverages what the platform already has (its chart, its indicators, its engine, its
candles, its strict player) and builds quick pages of its own where a step needs one. The Simulator is not improved for
the lab. What the lab learns may inspire it later.

Each item is tested before the step that needs it. None touches your desk on 1111.

1. **A touch at the price ends a line.** Done 13 December (cb56acf, on `lab`): `indicator/nexus.pine`,
   `cockpit/engine/nexus-overlay.js` and `cockpit/engine/map-events.js` end a session line at a touch at its price, as
   the lab's map does. The market map's version changed, so the desk rebuilds its stored map in the background. The new
   script goes into TradingView when you choose.
2. **The lab's replay page.** Your blind mornings, opened at the touch, on the platform's chart. It deals Study days
   only, never a Check week or the blind year. It saves your decision before the rest of the day is shown, and plays a
   position to its stop or its target. Before your first blind batch.
3. **Paths to 23:59.** In the lab, on the same code. Before Step 4.
4. **The forming sheet.** Each variant's formings and what became of them, and its results by the time from the forming
   alert to the fill. Before Step 5 locks a variant.
5. **Kraken's day from 00:30 UTC** for the day loss limit, in the lab's play of the accounts. Before Step 7.
6. **The ledger of tries, and windows that come back,** in the lab. Before the steps that use them.
7. **The family report** is identical to your mock page (the idea, the plan and the tools tabs), each part's mock
   numbers replaced by the real ones. When it starts being built is your call. Until then every step saves its real
   data as sheets, so nothing is lost.
8. **Your lists, apart from the family.** The watchlist and the search list ordered by you and the most traded markets
   first, reordered by dragging and remembered, no "Majors" and "Altcoins" headers, clearer labels and separation, coin
   logos. The logos need your choice of where they come from, because no picture goes into git.

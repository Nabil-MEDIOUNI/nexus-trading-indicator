# The trader's ideas, one at a time

Each idea lives in its own folder here, everything of it in one place: `prompt.md` (the trader's words), `rules.md`,
`map.md`, `ledger.md`, `progress.md`, the rounds and the report. A confirmed idea is `idea-<nn>`, an experiment `play-<name>`
with the same files, worked on its own branch in its own folder beside the main folder (`<workspace>/play-<name>/`), and
brought into the main folder only when the trader confirms it. Its code is `cockpit/research/ideas/<idea>/`, its data `%LOCALAPPDATA%/nexus-trading-indicator/<idea>/`.

| Idea | The event | State |
|---|---|---|
| [1](idea-01/report-phase8.md) | London touches an untouched Asia level (2026-11-07) | Done for now (phase 8, 2026-11-08): the book B5 of three categories (the fake move continuation, the pullback reversal, the 15m reversal off straight days), 106 trades a year, 55.9 percent, +0.245R, 21 accounts passed and 1 failed, above 0R in every period. Straight days are noise. The road: its `ledger.md` and `report-phase8.md`. The bar is in [the-bar.md](../the-bar.md) |
| 2 | Waiting for the trader's event | Starts from the template, its book posted beside idea 1's with `cockpit/research/ideas/lib/post_books.py` |

Two earlier studies of London (2026-11-06) ended with no setup and no lead that trades: London leans to continuation a few points
over a random entry, the Nexus levels hold the pullbacks no better than chance, and every setup tried failed an unseen
period or faded. Their code and data were removed on 2026-11-08. Their lessons below remain, and the event table code idea 1
shares with them (`cockpit/research/ideas/idea-01/event/`).

## The lessons every idea keeps (learned on the two earlier studies, the methods hold even where the event was wrong)

1. **The event as the trader says it, every level.** Test the trader's own example days both ways: one that must be an event
   and one that must be set aside.
2. **Known at the moment means closed before it.** A touch in the same minute as the event is not known at the event (the
   wide reach and SMT leaked that way). A gap's first return is read on candles closed before the moment, never on the 5m
   candle that holds later minutes. Read the chart's drawings through `engine/drawn.js` (`fvgShown`), as the chart does.
3. **The cut test** (every candle after the moment removed, the same line) on 1,000 events, and a second reading of 1,000
   events from the words alone, before any number is read.
4. **The p values from whole days.** The coins of one day move together: about half as many independent events as events.
   A binomial p on events made two readings look like survivors that were not.
5. **The random baseline must know only what the trade knows.** A random minute before the event knows the future (the touch
   will come). Draw it after the event's moment, read it against the same level.
6. **An order must be one a trader can place.** A sell limit under the price fills at once: a return to a level from above is
   a stop order.
7. **The stops of the first studies sat inside the event's normal swing** (a median 1.2 to 1.3 Asia ranges both ways within
   the day): 50 to 68 percent of the losers were stopped before running 0.5R. Read where price goes before placing a stop.
8. **The random baseline must not share the event's fixed prices.** A random minute raced against the event's own two
   prices copies the event's label whenever it falls before the decision. Race it from its own price (an earlier study's doubt).
9. **Read the event's geometry before building families.** The anatomy grid (every stop against every target from the
   entry, against a random minute) shows which R the event can pay at what rate, and a structure test (a stop just behind a
   level against just in front of it, against the same distances from a random minute) shows whether the chart's levels
   hold price. On an earlier study neither the stop, the entry nor the target was the problem: the event's direction was.
10. **One correction over every try of the idea**, the map, the dividers, the anatomy and the cards together, and read the
   clock before writing a time.
11. **A context found on the learning years must be tested on the sealed year before anyone trusts it.** An earlier study's best
   (+0.26R a trade, every year positive in both records) earned +0.01R on the year it never saw.

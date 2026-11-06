# The trader's ideas, one at a time

| Idea | The event | State |
|---|---|---|
| 1 and the Asia level study | London reaches an Asia level | Void (only the reached level was checked untouched before London) |
| 2 | Both Asia levels untouched from Asia's close to London's open, then London reaches one of them, every entry inside London | Studied 2026-11-06, no setup that trades now. London leans to continuation a few points over a random entry, the Nexus levels hold the pullbacks no better than chance, every setup tried either failed an unseen period or faded since 2025. The best lead, from the trader's reading: the 15m break with the 1H swing and the 5m RSI under 60 (setup C), positive 2022 to 2026, negative 2019 to 2022, waiting for a forward test. Its code: `cockpit/research/ideas/idea-02/` |

## The lessons every idea keeps (learned on the first two studies, the methods hold even where the event was wrong)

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
   prices copies the event's label whenever it falls before the decision. Race it from its own price (idea 2's doubt).
9. **Read the event's geometry before building families.** The anatomy grid (every stop against every target from the
   entry, against a random minute) shows which R the event can pay at what rate, and a structure test (a stop just behind a
   level against just in front of it, against the same distances from a random minute) shows whether the chart's levels
   hold price. On idea 2 neither the stop, the entry nor the target was the problem: the event's direction was.
10. **One correction over every try of the idea**, the map, the dividers, the anatomy and the cards together, and read the
   clock before writing a time.
11. **A context found on the learning years must be tested on the sealed year before anyone trusts it.** Idea 2's best
   (+0.26R a trade, every year positive in both records) earned +0.01R on the year it never saw.

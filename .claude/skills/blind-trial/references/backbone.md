# The backbone: each concept taught and tested alone

The trader, 24 December 2026: "Concepts to be used are to be taught and tested so each has to be tested separately, confidence and trust about reading chart
and drawings is something and then top down analysis and nexus indicators are after, we need backbone confirmed."

So the order is fixed, and nothing later starts before what it stands on has passed:

| Step | Concepts | Nexus on the chart |
|---|---|---|
| 1 Reading | candle, extremes, break, gap, zone | hidden |
| 2 Drawing | draw | hidden |
| 3 Nexus | levels, session, ema | shown |
| 4 Top down | the four timeframes together, one bias | shown |
| 5 A and B | `ways`: two ways from a place, and which event ends one | hidden, so nothing covers the drawing |
| 6 A whole day | the rounds of [training.md](training.md) | shown |

**Passed:** 19 of the last 20 right, on charts never seen, by a fresh reader who had only this page. So the page is tested as much as the reader.
A miss is looked up in the candles. Then either the reader slipped (its line goes under "Slips"), or the words below allow two answers (the words are mended, the
count starts again), or the key is wrong (a test comes first).

Why parts first: training parts apart works where the parts follow each other, as they do here, and not where they are done at the same moment
([a review of 37 studies](https://journals.sagepub.com/doi/10.1177/0018720812451994)). So step 4 and 5 are tested as wholes, never taken for granted from 1 to 3.
Why by eye first and then by numbers: a model often cannot read candles off a picture reliably ([study](https://arxiv.org/pdf/2610.16587)). The eye finds, the numbers settle.
Both are kept, so we know how far the eye can be trusted.

## The drill

`python cockpit/lab/drill.py ask CONCEPT` moves your desk to a random moment and asks. Look at the chart. `eye JSON` is your answer from the picture alone.
Only then `python cockpit/tools/playground.py candles TF N`, and `say JSON`. It says right or wrong and shows the key. After a miss, say in one line what you saw and what was there.
A day asks a concept once on each timeframe, then another comes. Open the address once only: the page follows. A moment where the printed numbers cannot settle the answer is never asked.
**Over and under are strict: an equal price is neither.** **Only closed candles count.** On the timeframe of the question the newest candle `candles` prints is closed. In `topdown` the last line of 1d, 4h and 1h may still be open: when its time plus its length lies after the moment, leave it out. Never use `read`, `near`, `map`, `zone`, `script` or `watch` in a
drill: they hold the answer.

## The words

**candle.** The last closed candle. `side`: up when it closed over its open. `past`, against the candle before it, the first that fits:
closed over (its close is over that candle's high), closed under, both wicks (it went over the high and under the low and closed inside), wick over, wick under, inside. A close decides, a wick only tried.

**extremes.** The highest high and the lowest low of the last 48 closed candles, counted as printed: a quiet market has candles missing, so never by the hour.

**break.** A swing high is a candle whose high is not under the one before it and is over the one after it.
An equal high before it is fine, an equal high after it is not: of two equal highs side by side the later one is the swing. It is known once the one after it closed. A swing low the
other way round. Only the newest swing high and the newest swing low stand. A break: a candle closes over the newest swing high while the close before it was not over it. Each swing breaks once.
The same downwards. Each close does two things, in this order: first it makes the
candle before it a swing, if that is one, and from then on the older swing of that side no longer counts. Only then is it measured against the newest swing high and the newest swing low. So a close over an old swing
high is no break when the same close made a higher one known. It may break the other side. `kind`: CHoCH when the break before it went the other way, BOS when it went the same way. `line` is the swing's price.
To find it: start at the newest candle and go back until a close passes the swing that stood then. That gives the line. Then go on back to the break before it: its direction decides the kind.
Check every candle against both its neighbours: a swing can be one small candle, and one not seen gives the wrong line or the wrong kind.

**gap.** Three candles in a row. Up: the third's low is over the first's high, the gap lies between. Down: the third's high is under the first's low. In a drill it counts from a quarter of an average candle (`ask` says how big that is), on a whole day from the size in `his-trades.md`.
Look at every three in a row from the newest back, both ways up and down: the first that counts is the answer. The newest one whose third candle is in the last 48, filled or not. `high` and `low` are its edges.

**zone.** The nearest demand and the nearest supply the trader's way, on the chart's timeframe:
1. A candle comes in with force: it closes past the whole candle before it, wick included, up or down.
2. Price pauses, any number of candles, until one closes past the near edge. That one leaves. A close past the far edge first: no zone.
   Which way the candle that came in ran is its body: rose when it closed over its own open, fell when it closed under it, whatever it closed past.
   When it ran the other way (a demand: it fell), price may also leave at once, with no pause. When it ran the same way (a demand: it rose), a pause must follow: if the very next close
   is already past its near edge, that candle gives no zone, and the next one is tried.
3. The near edge (a demand: the top) is the highest high of the pause. The high of the candle that came in counts too when it rose, or when there was no pause. When it fell and a pause followed, its high does
   not count: never the long body. The far edge is the furthest far wick of all: the one that came in, the pause, the one that leaves. A supply is the same upside down.
   When several candles could be the one that came in before the same leaving candle, take the earliest that gives a zone no taller than rule 4 allows, whether or not price has gone far enough yet.
   Check every close against both edges as they stand by then: each wick of the pause moves them. The far edge starts at the far wick of the candle that came in, so the very next close can already end it.
4. It counts once price went half an average candle (`ask` says how big) away from the near edge. The leaving
   candle's own wick counts, and the newest closed candle may be the one that leaves. A zone taller than 2.5 average candles is none, by the average `candles` prints beside the last candle before the one that leaves.
5. It is over when a wick goes through its far edge, or when a newer one (its leaving candle came later) lies wholly inside it and has itself gone its half candle. Look for tiny ones too: one candle and the next can be enough. Once over, it stays over, even when the newer zone breaks later.
Of what stands: the demand with the highest near edge whose far edge is under price, the supply with the lowest near edge whose far edge is over price, both from the last 200 closed candles.
Many a miss was a nearer one not seen: go back from the newest candle, and ask at each strong close which pause it left. Price may stand inside. `null` when there is none.

**draw.** The same two zones, drawn as places on the question's timeframe, and nothing else:
`python cockpit/tools/playground.py show '{"places": [["demand", "1h", "d-1 Mon 14:00", HIGH, LOW], ["supply", "1h", "d-2 Fri 09:00", HIGH, LOW]]}'`. The time is the open of the candle that came in, as `candles` prints it. One that does not exist is left out.
Then look at the picture before you say drawn: each box starts at its candle, its edges lie on the wicks they were read from, both names can be read, nothing of an older question is left, the candles stay
readable. What the picture shows wrong is mended first. `say drawn` checks side, timeframe, first candle and both edges. A question comes only where the two do not lie on each other.

**Nexus shown.** For the next three the indicators are on ("Show all indicators" in the right click menu, the four that are off by default stay off). What stands for what: `PDH` and `PDL` yesterday's high and low, `P4HH` and `P4HL` the last
finished 4H candle's, the coloured boxes the sessions (on 30m and lower, no name on them: Asia pink, London blue, New York AM and PM orange, Lunch pale grey, told apart by the hour). P4HH and P4HL are drawn on 1H and lower only. The names of breaks (BOS, ChoCH) can lie on a box edge: zoom in before reading it, the green line the slow EMA 14, the red line the fast EMA 8 with the grey channel between them. The eye reads Nexus. `candles` checks it, but for the EMAs, which it does not print: there the picture
zoomed in decides, and a moment where a line is too close to call is never asked.

**levels.** `pdh` and `pdl`: the high and low of the chart's daily candle before today's. That candle turns at 01:00 Berlin in winter and 02:00 in summer. `state`, from the 1H candles closed since the turn:
not reached, closed back (a wick was past it, the last closed hour is not), closed past (the last closed hour closed past it).

**session.** `now`: the Nexus session running at this moment, or none. At the minute a session ends it is over. In winter and summer alike by Berlin: Asia 02:00 to 06:00, London 08:00 to 11:00, New York AM 15:30 to 17:00, New York Lunch 18:00 to 19:00, New York PM 19:30 to 22:00, one
hour earlier in the weeks when only one side changed its clock, every one of them: Asia 01:00 to 05:00, London 07:00 to 10:00, New York AM 14:30 to 16:00, Lunch 17:00 to 18:00, New York PM 18:30 to 21:00. At the minute a session
starts it is running, though its box comes with its first closed candle. `last`: the newest one that ended, with its high and low.

**ema.** The fast one is 8, the slow one 14, at the last closed candle. `fast`: over or under the slow one. `price`: the close over both, between, under both.

**topdown.** The daily and the 4H together, then the two places price can go to. Price is the last closed 15m candle. Look at the daily, the 4H and the 1H, in that order (`go --tf 1d`, and so on: the moment stays). The 15m comes last and only for the price.
1. `daily` and `four`: the way the newest break of that timeframe went (**break**). `bias`: that way when both agree, else split.
2. The places: every 4H zone that stands (**zone**: rules 1 to 5), whole. And every 1H zone that stands, but only where it touches no standing 4H zone, demand or supply: the higher timeframe gives the place.
3. `inside`: price stands inside a demand, a supply, both or none of those places, edges included.
4. `above`: the supply with the lowest near edge that lies wholly over price. `below`: the demand with the highest near edge wholly under it. Those two are the clean places for A and B. One that touches a place price stands in is left out: it is the same place, no target. `null` when none is left.
Each timeframe has its own average candle: `ask` prints the 4H's and the 1H's, for the half candle and for the 2.5 of a zone's height. Take 200 candles of the 4H and of the 1H: the right place can be weeks old.
Before you settle on a 1H place, go through every 1H close since its leaving candle once more: is there a newer, smaller one inside it or nearer? Three of the first four misses were that or an edge already passed.

**ways.** A and B at the place price stands in. First the whole of **topdown**, then:
1. `place`: the one place (4H, or 1H where no standing 4H zone is touched) price stands in, edges included. `null` when price stands in none: then nothing is drawn, `a` and `b` are `null` and `turn` is no. A moment inside two places is never asked.
2. **A, the place holds:** price turns there and goes to the clean place on its own side. In a demand to the near edge of `above`, its low. In a supply to the near edge of `below`, its high.
3. **B, the place breaks:** price goes through and on to the clean place behind it. In a demand to the high of `below`, in a supply to the low of `above`.
   No clean way: when a standing place on that way touches the one price stands in (a supply for a way up, a demand for a way down), price meets it first. Then that way is `null`, whatever lies behind.
4. A way counts only when it pays 1R or more, else it is `null`, as it is with no clean place. For A the risk runs from price to the far edge of the place, the reward from price to the target. For B the risk is the height of the place, the reward runs
   from the far edge to the target. (The far edge of a demand is its low, of a supply its high.)
   A zone is over, or has gone its half candle, only by closed candles of its own timeframe, even when a lower timeframe or the open candle is already past. Equal edges touch.
5. `turn`: did the 15m turn there already? Yes when its newest **break** goes A's way (up in a demand, down in a supply) and came after the last 15m close outside the place. That is what starts A. No in every other case.

What ends each, to say beside the drawing: a 15m close past the far edge ends A and starts B. A 15m close back past the near edge ends B. A zone itself is over only by a wick of its own timeframe, so when the 15m closed past a 4H edge and came back inside before that, the place stands again and A with it, and only a turn after that return counts. Neither way is preferred: the event decides.

While `turn` is no, A only waits: name it "A. waits for the turn". When it is yes, "A. the place holds". With B `null` say in words what ends A. When `turn` is yes and A is `null`, say "turned, but pays under 1R" or "turned, no clean way", on the chart itself when B is drawn alone (B's name: "B. only if it breaks").

Drawn: the place and the two targets as `places`, then `ways` from swing to swing, a leg, a smaller way back, a leg to the target's near edge. Both are always drawn (his word, 24 December), one that does not count says so in its name. On the 1H or the 15m, on the 4H when a target lies far. The first legs of A and B part at once, never both the same way. Draw only after `say`: `show` checks how it looks, never whether it is right.
`show '{"ways": [["A", "the place holds", [6, PRICE], [10, PRICE], [22, PRICE]], ["B", "the place breaks", [6, PRICE], [10, PRICE], [22, PRICE]]]}'` (candles ahead, price). It refuses what would be hard to read and says why.

## Results

| Date | Concept | Reader | By eye | In the end | What was wrong |
|---|---|---|---|---|---|
| 24 Dec, 00:37 | candle | 1 | 19 of 19 fresh | 19 of 19 | Passed, with the tie guessed right once |
| 24 Dec, 00:37 | extremes | 1 | 15 of 15 fresh | 15 of 15 | Not counted as passed: 5 of the 20 repeated |
| 24 Dec, 00:37 | break | 1 | 12 of 13 fresh | 13 of 13 | Not counted as passed: 7 of the 20 repeated |
| 24 Dec, 00:46 | gap | 2 | 14 of 20 | 17 of 20 | Not passed: 2 newer gaps not seen, 1 on the limit of the size |
| 24 Dec, 00:46 | zone | 2 | 5 of 20 | 14 of 20 | Not passed: 6 misses, 2 of them on a rule that gave nothing where a clean pause stood |
| 24 Dec, 00:58 | gap | 3 | 19 of 20 | 20 of 20 | **Passed** |
| 24 Dec, 00:58 | extremes | 3 | 20 of 20 | 20 of 20 | **Passed**, the eye helped by numbers of the same day |
| 24 Dec, 00:58 | break | 3 | 16 of 20 | 17 of 20 | Not passed: 2 small swings not seen, 1 on words that allowed two answers |
| 24 Dec, 01:05 | zone | 4 | 13 of 20 | 19 of 20 | **Passed**. One close past the far edge not seen (1H) |
| 24 Dec, 01:09 | break | 5 | 18 of 20 | 19 of 20 | **Passed**. Two equal highs side by side not seen as a swing (1H) |
| 24 Dec, 01:16 | draw | 6 | | 18 of 20 | Not passed: both misses on words that allowed two answers (which way a candle ran, no pause after one that ran the same way). In 11 of 17 pictures the C mark hid candles: moved beside the name |
| 24 Dec, 01:25 | levels | 7 | 20 of 20 | 20 of 20 | **Passed**, on 1H only |
| 24 Dec, 01:25 | session | 7 | 19 of 20 | 20 of 20 | **Passed**. By eye a BOS line taken for a box's edge |
| 24 Dec, 01:25 | ema | 7 | 20 of 20 | 20 of 20 | **Passed**, but price between the two never came up |
| 24 Dec, 01:33 | draw | 8 | | 19 of 20 | **Passed**. A tiny newer supply inside the drawn one not seen (1H). No C mark on a candle in any picture |
| 24 Dec, 01:37 | topdown | 9 | 0 of 10 | 6 of 10 | Not passed. Daily, 4H and bias right 10 of 10. Three slips on small 1H zones, one on the 4H's average candle, which `ask` did not print. In 4 of 10 a target touched the place price stood in: left out from now on |
| 24 Dec, 01:59 | topdown | 10 | 0 of 20 | 20 of 20 | **Passed** on 20 days. By eye the directions 15 and 17 of 20, the edges never: the numbers settle every place |
| 24 Dec, 02:24 | ways | 11 | 4 of 20 | 20 of 20 | **Not counted as passed.** No place in 12, B never, the turn never: left to chance the questions tested half of the words. Now every kind is dealt. In 5 of 5 drawings the name of A lay on the target's edge: moved |
| 24 Dec, 03:02 | ways | 12 | 0 of 18 | 16 of 18 | Not passed. Every kind came up. Two slips: a 4H zone ended too early, a nearer 4H place left out of the answer. Stopped at 18: the desk had no new day left. Once A ran through a standing demand the picture did not show: such a way is none from now on |
| 24 Dec, 03:37 | ways | 13 | 2 of 20 | 20 of 20 | **Passed**: 3 no place, A in 6, B in 8, the turn in 9. Ten drawings, no name, line or C on a candle. In 1 the target box was missing on the 4H, because it was a 1H zone |

**Step 5, A and B, is passed.**

**Step 4, top down, is passed.** What the reader found weak for trading, open for step 5: a target 0.04 away, one 0.21 tall, one 9 percent away, and no place on the side of the bias.

**Step 2, drawing, is passed**: 15m 9, 1H 7, 4H 4 questions.

**Step 3, Nexus, is passed**, with what stands in the table. Nexus and the candles agreed on every level and session.

**Step 1, reading, is passed: all five concepts.**

## Slips

- A swing low that was over the low before it, so no swing (break, 15m). The line was right, the kind wrong.
- The day label stands at 01:00 or 02:00 Berlin, where the daily candle turns, not at midnight. Never count hours from it.
- A newer gap not seen, twice (1H). Go triple by triple from the newest back.
- A close past the far edge not seen, so a pause taken that had already ended (zone, 15m).
- The leaving candle's own wick left out of the far edge (zone, 4H).
- A small swing low not seen, twice (break, 15m): once the line was wrong, once the kind.
- A tiny newer zone inside the older one not seen, so the older one drawn though it was over (draw, 1H).
- A zone ended too early: its far edge had moved with a later wick of the pause, and the close was held against the old one (ways, 4H).
- A nearer place in the notes and not in the answer (ways, 4H). Read the answer against the notes before it is sent.
- An old swing high taken after the same close had made a newer one known (break, 4H).

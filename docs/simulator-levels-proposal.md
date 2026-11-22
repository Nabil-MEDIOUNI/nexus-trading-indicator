# The Simulator's levels: moved by what the system knows, never by days played

Written 2026-11-22. The trader: "we move a level only if the system is confident with everything, we can't control it with
levels of days ... not every trade/day makes us use all tools or apply all concepts, it'll always be gaps in knowledge and
the idea is we make sure the system is fully aware and deeply knows everything i know".

This is mastery learning (Bloom: move on when the stage is mastered, not when the time is up) with knowledge tracing (a
running estimate, per skill, of how well it is known, updated by every observation). The learner here is the system, the
teacher is the trader.

## The knowledge map

Everything he knows is an item on the map. An item is a tool the Cockpit draws (market structure, CHoCH and BOS, the EMA
channel, fair value gaps, liquidity swings, the sessions, volume) or a concept he names in his own words in a talk.

Each item has facets: the situations it can be met in. They come from the platform's facts about the day, never from a
rule of his:

- the session (London, NY AM, NY PM, the ones between),
- the timeframe he used it on,
- the higher timeframe's direction then (up, down, ranging), read by the Cockpit's own structure,
- how it ended when he traded it (target, stop, no trade).

An observation is one use of an item on a day: a drawing the Simulator detects (its tool, its timeframe, where it sits) with
his words about it in a talk. Claude reads which item it is and he confirms it. Nothing goes on the map without his word.

## Confidence, per item

Two measures, both shown to him:

1. **Coverage.** Of the item's facets, how many have two confirmed observations or more. A facet with none is a gap, named
   in plain words: "Liquidity: never shown in NY PM with the 4H going down."
2. **Agreement.** Before he shows a moment, the system says what he would do with the item there (mark it or not, and
   where, take or skip). After he shows it, the guess is scored. Confidence is the lower bound of the 95 percent interval
   (Wilson) of its agreement over the last guesses, so a few lucky guesses never count as known.

An item is known when every facet is covered and its agreement's lower bound is at the bar (80 percent by default, a
setting of the course, shown on the path).

## Days that fill the gaps

The next day is no longer random. Among his unseen readable days, the Simulator picks one whose facts hold the most open gaps
(a London sweep with the 4H down, if that is missing). He can still pick any day himself.

## The levels, each opened by confidence

| Level | What must be known before the next opens |
|---|---|
| 1. How you read | Every tool he uses: covered in its facets, and the system marks what he would mark |
| 2. When you act | His decisions: the system says take or skip at a moment, and where the stop and target go, before he shows it |
| 3. Your setups | His concepts, grouped by his reasons into setups he names: each setup finds his own trades again |
| 4. Unseen days | The same, on days neither has seen and on days that come back unannounced: his setups hold |
| 5. The account | Played as the Kraken account (+10 percent passes, -6 percent ends it, a day losing 3 percent ends it) |

No count of days moves a level. A level can take ten days or sixty: the map says what is left.

## On the path

- The level he is on, named at the top, with its map: each item a circle filled by its confidence, like Duolingo's skill
  crowns. A gap is a ring he can open: it says what is missing and starts a day that holds it.
- A review (the book) after a few days: Claude's recap of what it learned, item by item, for him to correct.
- A checkpoint (the chest) at the level's end: the full map, every item known, for him to confirm before the next opens.

## The day

The Reviews trade page: the course's days in the list, the day's positions and talks in the panel, the Chart page's chart and
replay. The replay is free in both directions. No timeline of sessions, no close icon, no stop at a session.

## Build order

1. The day in the Reviews frame, the session timeline and the stops removed.
2. Detection: each drawing read as a tool with its timeframe, session and the higher timeframe's direction. Done on the
   server, 2026-11-22 (`server/simulator_knowledge.py`): a drawing keeps `tf` and `at`, and the round's `proposals` say
   each reading in one plain line. He answers with `POST .../rounds/<id>/answers` (`drawing.answered`): yes confirms it,
   other keeps his words as a concept of his own.
3. The map: items from detected drawings and his confirmed words, facets, coverage, gaps. Done on the server
   (`GET /api/v1/courses/<id>/knowledge`). A facet is a pair of his session and the 4H swing (up, down, range). The
   timeframe is kept with each observation and said in its line.
4. Guesses and agreement, with the Wilson bound. Done on the server, read from the events in order: a guess at a session
   start only uses answers written before the day reached it and drawings saved before it began.
5. Days chosen to fill gaps. Done on the server: a deal weighs the plain draw and a seeded sample of up to 20 days, with
   at most 8 reads of the facts.
6. The path: levels, the map's circles, gaps, reviews and checkpoints.
   The review is done on the server (`server/simulator_review.py`). It is due once 5 drawings or more were answered
   since the last one (`REVIEW_EVERY`, never days), and `GET .../knowledge` says so in `review`. `POST .../reviews` asks
   Claude for a recap from his confirmed lines and his words only (`review.written`, once per key, stoppable). He
   corrects an item with `POST .../reviews/<id>/corrections` (`review.corrected`, once per item). His correction is the
   item's `his_words` on the map and is given to Claude in every later talk and review. A round's `expect` names the
   items the map's guess expects him to mark in his next session, from drawings saved before its start only.
7. Claude plays it on the desk at 1112 and writes the report.

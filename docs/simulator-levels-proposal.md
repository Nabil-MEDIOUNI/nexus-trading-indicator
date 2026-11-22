# The Simulator's levels: moved by what the system knows, never by days played

Written 2026-11-22. The trader: "we move a level only if the system is confident with everything, we can't control it with
levels of days ... not every trade/day makes us use all tools or apply all concepts, it'll always be gaps in knowledge and
the idea is we make sure the system is fully aware and deeply knows everything i know".

This is mastery learning (Bloom: move on when the stage is mastered, not when the time is up) with knowledge tracing (a
running estimate, per skill, of how well it is known, updated by every observation). The learner here is the system, the
teacher is the trader.

## The knowledge map

Everything he knows is an item on the map. An item is a tool the Cockpit draws (market structure, CHoCH and BOS, the EMA
channel, fair value gaps, liquidity swings, the sessions) or a concept he names in his own words. Volume is drawn on the
chart but no drawing marks it, so it is no item: it could never be observed. When his own words name a tool ("15m fair
value gaps", "FVG", "Liquidity": the case, a plural and a timeframe in front do not count), the answer counts for that tool,
never as a second item.

Each item has facets: the situations it can be met in. They come from the platform's facts about the day, never from a
rule of his:

- the session (London, NY AM, NY PM, the ones between),
- the timeframe he used it on,
- the higher timeframe's direction then (up or down), read by the Cockpit's own structure. Its swing bias is held from
  one break to the next (`engine/market.js`), so it is up or down on every 4H with history. A ranging 4H is never met, and
  no facet counts it,
- how it ended when he traded it (target, stop, no trade).

An observation is one use of an item on a day: a drawing the Simulator detects (its tool, its timeframe, where it sits) with
his words about it in a talk. Claude reads which item it is and he confirms it. Nothing goes on the map without his word.
An observation counts while its drawing stays where it was read: a drawing he removes takes it off the map, a drawing he
moves more than 0.15 percent is read again and asks for a new answer.

## Confidence, per item

Two measures, both shown to him:

1. **Coverage.** Of the item's facets, how many have two confirmed observations or more. Only an item he has used has
   facets, and only in his own sessions (a session he has marked anything in). A tool's facet is met where the facts at
   the session start had the tool, a concept's at every session start of his. A facet met with no observation is a gap,
   named in plain words: "Liquidity: never shown in NY PM with the 4H going down."
2. **Agreement.** Before he shows a moment, the system says what he would do with the item there (mark it or not, and
   where, take or skip). After he shows it, the guess is scored. A guess is made only after 3 sessions like it have passed
   (`MIN_CHANCES`): with less history there is no guess, never an even chance read as yes. Only the guesses where he marked
   the item or the system said he would are scored: a right "he marks nothing" is easy, and many of them once made an
   item known on two observations (the playthrough of 2026-11-22, B1). Confidence is the lower bound of the 95 percent
   interval (Wilson) of its agreement, so a few lucky guesses never count as known.

An item is known when every facet is covered, its agreement's lower bound is at the bar (80 percent by default, `BAR`)
and it has 10 confirmed observations or more (`MIN_OBS`, beside the bar in `server/simulator_knowledge.py`, and given
in the map's answer as `min_observations`). Since only his marks and the system's yes guesses are scored, an item needs
about 16 scored guesses to pass the bar, so the minimum mostly guards a bar set lower.

## Days that fill the gaps

The next day is no longer random. Among his unseen readable days, the Simulator picks one whose facts hold the most open gaps
(a London sweep with the 4H down, if that is missing). He can still pick any day himself.

A deal weighs the plain draw and a seeded sample of 19 more days. Each day is read once, at the start of the first of his
sessions with a gap: the 4H swing there (held from break to break, so it tells the day) and the tools there. The reads
run 4 at a time, and the gaps and the days together get 1.5 s (`DEAL_SECONDS`): a day not read by then is passed over,
and its read goes on to fill the cache for the next deal.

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
5. Days chosen to fill gaps. Done on the server: a deal weighs the plain draw and a seeded sample of up to 20 days, one
   read each, 4 at a time, in 1.5 s.
6. The path: levels, the map's circles, gaps, reviews and checkpoints.
   The review is done on the server (`server/simulator_review.py`). It is due once 5 drawings or more were answered
   since the last one (`REVIEW_EVERY`, never days), and `GET .../knowledge` says so in `review`. `POST .../reviews` asks
   Claude for a recap from his confirmed observations summed up per item (how many, by session and 4H, by timeframe, and
   his words with how often), so a review does not slow down as answers grow. The prompt says the items are counted as the
   map counts them, so a review never says two items are merged while the map keeps them apart (`review.written`, once
   per key, stoppable). He
   corrects an item with `POST .../reviews/<id>/corrections` (`review.corrected`, once per item). His correction is the
   item's `his_words` on the map and is given to Claude in every later talk and review. A round's `expect` names the
   items the map's guess expects him to mark in his next session, from drawings saved before its start only.
7. Claude plays it on the desk at 1112 and writes the report.

## A position's fill

A position fills at the open of the minute after it is placed, as the strict player (`position_result.play_strict`)
fills every position, and its R is measured from that fill. Once that minute has closed, the round's position gives
`fill` (on the chart's scale) and `filled_r` (the target's R from the fill) beside `entry` and `target_r`, so the page can
say what was paid. Both are null before that minute has closed, and `filled_r` is null when the fill is beyond the stop or
the target (no trade).

## Blind times

Not built yet. Every time the API gives is a true epoch time (the round's moment and end, the candles, the positions, the
drawings), so the date of a blind day can be read from any answer in the browser's network panel. The page never shows it.

The design: each round keeps a shift of a whole number of weeks, drawn when it is dealt (seeded by the course and the
deal's key, so a retry deals the same shift) and kept only on the server. Every time leaves the server with the shift
added (the round's `moment` and `end`, every candle's open time, a position's `at` and its result's `closed_at`, a
drawing's `at` and its points' `t`) and comes in with it taken off (a move's `to`, the candles' `from` and `to`, a
position's `at`, a talk's `at`, a drawing's `at` and points). The facts, the minutes and the player keep reading true
times, so nothing about lookahead changes: a shift moves the labels, never which candle closed by the moment.

A whole number of weeks keeps the weekday. It keeps the Berlin clock only when the true date and the shown date have the
same Berlin offset and the same New York offset, since the page works out the sessions from the time it is given. So the
shift is drawn among the week counts whose shown day has the same two offsets as the true day, on every date from the
day before (the 1H the page reads) to the last day a position can run into (8 weeks after). A shown date never falls in
the sealed months or after today. The weekly candle starts on a Monday, which a whole week keeps.

What it touches: the fold keeps true times, so the shift is applied only in the answers (`simulator_rounds.view`, the
candles route, the proposals) and taken off in each write route before its checks. Every test of the routes would read
shifted times. It is left for its own step: done now, while the page is being changed at the same time, it would break
the page's reading of every answer at once.

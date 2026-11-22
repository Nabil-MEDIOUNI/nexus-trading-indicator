# The Simulator, rebuilt for teaching freely: the build plan

Written 2026-11-22, after the trader tried the Simulator on the desk and said it was full of bugs and not the game he
expected. His words: "i was supposed to teach and learn freely by drawing on a day and the simulator picks up what i did
and we talk about it and in case different position, they have different conversations in the same day". "we were
supposed to help each other and not the platform to have control like how level 1 is now". This plan replaces the screens
of the level plans. What the server already does well stays: a blind day, positions played by `position_result.play_strict`
with no lookahead, the accounts on the firm's three limits, a talk with Claude kept apart from the decision.

## What he does on a day

1. **Opens a day.** One button on the game. A past day of one of his markets, its coin and date hidden, the chart at
   07:00 Berlin.
2. **Replays it.** Play and pause, a candle at a time, the speed, or a jump to a session by its name and hours ("London,
   08:00"). Back is free: earlier candles are his to look at again. Forward never shows a candle past the moment.
3. **Draws.** The Chart page's tools on the day's chart: levels, lines, boxes, fibs, the long and short position tools,
   the measure. The drawings are the day's, kept in the game.
4. **Places positions.** With the position tool on the chart or the form. Each position is locked once placed and played
   by the platform's one player. Several in a day are fine, one open at a time.
5. **Talks.** A sidebar like the Reviews page's talk. Each position has its own conversation, opened at the placement, and
   the day has one too. Claude is told what he did and what it sees up to the moment, never later candles.

## What the game detects (no form to fill)

For each position, from his own actions: the tools he drew and on which timeframe, the drawings near the entry, the stop
and the target, the session at the placement, the timeframe on screen, how long he watched before placing. Shown on the
position in one short line, and given to Claude, so the talk starts from what he did, not from a questionnaire.

## What goes away from his screens

The setup wizard (markets, blindness, days, windows: the platform knows them), the level path's units and exams, the forced
read at each checkpoint, the fixed questions before a result, the "To NY midday" buttons. A new game is a name. The
platform keeps its defaults: his Kraken prop markets, the coin and date hidden, the sessions as the indicator draws them.

## Phases, each committed, tested and checked on the desk at 1112

1. **Drawing on the day.** `DrawTools.attach` on the round's blind chart with a memory store kept in the game's log
   (`round.drawn`). A browser test draws each tool, reloads, finds them.
2. **Replay.** A replay bar on the day: play, pause, step, back, speed, sessions by name and hours. The server's moment
   follows the replay. The chart's clock never passes the server's moment (the timing bug: `tail()` moved it alone).
3. **The sidebar talk.** A day talk and a talk per position, opened at the placement, Claude's reply from what he has
   seen. The talk of a position never shows its result before the exit.
4. **Detection.** What he used, per position, from the drawings and the day's state, in the talk and on the position.
5. **A game in one step, a home that shows his days.** The days played, the positions, the results in R, the open day.
6. **Words and finish.** Every text short and plain, Help and Settings current, the layout, loader and alignment specs,
   the cursor checked on every control.
7. **Claude plays it.** A game on the desk at 1112, days played by drawing and placing, the edge cases pushed, a written
   report with counts set beside the earlier studies.

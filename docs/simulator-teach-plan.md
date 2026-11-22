# The Simulator, rebuilt for teaching freely

Written 2026-11-22, after the trader tried the Simulator on the desk and said it was full of bugs and not what he
expected. His words: "i was supposed to teach and learn freely by drawing on a day and the simulator picks up what i did
and we talk about it and in case different position, they have different conversations in the same day". Later the same
day: "we're supposed to have duolingo experience, the system take us forward". This plan replaces the screens of the
level plans. What the server already does well stays: a blind day, positions played by `position_result.play_strict`
with no lookahead, a talk with Claude kept apart from the decision.

## The shape: a path of days, like a course of lessons

Duolingo's path, as its team and reviewers describe it: one linear path where each circle is the next lesson, the choice
of which lesson comes next removed, a few short questions before the first lesson, and each lesson with a progress bar, a
way out and one Continue button. Mapped onto the Simulator:

| Duolingo | The Simulator |
|---|---|
| A few questions, then the first lesson | A new path: how he trades, his sessions, how a day works, a name. Then day 1 opens |
| The path of circles in units | A course's days, in units of five. The open day is where he continues, the next opens when it ends |
| A lesson's progress bar | The day's bar, 07:00 to 23:59, filled to the day's moment, his sessions marked |
| Continue | Takes the day to his next session, then to its end, then back to the path |
| The lesson's end screen | The day's end: its positions, those at the target, its result in R |

What stays his: Back is always free on the replay, he draws what he wants, he places a position when he wants, and he can
open any day he played again.

## Every answer of the onboarding is used

- How he trades (`goal.style`): the chart a day opens on, 5m for scalping, 15m for day trading, 1H for swing trading.
- His sessions (`windows.checkpoints`, given when the course is made): where Continue stops, the marks on the day's bar and
  the replay's moments menu.
- The name: the course's name.

## The parts the platform already had

- The chart is the Chart page's own (`ChartView.openDay`): its toolbar, drawing tools, legend and replay bar. A day is
  blind: no coin, no date, no market name in any status, no indicator toggles. The replay's edge is the day's moment on
  the server (`NexusChart` `replay.setLimit`): Back is free, Forward and Play past the edge move the day first.
- The panel is the Reviews page's: its sections, the talk's messages and compose row, the "Draw a long" and "Draw a
  short" buttons of a trade with no position.

## Done

1. Drawing on the day, kept in the course's log (`round.drawn`).
2. The replay on the shared chart, the day's moment as its edge, Play kept half a second ahead of the display.
3. The talks: one per position, opened by Claude at the placement, and the day's own once he draws.
4. A course made ready in one request, with his style and sessions. The path, the lesson, the day's end.

## Next

5. Detection: per position, the tools he drew and on which timeframe, the drawings near the entry, the stop and the target,
   the session at the placement. One short line on the position, and given to Claude.
6. Words and finish: Help and Settings current, the layout, loader and control audits on every screen.
7. Claude plays it: a course on the desk at 1112, days played by drawing and placing, the edge cases pushed, a written report
   with counts set beside the earlier studies.

## Sources

- Duolingo's blog on the path: https://blog.duolingo.com/new-duolingo-home-screen-design
- NBC News on the single path: https://www.nbcnews.com/tech/tech-news/duolingos-update-redesign-luis-von-ahn-interview-rcna44655
- Appcues on Duolingo's onboarding: https://goodux.appcues.com/blog/duolingo-user-onboarding

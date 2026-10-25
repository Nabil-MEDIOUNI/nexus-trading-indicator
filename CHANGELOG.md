# Changelog

What changed, newest first. Plain English, Berlin time. The reasons are in `docs/system.md` (Decisions) and
`cockpit/research/autopsy/00_rules.md`.

## 2026-10-25, branch `level-audit`: the clean system

- The engine knows when a level is used: a 1m wick that reaches a level kills it, on every timeframe, for good; a zone or an S/R
  channel is used on its first touch; a setup's take happens inside the window it trades. One reader of a level's state,
  `cockpit/engine/level-ledger.js`, read by the detector, the backtest, the forward test and Live. Eleven causes fixed, each
  with a test that failed before (`cockpit/tests/level-audit.test.js`), the symptoms at zero, an independent calculator written
  from the rules alone agreeing on 1,558 levels of 60 days to the minute, Live against the backtest 734 of 734 on 45 days. The
  audit: `cockpit/research/audit/`.
- The old 347 setups stood on the broken levels (69 percent of their backtest trades) and leave: removed from the repo (git keeps
  them), their forward record archived by the server.
- Eight families, 98 setups, built on the fixed engine, kept by the search at 60 percent on the four years to 25 April 2026,
  the level taken inside the window, now run the detector (`cockpit/research/autopsy/04_setups/`). Recounted over the last four years to today they
  stand at 58.7 percent over 11,306 trades (the last 12 months at 52.7), and none has yet held 60 percent on months it had not seen, so they run in the
  forward test only from today, and a family is offered to the account once it holds 60 percent there.
- The system starts paused; Start in the top bar starts it. The app started fresh: Forward, Statistics, the account and the
  log from today; the Backtest page holds the eight families' trades only.
- The repo cleaned: the old research records, outputs and search runners removed, the builders kept; `README.md`, `CLAUDE.md`,
  `docs/trading-rules.md` and `docs/system.md` rewritten; the Research page shows the record that stands; the Backtest page
  lists each family's setups in one table with their own numbers. The Improve page's Run the backtest says it is not wired to
  the families yet instead of failing halfway.

# Bugs found and fixed during the edge program (D142)

Kept at the trader's request. Each entry: what was wrong, how it was found, the test that failed before the fix, where the fix is.
The decision log in `docs/cockpit.md` 0.3 holds the reasons; the ones before the program (D140) are listed there.

## 2026-10-17, stage 0 (the master dataset)

- **The candle time lost up to a minute.** The table stored the time as a 32 bit float; a millisecond time has more digits than
  32 bits hold. Found by the cut test (`tests/features.test.js`), which could not find the row it had just written. Fixed:
  the time is stored as whole minutes since 2017-01-01 (exact in 32 bits) and converted back on read (`engine/features.js`,
  `build.js read`).
- **S/R channels and Liquidity Swings read stale.** A cache per block of 10 or 14 candles reused the channels of the block's
  first candle, so a row could read channels up to nine candles old. Found by the cut test (the cut row differed from the full
  row). Fixed: computed at each candle exactly, the last answers kept for the lower timeframes reading the same candle.

## Before the program, found by the audit of the Found trades (D140, 2026-10-17)

- The features of the first confirmation given to the trade on the other timeframe (`engine/session-edge2.js`).
- A session box split by a gap of hours on a thin coin (`engine/killzone-setups.js`).
- The previous session's behaviour missing from the position rebuilt for Found (`engine/session-edge2.js`).

## 2026-10-18, Part 2

- **The dev server down for two minutes.** A patch of `server.py` for the research file routes wrote two string literals with
  real line breaks in them (the escapes were lost between the shell and Python), the file no longer parsed, the supervisor's
  restart failed and the trader's `npm run dev` ended. Found by ruff right after the patch and by `/api/version` not answering.
  Fixed by hand (the two strings), the server started again from this session. Rule kept from it: a server patch is written
  with the Write or Edit tool, never through a shell heredoc, and `python -c "import ast; ast.parse(...)"` runs before the
  file is saved over the running server.
- **The alerts module referred to the chart's `self` before it existed** (the Chart tab broke for a minute on the dev server) and
  **a top level const is no window property** (the pages tested `window.NexusAlerts`). Both in the first hour of 10.8, both
  found by the browser test and a probe of the dev page.
- **A backspace byte in the section regex** (`server.py`, `research_file`). The same shell patch wrote `r"\b.*$"` with the `\b`
  already turned into the byte 0x08, invisible in every editor and in `inspect.getsource`, so `section=0.5` of the design
  document returned the whole file (368,230 characters). Found by `tests/test_research_api.py` (the assertion on the first
  heading), traced with `od -c` on the line after three readings of the source showed nothing. Fixed by a byte replace, and
  the heading is matched with the lookahead `(?![\w.])` so `0.5` never matches `0.55`.
- **Browser tests started from `cockpit/`** do not find `playwright.config.js` at the repo root, lose its Chrome fallback and
  fail with "Executable doesn't exist" (the bundled Chromium of this Playwright version is not installed and cannot be
  downloaded here). They run from the repo root. Written into the Handoff.
- **The questions file.** The Research page's question went to the repo's `research/edge/questions.md` from a test server too,
  and the page read the repo path while the server wrote its own. `NEXUS_QUESTIONS_FILE` names the file, the read follows the
  write, the browser test checks the repo's file stays absent.
- **The dev server down a second time, by the supervisor.** `server.py` was edited in steps (a module level `zoneinfo` call
  before its import, a helper that did not exist yet). The supervisor restarts the server on every saved change, the new code
  failed at import, and no server was left on port 8000 for some minutes. Rule from it: a server edit is one complete change,
  parsed and run by the server tests before the file is saved, or the dev server runs with `NEXUS_SUPERVISE=0` while the
  server is being changed.
- **Two radii for one input.** The Trading page's inputs took the global `input` radius (8px), the Your data page's own rule
  had 6px. Found by the twin test of the new page (D129). Fixed by dropping the page's own value, so every input is the
  global one.
- **A browser's own validation hid the server's answer.** The Trading form had no `novalidate`, so a risk of 9 percent never
  reached the server and the page said nothing. The server is the judge, the page shows its reason.


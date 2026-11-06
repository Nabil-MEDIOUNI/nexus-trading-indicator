# Changelog

## 2026-11-06, the platform on master

- The Nexus Cockpit as it runs today (every page, the engine, the detector, the strict player, the history keeper on port
  1111) with the method and the shared library to study the trader's ideas one at a time (`docs/ideas/`,
  `cockpit/research/ideas/`). No research results, no setups, no trades.
- The sidebar in the trader's order: Live, Chart, Reviews, then Backtest, Forward, then Accounts, Statistics, Improve.
- The top bar's right section: the clock, the status and the three buttons with one 8px gap and one centre line.
- S/R channels off by default on the chart, also where an earlier setting had switched them on.
- The Journal's search field and the trade panel's exit price field wide enough for their placeholders.
- New engine edge case tests (`cockpit/tests/engine-edge-cases.test.js`): empty and one candle input, flat prices, a bad
  tick 50 times the price, no lookahead on every series, the same output on every run, the New York clock in both daylight
  saving weeks, the London box in the week Berlin changed its clock and New York did not, a wick exactly at a level.
- No layout shift while a page loads: the top bar's right side waits for the detector's first state (it used to go from
  nothing to Connecting to Paused and push the killzone pill aside each time), and a trade page keeps its chart column while
  its list loads.
- The Journal's Open and Closed headings line up with their toolbars instead of sitting on the card's edge.
- The Backtest's setups page asks for the families' notes only when a setup exists (no 404 on an empty repo).
- Old data folder names (`nexus-research`, `nexus-ideas`) in the tools, the research code and Settings now say
  `nexus-trading-indicator`. Two dead links in the trading rules now point at the idea template and the families.
- CLAUDE.md rewritten: the commands first, then the rules, the layout, the data and the known traps.
- Removed: the Help page's screenshots and their tools (`help-shots.js`, `help_diagrams.py`), the experiment tool, and every
  picture from git (`.gitignore` keeps them out).
- Removed: the research's counting and check scripts, the liquidity turn study's simulation and results, the audit's second
  calculator, the edge data dictionary, the research diary this changelog was.

# Trader experience and release checks

This plan extends Chapters 12 to 17 of [PLAN.md](../../PLAN.md) and [UPDATE-1.md](../../UPDATE-1.md). Read it with [Search starts on the chart](search-experience.md). Finish the active item in its existing order. Add the checks below to their owning work when it is scheduled. Earlier passes keep their original meaning. Each new check needs its own evidence.

## What the audit found

The 26 November checkout records 59 of 203 tracker items passing. That count includes synthetic tests and says nothing about which parts feel usable on a fresh desk. This audit compared the plans, source, test scope and the reported first launch. It did not rerun the full suite or verify a live system.

| Evidence in this checkout | Gap to close |
| --- | --- |
| The fresh demo starts with an empty data directory. Chart has a local message and retry path in cockpit/web/chart-view.js. A shell footer reads /api/history/status in cockpit/web/main.js. | A first-time trader needs an explanation and next action on the affected page. A missing database, a date with no candles and an import already running need different states. |
| cockpit/e2e/loaders.spec.js seeds a desk and checks fast and delayed replies. Its watcher discovers regions by their loader and empty-state markup. | A permanently blank region without either marker can escape detection. Explicitly name required regions and include real Search routes, clean journals, absent history, long imports and stopped jobs. |
| cockpit/e2e/control-audit.js checks visible HTML controls for size, pointer, hover, press and focus. Chart drawing and replay already have browser tests. | Run the same checks after dialogs, menus, results and errors open. Review canvas hit targets, gestures, alternate input and the effect of each action manually as well. |
| cockpit/e2e/search.spec.js checks Study boundaries and copying an idea to a simulation. Chapter 16 verifies the text pipeline with a Claude stand-in. | Add one uncoached, chart-first walk of each input path. Verify real translation separately. Use the same rule in standalone Search and the simulator. |
| Update 1 specifies chart Paths, staged Search and a verified system. HANDOFF.md lists the real Claude and Kraken checks separately. | Verify what the desk actually serves at its running commit. Review overlays, fill behavior, releases and recovery as complete trader journeys. Prototype or synthetic evidence cannot close a live-desk check. |

## P0. History and job status

Give the shell a compact **Market data** indicator and give every blocked region a local message. The indicator opens coverage and job details. Use the existing history status and keeper as the starting point. Add a progress source only where the server lacks it. A status request must be cheap enough to keep the desk responsive during an import.

| State | What the trader sees and can do |
| --- | --- |
| Checking | Keep the chart frame and controls visible. Say what is being checked, with the selected market and timeframe where the view permits it. |
| Missing history | Explain that history is absent. Open Data settings with **Set up history** and show the rebuild or restore instructions. A read-only desk delegates setup to the history owner. |
| Importing, filling or indexing | Show the stage, last update, coverage and completed markets when the server knows them. Use an indeterminate indicator when the total is unknown. Never invent a percentage or ETA. |
| Partial or stale | Show available candles with their cutoff. Name the missing period or dependency. Pause affected analytics or label their scope. Preserve the viewport and drawings. |
| No candles in a valid range | Explain the range and offer a known available date or market. Distinguish an exchange closure from unverified coverage. |
| Rate limited, failed or interrupted | Show the reason, last good result and retry or resume action. Keep setup and search drafts. A refresh must reconnect to an existing job without starting another. |
| Ready | Show source and coverage in details. Remove the local blocker once that view has the data it needs. |

Use plain status text and an accessible status announcement when the phase changes. A blind view never exposes hidden market identity, cutoffs or later prices through text, network payloads, tooltips or accessibility labels. A late reply from another market, timeframe, cursor or account cannot repaint the current view.

**Gate H1.** Start with the published code and an empty journal. From Chart, standalone Search and a simulator, a trader can identify why data is missing and reach the right recovery action. Exercise import through partial and ready states, a stalled worker, rate limiting, offline recovery, a restart and rapid market switches. Deliberately leave a required region blank once and confirm the test fails. Apply the same state contract to every data-backed page. This is the first planned UX repair after the active item.

## Journeys reviewers must walk

| Gate | Trader task | Boundary and failure cases |
| --- | --- | --- |
| X1. Search and Chart | Draw the CHoCH/Fib example or describe it and inspect the chart annotation. Compare a disagreement, change the rule and take the chosen idea into a simulation. | Standalone and embedded Search preserve rule identity, confirmed examples and the scope they can read. Test translator unavailable, unsupported anchors, no matches, duplicate clicks, old replies, back and reload. A shape match with no CHoCH stays outside the result. |
| X2. Simulation and reviews | Create or resume a simulation, act on a blind window, commit, reveal, then review a losing and a winning trade. | No future in candle, indicator, chat, drawing or export data before commit. Refresh or disconnect between action and acknowledgement. Verify duplicate submits, replay endpoints, DST changes, a missing candle, and archive and restore with the same name. Distinguish a saved decision from a draft. |
| X3. Backtest, statistics and accounts | Read one trade's entry, exit and risk, reconcile chart and totals, compare to baseline and see what would block release. | Show costs, fill assumptions, excluded windows, sample size and data coverage. Check a bar touching both stop and target, a gap through entry or stop, spread or slip, no fill, missing candles, correlated positions, Berlin versus account reset, and limits hit exactly. Maintain the existing fill and guard policy, with exact expected outcomes in fixtures. |
| X4. Verified system, Live and Forward | Promote a frozen version, compare its released rules to today's state and understand why the guard took or skipped a candidate. | Repeated or out-of-order events, clock skew, stale quotes, competing setups, restart with an open position, changed rules during a run and a failed or partial release. The same inputs and version give the same decision in replay and forward. Distinguish detection, a qualifying plan and a recorded fill. |
| X5. Settings, Help and recovery | Restore data in an independent checkout, find the right market coverage, reopen a saved decision and reach the applicable help from a blocked view. | Validate an old or corrupt backup, interrupted import and permissions errors. Show the source and age of restored data. Verify disabled settings and reversible changes, and keep drafts when an update fails. |
| X6. Every reachable screen and control | Work through routes from the rail, from direct links and from the most common in-app entry. Include nested settings, empty states, modals, menus, toolbars, tables, chart drawings and action cells. | Generate the inventory from routes plus real journeys. Cover first load, subsequent refresh, partial data, failure, retry, permissions and stale results where applicable. Missing test coverage is listed as pending by route and state. |

## Chart projections and trading evidence

Keep Chapter 17's Paths fan as a distribution of historical outcomes. A chart card names the frozen setup and version, current state and trigger time, market and session, source and as-of cutoff, date range, and sample size in cases and distinct days. Draw the entry, stop and target only from the setup's verified rules. Use a legend and direct labels that distinguish rule levels, today's price and the historical fan. Keep keyboard and touch access to the information shown on hover.

Test the fan with too few or stale cases, a regime change, two setups firing together, market and timeframe switches, replay rewind and an expired trigger. No overlay for a blind window except the plan's explicitly marked Paths batches. An as-of test changes all data after the cutoff and checks that the old view, counts and decisions remain identical. An unstable sample shows a reason and withholds the fan. A tester should be able to tell whether a level came from a verified setup or a historical band without assistance.

Use the attached notes as prompts for trade research, without assuming that a backtest proves future results. Record the market behavior the idea depends on and how it fails. Try trend against chop, mean reversion during persistent trends, momentum exhaustion and changes in pattern behavior. Keep a frozen rule, date universe, data stamp and fill model for every result. Report the baseline, coverage, number of trials, drawdown, results per period and market, and the assumptions behind gross and net returns. Where the approved account calculation uses gross R, leave it intact and show cost and slippage sensitivity separately with units and assumptions.

Use fixed neighboring parameter values as a sensitivity check. Record each tested variant in the existing try ledger. Keep Check and Exam rules and frozen splits. Where resampling is used, preserve clustered days and correlated markets, record the seed, and report ranges. Thin coverage, excessive sensitivity and unexplained jumps in the equity curve call for investigation and can block release under the existing gates. Use the same engine and recorded fills in Search, the custom backtest, forward and the system's audit trail wherever those paths claim parity.

## Interaction and performance

Use existing controls and design tokens. Give each clickable element a clear label, correct role, visible hover and press states, persistent keyboard focus, and visible selection or toggle state when relevant. Disabled controls explain why when the reason is necessary to act. Give controls enough space for touch and check at narrow widths and zoom. A focus ring stays visible above sticky panes. Modal focus returns to the opener, and Escape closes the relevant surface without committing. Clicking a row never activates its nested destructive action. A click, key press or retry creates at most one decision. Give a click or keyboard alternative for drag actions such as moving an editable anchor. Provide status announcements without moving focus. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

Keep the existing budgets for chart stepping, overlays, first Search cases and full count. Also record cold and warm page and control timings, peak memory, and interaction latency while import, indexing and Search are active. Keep the chart usable while a worker is busy. Chunk or move expensive work off the interactive path. Preserve partial progress and cancel or ignore obsolete requests. Record the device, browser, dataset, concurrency and samples. Use 200 ms at the 75th percentile as a UI interaction responsiveness target when running a representative journey. Keep the plan's stricter budgets where specified. Measure the real work including initialization, and show honest progress when a job exceeds a budget. [Interaction to Next Paint](https://web.dev/articles/optimize-inp)

## Review and release evidence

1. Before changing a journey, reproduce the gap on the current commit. Record the route, data state, steps and what the trader sees. Add a check that fails for that gap and keep it with the owning feature.
2. Use a fresh reviewer who gets the task, fixture and success criteria without the implementation author's walkthrough. Split the checks across UX and accessibility, engine accuracy and leakage, and performance and recovery. Review the changed surface and adjacent routes. Ask what the trader would do next, what result they think they got and why a blocked action is blocked.
3. At chapter checks, walk keyboard only and pointer or touch, with an empty and a populated desk, a slow or interrupted service, and stale or partial data where relevant. Run the seeded journey suite and known-answer worlds. Retain the smallest steps, seed, screenshot or trace for failures. Exercise the whole path from idea to a released system and restart it mid-run.
4. At a release checkpoint, record commit, running desk identity, route and state coverage, tested device sizes, results, measured latencies and remaining gaps. Capture the real Study walkthrough separately from synthetic evidence. Wrong trades, leaked future data, lost decisions, misleading projections, unusable primary controls and a blank primary view block release of the affected journey. Assign lesser gaps to their owning milestone. Preserve a last verified desk commit and rehearse restoring the previous release and journal without duplicating events.

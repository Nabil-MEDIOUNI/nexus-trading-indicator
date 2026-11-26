# Keep the simulator loop moving

The simulator ships its own until-done and studying-trade-ideas skills under .claude/skills. The other bundled skills support UX reviews, documentation and debugging. The checkout holds the plan and the tracker. An agent can read these files directly if its client does not discover project skills.

| When | Check |
| --- | --- |
| Start with an unknown baseline | Run `node .claude/skills/until-done/scripts/fast-tests.js fast`. This smoke tier checks candles, conditions, history splits and Paths math. Record the baseline commit and result. On subsequent wakes reuse it if the commit, executable working tree and environment are the same. |
| While editing | Run the test for the behavior being changed. Before committing, preview the change tier with `node .claude/skills/until-done/scripts/fast-tests.js change --dry`. Include affected browser journeys explicitly. Review changes to hidden data, saves and account decisions even when the diff is small. |
| End of an implementation item | Keep the full unit suite and the affected server and browser checks. Run them against a stable checkout. For a docs-only change, review the diff and check links and examples. Check any changed executable workflow independently. |
| End of a chapter or release | Run the full suites and walk the trader journey on the running desk. Keep timing jobs apart from parallel test work. Record commit, command, duration, fixture and result. If a check is blocked or incomplete, leave it open. |

The old fast tier ran the entire unit suite with a 120-second cap. On 26 November it took about 215 seconds (552 pass, two skip). A timeout there restarts work without finding a defect. The smoke tier is a smaller baseline. The complete unit suite remains in the change and full tiers. Use the current check in FROM-ME.md rather than starting another broad run when one is still in progress.

For c16-s15, profile time to first cases and full count separately. Use the existing 12-market synthetic world and record cold and warm runs on an idle machine. Time candle loading, window scans and comparisons separately before changing worker count or indexes. Try bounded reads or reusing an index for whichever stage dominates. Verify equal case IDs and order, trade results, split boundaries and expiry with the old path. Then measure the real reader and peak memory. Keep the 3-second and 30-second budgets. A faster result is ready only after the full run meets those budgets.

While a run is active, record its PID or session, log and exit status. Prepare the next item's reproduction in notes or in a separate checkout. Work on independent phases only when their files, fixtures and data writers are separate. One process owns a journal and one owner advances the working branch. Measure time waiting versus time implementing at each checkpoint and fix the bottleneck that actually shows up.

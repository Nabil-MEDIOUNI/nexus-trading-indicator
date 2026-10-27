# The eight families rerun (item s1.6, 2026-10-26)

The 98 setups of `04_setups/setups.json` (a copy under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/setups_copy/`) built again with `05_improve/build_found.py`, the same builder that made `found.json` on 2026-10-25, on the base folder `%LOCALAPPDATA%/nexus-cockpit/research/autopsy-s1-full` (2022-10-25 to 2026-10-25, the dates of `found.json`, whose orders run from 2022-10-25 to 2026-10-24, built 2026-10-25 17:35 UTC, 18:35 Berlin, 13:35 New York, the folder `00_rules.md` and `08_deep/winners_losers.md` name beside `found.json`). Two base folders carry these dates, `autopsy-s1-full` (237 columns, 39 pairs) and `autopsy-final` (230 columns, 35 pairs, built 16:03 UTC, 17:03 Berlin, 12:03 New York). The judge (`05_improve/improve.judge`, the reading `build_found.py` uses) gives the n written in `setups.json` for all 98 setups on both, 11,308 in all (`found_rerun_judge_autopsy-s1-full.json`, `found_rerun_judge_autopsy-final.json`), so the trades do not depend on the choice. `autopsy-s1-full` is the one with every column `found_l.js` reads today (the scenario columns openPosPD, seqLondon, seqNYAM, m5Before, depthAtr). The Kraken history was opened read only by the builder (`found_l.js`, `new DatabaseSync(T.HISTORY, { readOnly: true })`). The job ran detached as `found-rerun`. Nothing under `04_setups/` was written: `build_found.py` writes its FOUND_OUT argument and two files in a temp folder, `found_l.js` writes FOUND_OUT only.

Git commit `72924f8`. Output `concepts/audit/found_rerun.json`, the comparison `concepts/audit/found_rerun_compare.json`.

The item says the learning years. `found.json` holds the four years ending 2026-10-25, not the program's learning set (2022-04-25 to 2026-04-25, whose base is `autopsy-s1`). The one for one match is with `found.json` as it stands, so the rerun uses its dates. The six used up months (2026-04-25 to 2026-10-24) are inside both files and compared like the rest, never read as evidence.

## The counts

| What | found.json | the rerun |
|---|---|---|
| Trades | 11,306 | 11,306 |
| Distinct ids | 11,306 | 11,306 |
| Won | 6,642 (58.7 percent) | 6,642 (58.7 percent) |
| Distinct days with an order | 1,381 | 1,381 |

| Comparison on id, coin, side, orderAt, entry, stop, target and result.R | Count |
|---|---|
| In both files by id | 11,306 |
| In both and every field equal | 11,306 |
| Only in found.json | 0 |
| Only in the rerun | 0 |
| In both with a differing field | 0 |
| Mismatches in all (the bar is 0) | 0 |

**11,306 of 11,306 one for one.** The item passes.

## Outside the compared fields

115 trades differ in a key outside the eight compared fields: `facts` on 115, `setup` on 115. These are the setup's name and the facts' wording (`04_setups/words.js` was edited on 2026-10-25 after `found.json` was written), never the trade. Example `found|ADA|1677344400000|-1|f35`, key `setup`: found.json says "NY midday: NY AM high or low reversal, position in the swing leg at most 0.00246, Saturday, h1With yes, 5m entry, stop past the sweep, 1.5R", the rerun says "NY midday: NY AM high or low reversal, position in the swing leg at most 0.00246, Saturday, the 1H swing with the trade, 5m entry, stop past the sweep, 1.5R".

## The independent recheck

A second script, `01_audit/families_rerun_check.py`, recomputes the deciding number from the two files alone (program section 8). Run on 2026-10-26 at commit `72924f8` against `concepts/audit/found_rerun.json` (job `found-rerun`, exit code 0, 98 setups, 97 with trades): 11,306 trades and 11,306 distinct ids in each file, 11,306 in both, 0 only in `found.json`, 0 only in the rerun, 0 with a differing field, mismatch 0, 1,381 days with an order in each, 6,642 won in each. The setups copy under `concepts/audit/setups_copy/` has the same MD5 as `04_setups/setups.json` (5177b53d). Nothing under `04_setups/`, `engine/`, `web/` or `server/` changed, the trader's server and the detector were never touched, and the Kraken history was opened read only.

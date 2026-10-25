# The pick, reviewed by a fresh agent (D183, 2026-10-25)

Read only: `00_rules.md` (the criteria, "The rebuild on clean levels", "The other readings", "The trap turn" and its
follow up), `04_morning_report.md` sections 3 to 6, `tools/d183-rebuild.py`, `03_judge/grow.py`, `05_improve/improve.py`,
`05_improve/system_gate.py`, `02_base/base_l.js`, `04_setups/words.js`, and the json of every pass in
`%LOCALAPPDATA%/nexus-cockpit/research/d183/` (`status.json`, `pool.json`, `robust.json`, `exam.json`, `exam_trades.json`,
`oldexam.json`). A few families were recounted by hand from `pool.json`. Nothing was run longer than a minute.

## The verdict in one line

The pick is right: no family goes live. It stands on the exam, not on the robustness test, and the exam is clear.

## 1. The pick against the written rules

1. The thresholds in the code are the ones written: A1 120 trades at 60 percent, A2 each year at 60 with 15 trades, A3 each
   coin group at 55 (`grow.py` line 32), A4 10 points over random (`A4_GAP = 0.10`), the robustness test 60 percent without the
   10 most profitable UTC days and the 5 busiest days at most 10 percent of the trades (`robust()`), the exam at least 10 trades
   at 60 percent on 2026-04-25 to 2026-10-25 (`exam()`). The exam rows start at confirmation minute 2026-04-25 00:00 UTC
   (`confAt` in minutes since 2017, the same clock `base_l.js` writes). The exam base holds 11,303 BTC rows against 90,100 in
   the four years, 12.5 percent, the share six months of 48 should have. The exam is cut at the right date.
2. Recounted by hand from `pool.json`: open "NY midday: NY AM high or low reversal" 845 takes at 61.5 percent, 59.2 without its
   10 best days (the pipeline says 835, 62.6, 60.4 after one trade per coin at a time). midonly "Asia: yesterday's NY AM (before
   Asia) high or low break" 123 takes at 61.0, the 10 best days hold 27 of the 123 trades, 51.0 without them (the pipeline:
   61.0, 51.0, 15.5 percent in the 5 busiest days). The pipeline's numbers hold.
3. Nothing the rules would accept was rejected. Six families pass the exam across the five passes, every one of them on 10 to 20
   exam trades, and every one fails the robustness test. One family passes the robustness test (the NY midday reversal, 835
   trades) and fails the exam at 49.2 percent on 118 trades. No family passes both, in any reading.
4. The decisive evidence is the exam of the families with a real sample. Every family with 40 or more exam trades sits between
   30 and 56 percent (open: 36 such families, none above 56). A fit of 60 percent on four years that gives 42 percent on the next
   six months, across 68 families and four readings, is not a regime, it is the search fitting noise. The shuffled control
   agrees: on shuffled outcomes the open search still produces 60 passing rules at 60 percent (the real search 392), so a
   passing rule on the four years alone proves little.

## 2. Biases in the pipeline, checked

5. **The robustness test cannot be passed at A1's minimum.** A family of 120 trades at 60 percent loses at least 10 winners when
   its 10 best days go (in practice 15 to 30 trades, the coins fire together on one day): 72 wins of 120 become 62 of 110,
   56 percent. To survive, a 120 trade family needs about 65 to 68 percent, or several hundred trades. The judge as written is
   inconsistent with its own A1, and it is blind to size. This did not change the pick (the small exam passers are noise either
   way, see 6), but it should be rewritten before the next search: drop the best 2 percent of trading days, or ask for the
   same drop on the random baseline, or use a lower confidence bound at 55.
6. **The exam is too weak alone.** With 68 families and 10 trades as the floor, one to three families pass at 60 percent by
   chance when the true rate is 50. The passers (13, 19, 10, 20, 13 and 20 trades) are inside that noise. The rule should ask
   for at least 30 exam trades, or a lower bound. Again this does not change the pick, it only says the exam filtered nothing
   that the robustness test had not already caught.
7. **The direction and entry filters are applied once per dataset.** `grow.py --direction` masks `f2_trendWith == 1` and
   `f2_h1With == 1` on the four years, the `builtin` step writes the same two conditions into each rule, and the exam and the
   baseline read them as conditions on their own data. Idempotent, not double. The exam honours `entry: mid` through the
   `R_mid_*` columns. The exam trade counts match the four years pro rata (dironly 883 against 7,161, about the expected 895).
8. **The families.** A family is the pair and the kind ("window: reference (before window) high or low break"), the first part
   of the setup's name. A rule that fixes one side gets its own family ("low break" beside "high or low break"), and the early
   take ("(before After London)") is a family apart from the in window take. This splits a few ideas, which makes the
   robustness test harder for the parts, but merging would not rescue anything: the big parent families fail the exam
   outright (the "After London: Asia (before After London) high or low break" parent at 41.6 percent on 72 exam trades).
9. **The old setups' exam is not a hold out for them.** The 347 were found on a window ending 2026-10-17 on the broken engine,
   so the six exam months were inside their training data. On the fixed engine 25 old families have 30 or more exam trades and
   some look good there (36 trades at 80.6, 41 at 65.9), while their four years sit at 55 to 61 and their robustness fails. The
   report says this plainly in section 3. It is right not to read those numbers as a pass.
10. **The exam has been read six times** (the old setups, four passes, the fifth pass decided after the midonly and dironly exam
    results were known). It is used up as a hold out. The next search needs a new one: the months after 2026-10-25, that is a
    forward test, or a window the search has not yet read.
11. Small things. `exam()` builds rows with `orderAt` and `exitAt` in minutes since 2017 while `robust()` uses milliseconds, both
    consistent inside their own list, but a day grouping added to the exam later would be wrong by a factor of 60,000. The four
    year base can hold trades confirmed before 2026-04-25 that exit inside the exam months (no time exit), a small overlap in
    outcomes, not in rules.

## 3. The action closest to the trader's words

12. "60 percent at least, no luck, accuracy over count" reads as: nothing trades for the account that has not shown 60 percent
    out of sample. No family has. Archiving the 347 (69 percent of their trades broke the level rules) and running the book on
    nothing is the only reading that matches those words. Keeping the 347 "because they used to win" would be trading luck by
    the trader's own definition, and keeping the one robust family (49 percent out of sample) would be count over accuracy.
13. One addition the trader may want, and only if asked for: the scout may keep detecting the strongest families as a shadow
    list for the forward test only (no Live trade, no alert, the book closed), so a fresh hold out accumulates from today. The
    scout and the book are already separate (D179). Without it, the next search in six months will have no unread window, and
    the empty detector teaches nothing. This is an option for the trader, not a change to the pick.

## 4. Flags

14. **Section 6 of the morning report describes a step not yet done.** `research/autopsy/archive/d183-broken-levels/` exists and
    is empty, `04_setups/setups.json` still holds the 347 setups (dated 2026-10-22, not modified in git). The report says the
    files "are in" the archive and the detector "holds no setup". Until `d183-archive.py` runs, Live, the risk gate and the
    forward test still run the old list. The report should say "after the review" or the step should run before the report is
    handed over.
15. Criterion 3 says the four years end on 2026-10-17. The rebuild moved them back six months to make an exam, logged before
    the run with its reason. A fair reading, but the trader should know the window changed.
16. The fifth pass is the open pass on the v6 rows: 3 of its 392 rules use the trap turn, 68 families either way. The
    observation did not survive, as the report says.
17. Before the next search, three rule changes are worth writing down first (not now, after the trader's word): a size aware
    robustness test (5), an exam floor of 30 trades or a lower bound (6), and a new hold out (10). With the judge as written,
    a true 62 percent family of 150 trades would fail the robustness test, so the current rules can only accept large families,
    and the search has shown it finds none that hold.

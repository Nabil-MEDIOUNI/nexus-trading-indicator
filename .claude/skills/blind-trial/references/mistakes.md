# The book of mistakes

His word, 23 December 2026: "making mistakes meaning there's something wrong you doing so keep stress testing and check what other mistakes you
making", "you should not forget when learning". Read it before every chart. One line a mistake, never merged, never shortened. A mistake met again
raises its count and its line gets the better question. It leaves the list only when a test in the code or a command makes it impossible.

Why a book: agents that wrote down in words why a try failed and read it before the next one did better
([Reflexion](https://arxiv.org/abs/2303.11366)). The same paper warns that they judge themselves badly. So a line comes from the candles or from a
second reader, never from a feeling. And what is asked again is kept better than what is read again
([a review of classroom studies, among others](https://par.nsf.gov/servlets/purl/10518320)). So each reader writes the rules down from memory first.

## Before each chart, from memory, into the log

`{"day":ID,"at":"08:00","kind":"recall","place":"...","turn":"...","entry":"...","stop":"...","target":"...","skip":"...","mistake_i_watch":"..."}`

One short line each, before opening a page again. Then compare with `his-trades.md` and correct yourself in the next line. A wrong recall is worth telling
in the report: it means the page is not clear.

## Top down, in this order, never skipped (his word: "top down analysis is the correct way to trade")

| Look at | Answer before going lower |
|---|---|
| Weekly in words, daily | Which way did the last break go? Where is price between the last swing high and low? |
| 4H | Bias. The nearest supply over price and demand under it, by candles. Which one is price going to? Which was just used? |
| 1H | The place inside that one, its gap. Which named high or low was taken, and did the hour close back? |
| 15m | Only now the turn: low, bounce, higher low, close over the bounce |

A 15m turn without an answer on the 4H is no trade, however good it looks.

## The mistakes

"before" means met before the counting began with round 3. From there on each count is read from a log.

| # | The mistake | Seen | Ask yourself before the order | Made impossible by |
|---|---|---|---|---|
| 1 | Waiting for the far high of the whole fall instead of the first bounce, so the turn was missed | 1 (chart 6) | Is there a nearer bounce that price already closed over? | The script, his chart as test |
| 2 | Rushing: an entry before any turn closed | before | Which 15m candle closed over which line? | |
| 3 | Steps of up to 8 candles, so turns inside them were seen late | 2 (round 3, one each) | | `step` stops at each close past a bounce, 23 Dec |
| 4 | Looking for the buy only, a sell turn closed meanwhile | before | Did a turn close the other way in the last hour? | |
| 5 | Forgetting the turn that closed in the night | 3 (round 7: one reader on chart 2, both on chart 3) | Every close past a bounce since 22:00, written down one by one: which is the newest that stands in a place, was price back since? | The script, 23 Dec |
| 6 | "Taken" said of a level price only came near | before | Did a wick go past it? By how much? | The script |
| 7 | A 1H zone on the way counted as the target, so a good trade was skipped as under 1R | before | Is this a 4H zone? | The script |
| 8 | A stop behind the small place while a bigger or untouched one stood just behind it | 6 (round 5 once, round 2 once, round 3 four times: both readers, the script) | What is the next 4H zone behind my stop, and how far? | The script, 23 Dec |
| 9 | An order in the middle of a 4H zone against it | before | Am I buying inside a supply? | The script, 23 Dec |
| 10 | A zone already used up drawn as fresh | before | Did a wick go through its far edge? Is a newer one inside it? | The script, 23 Dec |
| 11 | A trade closed because the day or the week was over | before | Its stop or its target, nothing else | The code, 23 Dec |
| 12 | A number written from the eye instead of the candles | before | Where was it read? | |
| 13 | Drawings on top of each other, a chart zoomed in too far | before | Can he read every candle and every name? | `show` refuses, a new timeframe opens wide |
| 14 | A later price told by a command before the day was read | before | | `play` and `after`, tests |
| 18 | An older day's high or low counted as yesterday's | 1 (the script, round 4) | Is it the day before the turn's own? | The script, 23 Dec |
| 19 | A place price had gone through carried the turn | 1 (the script, round 4) | Does the low stand inside it? | The script, 23 Dec |
| 20 | Several steps in one command, the decisions written afterwards | 1 (round 5, 24 of 65 decisions) | Did I decide before the next candle? | `step` refuses until `decide` is written, 23 Dec |
| 21 | A turn whose high or low is older than the zone that should carry it | 1 (round 7, stopped) | Was the zone complete when price made this high? | The script |
| 22 | A gap that holds the turn not written down, only the zones | 3 (round 8, chart 2, both readers, round 23, chart 2: a sell with a place left out) | Which three candles near the low leave a gap, on the 1H and the 4H? | |
| 23 | A 4H turn never looked for | 3 (round 8, chart 3, both readers, round 27, chart 1: seen at 10:00, and its place taken at the high of the whole move, not at its last high) | Did the 4H candle that just closed go over a 4H bounce? | |
| 28 | A 1H gap that reaches a little past the 4H place not seen, so the stop stood too near | 1 (round 16, won 1.1R) | Which 1H zone or gap overlaps the place and ends up to a quarter of its height further? | The script |
| 27 | A 1H zone completed by the last hour seen late | 1 (round 16) | Which 1H zone did the hour that just closed complete? | The script |
| 26 | A smaller, later low taken as the low of the turn | 1 (round 11, -1R) | Is this the lowest low since the top the fall began at, and was the place complete before it? | The script |
| 25 | A 4H zone completed in the night not on the list | 1 (round 10, won 1.1R) | Which 4H zones became complete at the closes since yesterday evening? | The script |
| 24 | A close to a new low or high taken as a turn | 1 (round 8, won 1.8R) | Was price beyond the line in the 12 hours before? | The script |
| 15 | A no on the card written down as a doubt, and the order set anyway | 2 (round 3, one each) | Is any answer of lines 1 to 5 a no or unclear? Then there is no order | |
| 16 | A small, slow turn against the 4H taken as control changed | 2 (round 3, both stopped) | Is it two average candles high? Did it leave fast? | The size: the script, 23 Dec |
| 17 | A turn that was over used up its high, so the fresh one from there was not seen | 2 (the script, rounds 1 and 3) | | The script, 23 Dec |
| 29 | "Price is at the zone" said while price was only near it (his picture, 24 Dec) | 1 (the script) | Is a candle in it, and did price stay by it since? | The script and `lab/ways.py`, 24 Dec |
| 30 | A way that breaks a zone stepped back into the middle of it | every chart at a zone before 24 Dec (164 of 164 asked) | Does it come back to the edge it broke, the retest? And does the way that holds stay out of the zone? | The script and `lab/ways.py`, 24 Dec |
| 31 | A drawing fixed for one chart only | before | Did `python cockpit/lab/ways.py` ask it on random charts, and does it fail on the old drawing? | `lab/ways.py`, 24 Dec |
| 32 | A new reader written without what the older one had learned: two of his three places to enter, his stop and his target were lost | 1 (24 Dec) | Did you read `concepts.md` first, and does `python cockpit/lab/shown.py` still find his trades? | `lab/shown.py`, one piece for stop and target, 24 Dec |
| 33 | What only weighs made a must: no order without an FVG. His own SOL short had none | 1 (24 Dec) | Would his four orders pass this rule? | `lab/shown.py`, 24 Dec |
| 34 | A checkmark drawn and called a V | every turn before 24 Dec | Do both arms end at the CHoCH line, and is it as fast back as it came? | `lab/v-shape.js`, 24 Dec |
| 35 | An order at an FVG price had already come back to (06:30, order at 08:00) | 1 (24 Dec, he saw it) | Did any wick reach the gap since its third candle? | `lab/liquidity.js` and its test, 24 Dec |
| 36 | A and B taken off the chart once a sweep was drawn | every sweep from 12:04 to 13:12 on 24 Dec | Are both ways still there after your drawing? | `test_day_playground.py`, 24 Dec |
| 37 | A turn after a 15m swing alone called a V | until 24 Dec, 13:12 | Which level or zone was swept? None, no V | `lab/liquidity.js` and its test, 24 Dec |
| 38 | The light stood beside way B after the window's height changed | 1 (24 Dec, he saw it) | Does the light still stand on its thing after the window or the scale changed? | `e2e/chart-light.spec.js`, 24 Dec |
| 39 | My words lay on the low they spoke of | 1 (24 Dec, first round) | Is all that is lit free of the words? | `e2e/chart-light.spec.js`, `tools/light-stress.js`, 24 Dec |
| 40 | Called strength by eye, the body was just under half (0.88 of 1.76 as shown, rounded) | 1 (24 Dec, first round) | Close to half? Then measure body and range before the word | the eye, 24 Dec |
| 41 | Highs and lows by my own count of 48 candles, where Nexus names them LH and LL | 1 (24 Dec, he saw it) | Which word does Nexus write there, and which level sits on it? | `lab/concepts.js`, `lab/tests/concepts.test.js`, 24 Dec |
| 42 | My label lay on a name of Nexus, its pointer beside its line | 1 (24 Dec) | Are all names free, does each pointer end on its line? | `tests/chart-light.test.js`, 24 Dec |
| 43 | A swing without its name: an old one out of sight had the very same price | 1 (24 Dec, seen on chart 2) | Does every swing in view wear its name? | `e2e/chart-drawings.spec.js`, 24 Dec |
| 44 | The newest candle in the middle after another day opened | 1 (24 Dec, seen on chart 2) | Does the newest candle stand at 70 percent? | `e2e/day-playground.spec.js`, 24 Dec |
| 45 | The line of PDL ran through the word BOS, my label lay on the line of P4HL | 1 (24 Dec, seen on chart 3) | Does any line run through a word? | `e2e/chart-drawings.spec.js`, 24 Dec |
| 46 | Four swing points asked of a daily that shows two | 1 (24 Dec, chart 4) | Is everything I am asked on the screen? | `lab/tests/concepts.test.js`, 24 Dec |
| 47 | In the words, 97.12 read like 9712 | 1 (24 Dec, chart 5) | Is every price in the words read at a glance? | `e2e/chart-light.spec.js`, 24 Dec |
| 48 | Under 1H I read the 1H's solid swings alone, never the chart's own dashed ones | 1 (24 Dec, he saw it) | Did I read the solid and the dashed line? | `lab/concepts.js`, `lab/tests/concepts.test.js`, 24 Dec |
| 49 | I called the dashed turns high and low, where Nexus names them LH, HL, LL | 1 (24 Dec, he saw it) | Is it Nexus's word, also where it is not written? | `tests/chart-light.test.js`, `lab/concepts-check.js`, 24 Dec |
| 50 | A name of Nexus stood under the words at the chart's top left, or under my line of words at the foot | 2 (24 Dec, charts 6 and 7) | Is every name in the view free of words? | `e2e/chart-drawings.spec.js`, `e2e/day-playground.spec.js`, 24 Dec |
| 51 | A swing's name lay on candles by a level's line, or a wick ran through it | 2 (24 Dec) | Does any wick or line touch a name? | `e2e/chart-drawings.spec.js`, 24 Dec |
| 52 | The chart shrank between two lit steps, 58 px a side where a few were enough | 2 (24 Dec) | Did the chart stand still while I spoke? | `e2e/chart-light.spec.js`, 24 Dec |
| 53 | A nearly even candle read by two decimals: strength for a shift down, indecision for a shift up | 2 (24 Dec) | Is a part within a twentieth of half? Then the exact prices first | none, by eye |
| 54 | The bar of a marked run lay on the candles and took the next click | 1 (24 Dec, a test found it) | Does a bar of controls cover candles while a tool is in hand? | `e2e/chart-select.spec.js`, 24 Dec |
| 55 | A dashed turn called "High" from memory of older charts, Nexus says HH | 1 (24 Dec) | Is it above the last High or HH, with no "Low" named since? HH. Else High. Lows the same way round | `lab/concepts-check.js`, by eye the rule |
| 56 | The volume was painted over the candles and the names, so an LL on a tall bar went pale | 1 (24 Dec) | Is every name as dark as the others? | `e2e/chart-drawings.spec.js`, 24 Dec |
| 57 | The violet frame cut a joined name, "HH · EQH" | 1 (24 Dec) | Is the whole name inside its frame? | `tools/light-stress.js`, 24 Dec |
| 58 | A tag's pointer ran through a name of Nexus, PDH | 1 (24 Dec) | Does any pointer cross a name? | `tests/chart-light.test.js`, 24 Dec |
| 59 | EQH lay on the wick of a candle between its two highs | 1 (24 Dec) | Does a wick run through EQH or EQL? | `e2e/chart-drawings.spec.js`, 24 Dec |
| 60 | The tag of a low stood far off, its pointer across the candles, to keep off a level's line | 1 (24 Dec) | Does each name tag stand beside its own point? | `tests/chart-light.test.js`, 24 Dec |
| 61 | A candle that closed 0.11 over the one before, written down as inside | 1 (24 Dec) | Say the close and the other candle's high and low side by side before the word | by eye |
| 62 | Two magnified boxes for two neighbour candles showed the same candles, one hid the chart, its pointer ran through candles | 1 (24 Dec) | Does any box or pointer lie on a candle while there is free room? | `e2e/chart-light.spec.js` (one box, Before on top), 24 Dec |
| 63 | On a daily the pointer ran through the next candle's body, and the frames of two neighbours cut into each other | 2 (24 Dec) | On wide candles: do two frames touch, does a pointer cross a body? | `e2e/chart-light.spec.js` (wide candles), 24 Dec |
| 64 | The light of one candle washed out the frame of the candle beside it | many (seen 24 Dec) | Does every lit thing wear its whole frame? | `e2e/chart-light.spec.js` (washes out), 24 Dec |
| 65 | A low whose name stood further down was framed together with six candles: which low was meant could not be seen | 1 (chart 85, 24 Dec) | Does each frame hold its own point and nothing else? | `e2e/chart-light.spec.js` (further off), 24 Dec |
| 66 | A pointer ran under a later tag, through another candle's frame or through the name beside its thing, a tag stood far from a tall candle | several (seen in 180 charts, 24 Dec) | Follow each pointer: does it reach only its own thing? | `tests/chart-light.test.js` (the scenes of the training), 24 Dec |
| 67 | The words under the candles broke the line between "Low" and its price 100.30 | 1 (chart 88, 24 Dec) | Does a name stand on one line with its price? | `tests/plain-text.test.js`, 24 Dec |
| 68 | A chart of structure answered without reading the six new candles | 1 (chart 18, 24 Dec) | Did I go candle by candle to the last one? The answer now names it | `lab/played.py` refuses an answer that ends too early, 24 Dec |
| 69 | A small high overlooked, and old levels sent again without a look | 2 (charts 2 and 3, 24 Dec) | For each new candle: is the one before it a turn? | by eye the rule, the script beside it |
| 70 | The swing's side assumed instead of worked out, once with its first turn outside the candles given | 3 (charts 7 and 40, 24 Dec) | Which two turns say it? If one lies further back, read the name on the chart | by eye the rule |
| 71 | A candle that opened past the level and closed back called a wick | 1 (chart 21, 24 Dec) | Where did it open? | `tests/test_played_round.py`, 24 Dec |
| 72 | A page file changed while a play ran: the page loaded anew and the play broke off | 1 (chart 32, 24 Dec) | Is a play running? Then no change in `cockpit/web` | none, a rule |
| 73 | A clock time written ahead, from feeling | 5 (24 Dec) | Did I read the clock? | none, a rule |
| 74 | A kill zone's level of the day before named as a level of today | 2 charts, the script and the judge with it (24 Dec, he caught it) | Is it from today, Berlin's day? How old is each level? | `lab/tests/levels.test.js`, 24 Dec |
| 75 | A rule written from Nexus's drawing alone, his own page not read again first | 1 (24 Dec) | What does `his-tools.md` say of this concept? | none, a rule |
| 76 | The levels of the stop before sent again while a tool was being mended | 2 (chart 18 of structure, chart 8 of levels, 24 Dec) | Did I read each new candle, and is a new period in them? One thing at a time | none, a rule |
| 77 | The round counted a level met after its period was replaced, against his rule on age | 1 (chart 9 of levels, 24 Dec) | Is this level still alive at this candle? | `met` in `levels.py`, two tests |
| 78 | Concept 2 called passed with the swing turned live only 2 times in 20 charts (his 226, 227) | 1 (24 Dec) | How often did each situation HAPPEN live? A state that never moves proves nothing. Did the critic agree? | the count per situation in `score`, the critic before each pass |
| 79 | Over the last HH I said HH after a Low had been named. Nexus says High: a Low wipes the high it compares with | 1 (chart 4 of the swing, 25 Dec) | Was the other side named Low or High since? Then the name starts again: High, Low | none, a rule |
| 80 | The light read the swing of the Nexus table before the table had the new candle | 1 (chart 4 of the swing, 25 Dec) | Is what I read of this very moment? | the light waits for the table, a test |
| 81 | Over a few stretches the newest candle crept under the Nexus table, and I counted those charts as clean pictures (charts 20 and 25 of the swing) | 2 (25 Dec) | Is the newest candle free, at its place, in every screenshot? | the view asked last counts at once, a test |
| 82 | The page showed the script's reading of the last candle before my answer was in, and the plan named an easier bar as the critic's | 1 (swing, found by the critic, 25 Dec) | Can I see the answer before I give it? Is this bar its own words? | nothing of the last candle is shown, the plan corrected |
| 83 | The first nine candles of the list had none before them, so the end of a leg could not be found there | 1 (chart 36 of the swing, 25 Dec) | Do I have nine candles before the first I judge? | nine more are listed, on the 1H too |
| 84 | The turn before the newest one named as the level, 0.05 off, and the allowance for reading by eye let it pass as right | 2 (charts 18 and 55 of structure, found by the critic, 25 Dec) | Is there a newer turn after this one? n-1 first, then the close | the last digit shown is all the room there is, a test |
| 85 | The words under the candles were cut in the middle at 160 letters | 1 (chart 16 of levels, 25 Dec) | Can I read every word to its end? | `Words` in `tests/test_day_playground.py`: whole or refused |
| 86 | The judge had no minutes on the first daily chart and stopped | 1 (chart 22 of levels, 25 Dec) | Did each timeframe get its first chart before the exam? | `tests/test_played_levels.py` |
| 87 | The words of the chart before still stood while the view went to the next one | 1 (chart 31 of levels, 25 Dec) | Do the words belong to the chart on the screen? | `e2e/day-playground.spec.js` |
| 88 | Yesterday's high was not in the list of the 5m, so it could not be read | 1 (chart 28 of levels, 25 Dec) | Does the list reach back far enough for every level? | yesterday's hours are listed, a test |
| 89 | The dealer promised rare moments that never came: it looked 40 candles ahead and the chart was over before | 25 Dec | Does the dealer play the chart as the round does? | `Dealing` in `tests/test_played_levels.py` |
| 90 | While playing the words told what the clock had changed, a hint before my answer | 25 Dec | Does the screen give away an answer? | told after the answer, a test |
| 91 | The levels' lines ran three times too far after quiet minutes and hid their names under the Nexus table | 1 (chart 48 of levels, 25 Dec) | Is a length counted in the timeframe's candles, or in the gap of the last two? | `tests/nexus-overlay.test.js` |
| 92 | I printed what was still rare before I read the chart | 1 (chart 54 of levels, 25 Dec) | Does what I print help me guess? Only the first two lines of the score between charts | none, a rule |
| 93 | The script and its judge both named New York AM's high as closed over twice, and lit a candle that never came near it. They read the levels apart, but one shared step said what each candle did, and it kept a dead line alive when a stop came late | 1 (chart 68 of levels, 25 Dec, found because my own reading differed) | Do the script and the judge share any step? When both differ from my eye, look at the bare candle before I believe them | `test_a_session_line_is_met_once`, `test_a_period_closed_past_is_met_from_its_other_side` |
| 94 | The last chart's words stood under the chart on the way to the next one. The empty words, the way and the new words were written within 5 ms, so the page never saw the empty ones | 1 (chart 69 of levels, 25 Dec) | Does the page rest on a state that may be written over before it looks? | `words of another timeframe are gone on the way, when the new ones are already written` |
| 95 | The calm training days ran out. To balance the weekdays the dealer dealt up to four days, kept one and lost the others unread | 1 (after chart 85 of levels, 25 Dec) | Does a choice use up what it does not take? | `test_a_day_dealt_and_passed_over_is_kept_for_the_next_chart`, `test_a_calm_day_is_looked_for_among_all_and_a_near_one_stands_the_other_way_up` |
| 96 | Old words stood on the way to a new chart of the same timeframe: the repair of chart 69 looked at the timeframe only | seen by the critic (25 Dec, charts 76 and 77) | Do the words of before leave on every way to another chart? | `e2e/day-playground.spec.js` (same timeframe), 25 Dec |
| 97 | I took an older small turn, or none, where a newer one stood, some by a hair (103.899 over 103.898) | 3 (charts 2, 4 and 6 of liquidity, 25 Dec, the script had each) | Did I write down every small turn of the stretch in order, candle by candle, before I named one break? | none, a rule: the whole list first |
| 98 | The page stood there empty: the browser had lost its copy of 12 files and the desk said "not changed" | 1 (chart 5 of liquidity, 25 Dec) | Does the page mend itself when a file comes empty? | `e2e/page.spec.js` |
| 99 | The show broke off at a turn after a change that had not reached that step | 1 (chart 5 of liquidity, 25 Dec) | Does a test tell a whole stretch with everything in it? | `test_a_whole_stretch_is_told_to_its_end_whatever_happened_in_it` |
| 100 | A level's line ran through the legend's prices, and two levels at one price had two tags | 1 (chart 6 of liquidity, 25 Dec) | Is each lit thing clear of the legend, and each price named once? | `e2e/chart-light.spec.js` |
| 101 | I overlooked a small turn made of two equal prices, twice on one chart (highs 98.8196 and 98.8196, lows 99.8579 and 99.8579 on the 1m). The second of the two is the turn once the next candle stays inside | 4 (charts 19, 26, 31 and 34 of liquidity, 26 Dec, the script had them). The list now marks two of one height with = | Did I look at every equal pair in the list, from the candle before the last stop on? | none, a rule: equal beside equal is marked first |
| 102 | A level price had stood past for 38 candles was "swept, a few candles later" | 1 (chart 16 of liquidity, 26 Dec) | Is a number said, or guessed? | `test_the_very_next_candle_is_one_candle_later` |
| 103 | "It turned down first, at the same close": the line contradicted itself | 1 (chart 19 of liquidity, 26 Dec) | Does each line hold when its number is zero? | `test_a_turn_is_shown_where_it_came_first` |
| 104 | I left the New York lunch low out of a turn: it was swept at 23:15, and I read at 00:45, when the lines of the day are dead | 1 (chart 23 of liquidity, 26 Dec, the script had it) | Which levels stood when price took them, not now? |  |
| 105 | The page and the script began the average candle at other candles, so a pair of highs was equal for one and not for the other | 1 (chart 20 of liquidity, 26 Dec) | Do both readings start as far back? | `test_the_script_starts_as_far_back_as_the_page` |
| 106 | A candle that swept one level and closed past the next was told as a sweep alone | 3 (charts 8, 15 of liquidity, and the critic's desk) | Does the line hold for all the candle did? | `test_a_candle_that_did_two_things_is_told_with_both` |
| 107 | A week's high swept, then left 45 points behind, was named as what brought the turn five weeks later | 1 (chart 24 of liquidity, 26 Dec, script and judge alike) | Would a trader still name this level at the turn? | `sweeps-years.js`, "hours past a level still count as a sweep" |
| 108 | I wrote that price "never came back" over yesterday's older high. It had closed back one candle later | 1 (chart 28 of liquidity, 26 Dec, the script had it) | Did I write down the first closes after each break, for the older pair of each kind too? | |
| 109 | A level price had stood past for nine hours was told as "The sweep did not hold" when price went over it again | 1 (chart 28 of liquidity, 26 Dec) | Was it a sweep at all? | `test_a_level_price_had_stood_past_for_hours_was_no_sweep`, `sweeps-years.js` |
| 110 | I left the New York PM high out of a turn's leg: it had been taken before midnight, and I read the turn after it | 1 (chart 31 of liquidity, 26 Dec, the script had it) | Did I go through all five sessions of the leg by name? | |
| 111 | A V was called good while price already stood past its point, and the newest turn was left out when an older one had a level | 1 (the critic, 26 Dec, 15 of 70 V's and 10 of 298 stops) | Is each line still true at the moment it is shown? | `test_a_v_price_has_gone_past_since_is_no_good_v`, `test_the_newest_turn_is_never_left_out` |
| 112 | I counted the way price goes myself, while a red CHoCH stood on the picture | 1 (chart 34 of liquidity, 26 Dec) | What was Nexus's last break on the picture? That comes first, my count after it | |
| 113 | The low of the day before the last was broken and never closed back, and I wrote only the present day's pair | 1 (chart 38 of liquidity, 26 Dec) | Each period twice: the pair now AND the pair before, high and low each, with the first closes after a break | |
| 114 | A level closed past by one candle and closed back by the very next was told as late alone, its wick of two candles left out | 1 (chart 42 of liquidity, 26 Dec) | How many candles closed past it? One: it is a wick, read it lower down | |
| 115 | A turn had taken three different 4H lows, and I named "P4HL" once | 1 (chart 54 of liquidity, 26 Dec) | How many levels were taken on the way, each with its price? One name for each, an older one of the same name too | |
| 116 | A turn's level was left out because price had stood past it for five closes days before, while its last stretch past it held two | 1 (chart 84 of liquidity, 26 Dec) | How many closes did the LAST stretch past each level hold, up to the turn? | |
| 117 | Two equal lows of days before were called open, though a wick had used them up before price closed past them. The round had not said it | 1 (chart 86 of liquidity, 26 Dec) | How did the FIRST candle that reached it close? | `test_an_old_pair_tells_whether_price_closed_past_it_and_came_back` |
| 118 | A V told at the last candle broke with the very next one, and I did not tell it again as lost | 1 (chart 87 of liquidity, 26 Dec) | Which V was told at the last candle, and did the next candle go past its point? | the checklist asks for it before the answer is taken |

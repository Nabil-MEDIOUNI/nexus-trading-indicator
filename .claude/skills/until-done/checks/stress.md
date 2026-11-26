# Stress: how to break a feature

A feature that passes on the happy path proves little. Try to break it where users break things. The kinds of test and
what each finds are in [stress-and-edge-cases](../references/stress-and-edge-cases.md).

## The questions

| Question | Cases |
| --- | --- |
| How many? | Nothing, one, many, 10,000 rows |
| How big? | The shortest and the longest name and text. A nine digit number, a negative, a zero |
| What data? | Missing, stale, half loaded, of the wrong type, with a hole in it |
| How slow? | The server answers in 5 seconds, in 30, never. The page says what it waits for, and the user can leave it |
| What if it fails? | The server is down, returns an error, returns half an answer. The message says what happened and what to do |
| What if I interrupt? | Refresh, Back, close and reopen, each in the middle of a save, a long job and a streamed answer |
| What if I repeat? | A double click, Enter held down, the same form sent twice |
| Two at once? | Two windows on the same record, both editing |
| Keys only? | Every task done without the mouse |
| What size? | Every width the user works at, and zoom at 80 and 150 percent |
| What text? | Right-to-left mixed with left-to-right, an emoji, one very long word |
| What time? | Each boundary of the clock (midnight, a clock change, a month and a year end, a leap day) crossed while it is open |
| In what order? | Steps taken out of order through the address bar: a locked stage, a deleted record, an id that does not exist |

These are the testers' standard questions: none, one and many. Too small, too big and just right. Create, read, change and
delete. First, last and out of order. Interruptions. Time zones and clock changes. Attacks by type of data (Test Heuristics
Cheat Sheet, Hendrickson, Lyndsay and Emery).

## The user's whole journey

Walk it from the first screen to the last thing it should produce, with real input, as the user would. A dead end, a
control that does nothing or a page that cannot be left is a failure.

## Faults

Throw these in at a step chosen by a seed, when the project has the means: the process killed mid-save, the machine asleep
mid-action, the store locked or the disk full, a settings file missing or broken, the clock jumping, a dependency dropping,
repeating, reordering or going silent, two actions on one record. After each, nothing is half saved and the user is told.

## Browser tests

Test what the user sees and does, never how the code is built: find a control by its role and its name. Each test stands
alone with its own data and seed. Everything outside the app is a mock. Assertions wait for the page, never a fixed sleep
(Playwright, Best Practices).

# Frame the goal: from an ask to a test that decides it

Most of the value of this skill is here. A loop on a vague goal runs forever or stops on a feeling. A loop on a test the
agent can run itself knows every round how far it still has to go, and can keep working for days.

"Build me a word processor compatible with Word" gives an agent nothing to work toward. This does: take the same complex
document with tables, fonts, tabs and formatting, open it in Word and in our editor, make the same edits in both, save both,
swap them, open each in the other program, screenshot all four and compare. That test was the whole prompt, and it carried
weeks of work. Describing success so that a machine can check it is the skill.

## The steps

1. **Write the outcome in one sentence**, in the user's words where you can. "Every page of the app looks right and works
   on a phone, a tablet and two laptop sizes, installable as an app."
2. **Imagine the hardest real use.** Before any check, picture the user putting the finished work through its worst
   realistic day: the complex document, a full working day on a phone, the ticket's edge case in both frameworks. Write
   that scenario down in two or three sentences. Checks built on the easy path pass while the real thing fails.
3. **Write the deciding test** (see below) from that scenario: one test, run by you without help, whose result says how far
   the work is from done.
4. **Read what is there before you write checks.** The repo, its tests, its docs, the ticket, earlier task folders, memory.
   Know the current state, so each check has a starting value. A check you cannot measure today needs its measure built
   first, and that is round 1.
5. **Split the outcome into checks**, the parts that make the deciding test pass. Each check is one statement with a **counted measure**, so a round can show it moved:
   tests passing x of y, pages clean x of y, suspects left, the number against its bar. A check that can only be true or
   false is split until one round can pass it. Each check has:
   - **the measure**: the command, test, script, count, or the exact look in a screenshot that decides it
   - **the bar**: the number or state that counts as passing, written now, never after the result
   - **the evidence place**: where the proof will be pasted (the ledger row, a test name, a file).
6. **Cover the whole ask, and only these unasked checks**: no regressions (the existing suites still pass), nothing broken
   elsewhere, the project's own rules (style, lint, layout shift, plain text), safety and data rules. For every check ask:
   what would a senior reviewer reject even if this passes? Make the check stronger rather than adding new behaviour. New
   things worth doing go to the follow ups, never onto the sheet, unless the user agrees.
7. **Mark what is out of scope** in a short list, so a round never drifts into it.
8. **Order the checks** by what unblocks the most others, then by risk. Measures first, then the riskiest unknowns, then
   the bulk, then polish.
9. **Write the budget** if the user gave one (rounds, hours, money), and the stop rule from [rounds](rounds.md).
10. **Show the user the sheet in a few lines** and start round 1 in the same turn. Wait for an answer only when the sheet
   holds a guess about their taste or their goal that would waste rounds if wrong.

## The deciding test

The one test that decides the task. It comes first, and the checks come out of it.

- **Against a reference, when one exists.** Do not ask whether the work is good. Ask whether it gives the same result as
  something already trusted, on the same input: Word for a document, the reference tool for a chart or a calculation, the source API for
  data, the live docs or the other framework for a component, the old version for a refactor, the user's own
  examples for a rule. "Matches the reference on N cases, x of N now" cannot be argued with.
- **A round trip, when the work has an inside and an outside.** Write then read, export then import, save in one and open
  in the other, the same input through two paths that must agree. A round trip catches what a one way check misses.
- **From outside, like the user.** It drives the real thing (the page in a browser, the file in the program, the command
  the user runs), not a function in isolation.
- **Counted.** It reports a score (cases matching x of N, pixels different, trades the same), so every round shows a move.
- **Cheap enough to run every round.** If the full test is slow, keep a fast slice for rounds and run the whole at the finish.
- **Test the test before trusting it**, as round 1:
  - it runs, and today's work scores where you expect (usually failing)
  - the reference itself passes it, or the case where the answer is known
  - a deliberate small break is caught by it
  A test that passes on broken work would carry every later round in the wrong direction.

When nothing can be checked by a machine (taste, a name, a design), the deciding test is a rubric written before the work and
the user's pick between variants, as the table below says.

## Making a fuzzy word measurable

| The ask says | A check could be |
| --- | --- |
| "looks good" | screenshots at the named widths show no cut text, no overlap (measured with element rects), no sideways scroll, spacing on the project's scale, and a fresh reviewer given only the screenshots finds no defect |
| "fast" | the named action under N ms at the 95th percentile on the named data, measured by a script |
| "production ready" | tests, lint and build pass, no console errors or failed requests on every page, error states shown, the app installs, titles set, a fresh review finds nothing blocking |
| "works" | the user's own scenario as an end to end test that drives the real thing, passing |
| "compatible with X", "the same as X", "a port of X" | the same inputs through X and through the work give the same outputs, x of N cases, with a round trip where files go both ways |
| "a good win rate" | a number written before the run, on data that never shaped the rule, against a random baseline |
| "well written" | the project's style rules pass a check script, a fresh reader summarises it back correctly in one line |
| "no more to add" | a fresh review finds nothing blocking and nothing to fix inside the scope (the levels below) |
| a creative ask ("a great page", "a better name", "a nice diagram") | a rubric of three to five named qualities written before the work, two or three different variants in round 1, the user picks one with your recommendation, the pick is recorded as a check, then the loop runs on the rubric |
| a bug ("it crashes", "it is wrong") | suspects left, counted, until one cause is proven, then the reproduction failing before and passing after |

Ask yourself of each check: could the work pass it and still be wrong? If yes, the check is too weak. Could the work be right
and still fail it? If yes, the check measures the wrong thing.

## When a check may change

- The user says so (write who and when in the ledger).
- Research or a measurement proves the check measures the wrong thing. Write the proof in the ledger, change the check, and
  tell the user in one line. Never change a check in the same round its result came in to make it pass.
- A check is never removed because it is hard. A hard check becomes the next round's target.

## The levels of a finding

Every finding, yours or a reviewer's, gets one level:

| Level | Means | Goes to |
| --- | --- | --- |
| Blocking | fails a check or a regression check | a round now |
| Should fix | a senior reviewer would reject it, and it is inside the scope | a round before finishing |
| Style | taste, wording, naming, with no rule of the project behind it | dropped with a line in the ledger, or to the user if it is about their taste |

Anything outside the scope goes to the handoff's follow ups, whatever its level.

## Confidence

"100 percent" means: the deciding test passes in full, every check passes with its evidence pasted, the regression checks pass, and a fresh review finds nothing
blocking and nothing to fix inside the scope. It never means the model feels sure. Agents reliably rate their own work too
highly, which is why the last word is a reviewer's, not yours.

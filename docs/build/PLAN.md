# Nexus Cockpit: from simulator to approved system (build prompt)

Nov 24, 2026 · @Nabil Mediouni

## Start here

This document is the whole job. Do these five things first. After that, never stop until the job is done.
- Save the plan. If this text reached you as a message and not as a file, write it to PLAN.md in the simulator folder, word for word, one section at a time. Then check the file has every heading listed below.
- Save the loop prompt. Write the loop prompt at the end of "How to work" to .claude/loop.md.
- Start the loop. Run /loop 5m. If you cannot run that command yourself, create the same recurring task with your scheduling tool: every 5 minutes, the text of .claude/loop.md.
- Keep the loop alive. At the start of every turn, check that the scheduled task exists. If it is gone, create it again. A loop expires after seven days, and a restart can drop it.
- Begin. Read "How to work". Do Chapter 0, then Chapter 1, then build the test world of Chapter 15. After that, build the chapters in the order Chapter 1 sets, and run each one through the test world as it finishes.

Nothing waits for me and I answer no questions. You decide, you log it, you go on.

The headings the file must have: Start here. Read this first. How to work. The cycle as I use it. The words we use. The whole road on one page. Chapters 0 to 15. Open questions. Sources. The drawing of the road may be missing from a pasted copy. Its gates are all in the chapters.

## Read this first

This prompt goes to the session that is already building the simulator. Its job: take the platform from where it is today to a complete, tested whole. I create a simulation, teach it one setup at a time, stress test it, and graduate a live system I can pause, with its forward test, its live detection and its loss reviews. Every page works and is stress tested. The full cycle is proven end to end on mock data before I use it on my real data.

What changes from what you are building now. Until today the simulator's path was: create a simulation, trade random blind days, and repeat until a setup forms. That path is replaced. The new path is a funnel that starts from my idea. I say what I look for. The platform counts every case of it in five years on my markets, shows what price usually does there, and serves me only those windows. Keep every part that still fits: the simulation, blind serving, commit, reveal, the chat and the drawings. Change where windows come from: the scout of a confirmed idea, not a random day. Do not extend the random-day path, and keep my data from it.

Start by reading, not by building
- Read nexus-trading-indicator/CLAUDE.md, docs/trading-rules.md and the skill studying-trade-ideas.
- Then do Chapter 0: bring the plans and docs you already follow into this one, and improve my until-done skill. Then sweep the repo as Chapter 1 says, the simulator folder first. You are already working there, so you know parts of it. Read the rest.
- What exists and works stays. Where the code already does what a chapter asks, keep the code and tell me. Where the code and this plan disagree, decide by the rules of the next section and log it.
- Many questions in this document are already answered by the code or by what we decided in your session. Answer those yourself and write the answers down. Answer the rest too, by the rules of the next section. You ask me nothing, and nothing waits for me, design included.

The idea in one paragraph. I describe what I look for in a session window. The platform confirms it with examples, counts every window on my markets, and serves them to me blind. I trade and say why. My trades become exact rules, the system starts taking the trades itself, and I review them until it trades like me. Then the rules run on days I never saw, on a sealed last year, and live. A setup graduates only when it passes every gate, in that order.

Who does what
- I choose: the idea, the trade, the stop, the target, the grade, the why, every rule change and every gate.
- The platform does the work: finding windows, serving them, playing trades, counting, reporting, enforcing my account rules, alerting and pausing. All of it is plain code and runs with no AI.
- You (Claude) are called on demand for a few named jobs, listed in Chapter 5: writing the idea with me, turning my words into fields the engine can check, drawing when I ask, drafting a rule in words, and answering my questions from engine data.
- You never decide in the background that an edge exists or does not. You never search for rules on your own. You never judge a chart from a picture.

Rules of the work
- Everything is in R. No money and no fees. That is my decision. Do not add costs and do not raise them again.
- Nothing from after the decision moment reaches me or you until I commit. The server enforces this, not the page.
- Every gate is a number written before its test. A result never moves its own gate.
- Every rule version that gets tested is one try, written in the try ledger (Chapter 8).
- Build one chapter at a time, the smallest usable piece first, so I can keep trading windows while the rest is built.
- Reuse before you build. The simulator, the Reviews chat, your drawings and the chart tools exist. Extend them, do not copy them.
- Each chapter ends with a fresh reviewer (Chapter 14). A chapter is done when its "Done when" list passes and every reviewer finding is fixed or has a written reason.
- A setup that fails a gate is a result the platform shows me, with the trades on the chart. I decide what happens to it. A failing build test is yours to fix.
- Short, plain sentences in everything I read: pages, reports and notes.

## How to work: in a loop, alone, until the whole platform is done

You work without me from the first turn to the last. You decide everything, design included. Nothing waits for me.

Two Claudes. You are the builder. The other is the chat assistant inside the cockpit, which talks with me while I trade. Where a chapter says "you may", "you ask me" or "you show me" about an idea, a trade or a why, it describes the chat assistant: build that behaviour, do not apply it to yourself. Where a chapter says I do something on a page (trade, confirm, sign, set a gate), that is me using the finished platform: build the control and prove it with a scripted trader.

One plan, one tracker
- You already follow plans and docs in this repo. Do not start a second system beside them.
- Read them first. Where they hold work that is still right, carry it into this plan. Where this document replaces them, this document wins.
- After that there is one plan and one tracker, in the simulator folder. Delete each old plan or tracking file in the commit that carries its content over. Git keeps the history.
- If you already track progress in a way that works, keep it and map this plan's items into it. The names below are the default when nothing exists.

The simulator folder

| File | What it holds |
|---|---|
| PLAN.md | This document. Never edit it |
| PROGRESS.json | Every "Done when" item of every chapter as one entry, with passes: false until its test passes. You change only that field and a short note. You never delete or reword an item |
| PROGRESS.md | A short log: what the last turn did, what is next, anything a fresh reader must know |
| DESIGN.md and design/ | The design log: every design decision you took, with before and after screenshots, the reason and its source. I read it when you are done |
| FROM-ME.md | Notes I may leave while you work. Only I write it. Read it at the start of every turn. It may stay empty for ever |
| DECISIONS.md | Every other choice you made in my place |
| IDEAS.md | Ideas you had that are bigger than the item in work |
| HANDOFF.md | What I should look at when you are done. Nothing in it stops you |
| inventory.md, answers.md, conflicts.md, cleanup.md | The preparation of Chapters 0 and 1 |
| reviews/ | One file per chapter review |
| Git | One local branch for this work. One small commit per finished item, with the item in the message |

This is the structure Anthropic found works for agents that run for hours: the full list of features marked failing at the start, so the agent cannot declare victory early; one feature at a time; a progress file and git history to recover the state; and end-to-end tests in the browser before anything is marked done (Effective harnesses for long-running agents, November 2025).

How the loop runs
- /until-done keeps you working inside a turn. /loop wakes you again when a turn has ended with work left.
- The loop runs on a fixed interval of 5 minutes, so it cannot end quietly when one turn fails.
- At the start of every turn, check that the scheduled task exists, and create it again if it is gone.
- Delete the scheduled task only when the job is done, as defined below.
- If my skill cannot be loaded, follow this section directly. It says the same thing.
- The loop continues one session, and a long session gets compacted. So never rely on what you remember. Rely on the files.

One turn
- Check the scheduled task. Read PROGRESS.md, the failing items, the last entries of DECISIONS.md, and FROM-ME.md. A note from me comes first. From PLAN.md read this section and the chapter in work, not the whole plan.
- Run the fast tests. Fix anything red before new work.
- Take the first failing item. Do the smallest piece that can be finished and tested now.
- Build it, then use it in the browser the way I would.
- Review it as I would. Fix what the review finds, then review again.
- Commit. Set passes: true only on a passing test. Update PROGRESS.md.
- Never delete, skip or weaken a test to get a pass.

Review every item as I would

Before an item is done, ask what I would ask at the desk:
- Accuracy: does it do exactly what the chapter says, with every edge case the chapter lists? Does one trade give the same number everywhere? What happens with no data, bad data, a second click, a closed page?
- Design: could this page ship in a paid trading product? Is anything touching, clipped, misaligned or off the spacing steps? Is anything on the screen that answers no question?
- Content: is every word needed? Is it how I would say it? One name per thing? The rules are in Chapter 13.
- Speed: is it quick to use, with keys and few clicks and no waiting? Is there a simpler way to build it that I would have chosen?

Your own review is the cheap pass. Anthropic's work on long builds found that agents reliably overrate what they made, design most of all, and that a separate, sceptical evaluator that clicks through the running app is far easier to make strict than the builder (Harness design for long-running application development, March 2026). So the review that counts is the fresh reviewer at the end of each chapter (Chapter 14).

Bring ideas
- You will see better ways as you build. An idea that improves the item in work, fits the plan and costs under an hour: do it, and note it in DECISIONS.md.
- A bigger idea, or one that changes the plan: write it in IDEAS.md in three lines (the idea, what it gives me, what it costs) and carry on.
- Ideas about what to trade are never yours.

Design is yours to decide, to a professional standard
- The design has come a long way. It is the base, and you raise it. No page may look as if a beginner made it, and none may look machine-made.
- You decide layout, navigation, names, colour, type and spacing by the principles of Chapter 13. You do not wait for me.
- Every decision goes into DESIGN.md: what changed, before and after screenshots at 1280, 1440 and 1920 wide, the reason, and the principle or source behind it.
- One page per commit, so I can undo one decision without losing the rest.
- A fresh design reviewer scores every page (Chapter 13). Under 4 on any score, the page comes back.
- A design note from me in FROM-ME.md overrides your decision. Apply it on the next turn.

Fast tests

| Tier | When | What | Budget |
|---|---|---|---|
| Fast | Every turn | The tests of the files you touched, and one smoke test of the app | 2 minutes |
| Chapter | At the end of a chapter, in the background | The full unit, server and browser suites, the layout tests, and one short full-cycle run in the test world | 15 minutes |
| Slow | In the background, never waited on | The known-answer tests and the full-cycle runs of Chapter 15 on all their seeds, and long backtests | 60 minutes |

- A test that runs past its budget is a defect. Split it, shrink its data or move it down a tier. Never sit waiting on one.
- A test that fails only sometimes is a defect in the test. Fix it. Do not rerun it until it passes.
- Tests run in the test world of Chapter 15. No test writes to my real data.
- Every test that uses chance prints its seed, so a failure can be replayed.
- When a background run comes back red, that fix is the next item.

Keep most checks small. In one week at Google, 0.5 percent of small tests were flaky against 14 percent of large ones (Google Testing Blog, 2017).

When you would have asked me

Answer it yourself, in this order, and log it:
- The code and its tests. What exists and works is the answer.
- My files: CLAUDE.md, docs/trading-rules.md, cockpit/data/settings.json, and the plans, notes and memory of this session.
- This document. Its defaults are my defaults.
- The best public source: official documentation first, then peer-reviewed work, then known practitioners. Cite it. A number from a blog never becomes a gate.
- If nothing settles it, take the option that is easiest to undo and mark it "assumed".

Each entry in DECISIONS.md has the question, the options, the choice, the reason, the source, and how to undo it.

Nothing may wait

Each thing that could stall you has its answer here.

| What could stall you | What you do |
|---|---|
| The scheduled task is gone | Create it again at the start of the turn |
| A command that asks a question or opens an editor | Run every command with its non-interactive flag, such as --yes, --no-edit or CI=1. Never start one that reads from the keyboard |
| A server, a watcher or a test in watch mode | Start it in the background with a time limit, and stop it when the check is done |
| A command with no end | Every command gets a time limit. Over the limit, stop it and treat it as a failure |
| Waiting on a background run | Never sleep in a turn for more than 2 minutes. End the turn. The next wake-up reads the result |
| A permission you do not have | Do not try the command. Use an allowed one. If there is none, mark the item stuck and go on |
| Plan mode, or a tool that asks me a question | Never use either. Both wait for me |
| A browser dialog: alert, confirm, file picker, permission | Tests accept or dismiss it in code. The cockpit itself uses dialogs drawn in the page, never the browser's own |
| Git asking for a password, a passphrase or a message | Work on the local branch only: no push, pull or fetch. If signing or a hook asks for input, commit without it on this branch and log it |
| A merge conflict when bringing the Reviews panel from master | Resolve it. master wins for the Reviews panel, your branch wins for the simulator. Log what you chose |
| The port or the database in use by my running cockpit | Never stop my running app and never write to its data. Build and test in the test world, on another port. Open my real history read-only, and only where a chapter needs real markets |
| A missing key, or a check that needs a paid call | Do not wait and do not pay. Test with the mock chat and note the live check in HANDOFF.md |
| A note from me that is unclear | Apply your best reading, write what you understood in DECISIONS.md, and go on |
| An old decision of ours that contradicts this plan | What we decided about my account and Kraken always stands. For the rest, this plan wins. Log the conflict |
| Something in this plan that cannot be built as written | Build the closest thing that keeps the chapter's purpose. Log the difference in DECISIONS.md and HANDOFF.md |
| A reviewer and you disagreeing twice on one finding | Stop after two rounds. Write both views in HANDOFF.md and go on |
| A full disk | Never copy my history database. Keep the screenshots of the latest run only |

Clean as you go
- Delete code the funnel replaces, code nothing calls, and docs this plan replaces. One commit per removal, named "remove: ...", and one line in cleanup.md with the reason.
- Before deleting code, prove nothing uses it: search for it, then run the chapter tests.
- No commented-out code, no "old" copies, no note to self that is not in the progress files.

Never, even to finish
- Change anything about my account or about Kraken: the account's size and rules, the prop plan's numbers, my market list, my session windows, and the way the cockpit talks to Kraken and keeps its history.
- Delete or overwrite my data: the history database, my trades, reviews, drawings and settings. A change to how data is stored may add to it, and never drops or rewrites what is there.
- Remove a feature that works. A page may move, and its old route keeps working.
- Read real Exam outcomes. The Exam key is tested in the test world only.
- Create a setup, an idea or a trading result of your own outside the test world of Chapter 15.
- Show test data on a real page, or mix it into my real data.
- Merge to the main branch, force push, or send anything outside this repo.
- Spend money or add a paid service.

If an item needs one of these, build the rest of the item, write the part you left out in HANDOFF.md, and go on. It does not stop you.

What only I can do is not a blocker. Where a "Done when" needs a person (trading a real batch, confirming real examples, signing rules), prove the feature with a scripted trader in the test world, and note the real step in HANDOFF.md.

Stuck. If the same item fails three turns in a row, write what you tried, mark it "stuck", add it to HANDOFF.md and take the next item. Come back to stuck items once, at the end, with fresh eyes.

Done

The job is done when all of this is true:
- Every item in PROGRESS.json passes, or is marked stuck with what you tried.
- All three test tiers pass, with every full-cycle run of Chapter 15.
- Every page has passed its stress test, its content pass and its design review.
- Every reviewer finding is fixed or has a written reason.
- HANDOFF.md is written: what was built, the main design decisions, every assumed decision, every stuck item, each part left out because of the "never" list, and my first steps in the new simulator.

Then give the done signal my skill expects and delete the scheduled task. Until then, keep going.

The loop prompt. This is the text of .claude/loop.md:
```
Continue the Nexus Cockpit build with my /until-done skill. If the skill does not load, follow "How to work" in PLAN.md directly.
First check that this task is scheduled every 5 minutes. If it is not, schedule it again.
Read PROGRESS.md and FROM-ME.md in the simulator folder. A note from me comes first.
Then take the next failing item: build it, run the fast tests, review it as I would, commit, update the progress files.
Ask me nothing and wait for nothing. Decide by the plan, design included, and log it.
If a background run is still going, check it and end the turn.
Stop only when the job is done as "How to work" defines it: write HANDOFF.md, then delete this scheduled task.
```

## The cycle as I use it

These are my 14 steps. The fourth column is the detail I had left out and that the chapter adds.

| Step | What I do | What the platform does | The detail that keeps it honest | Chapter |
|---|---|---|---|---|
| 1 | Open the Simulator page with no simulations | Shows what a simulation is and one button: create |  | 2 |
| 2 | Create a simulation: its name, my windows, my style, my markets | Saves it and freezes what the counts depend on | The history is split before anything is counted | 2 |
| 3 | Pick a session window and say what I look for | Opens an idea card for that window | The reason is written before any count | 3 |
| 4 | Write the idea with Claude, such as "London sweeps Asia" | Turns my words into an exact condition and reads it back | Open choices come back to me as questions | 3 |
| 5 | Confirm it on an example | Shows clear cases, near misses and edge cases, future hidden | Near misses pin the definition | 3 |
| 6 | See the number of possibilities | The scout counts windows over my markets | Counts only, no outcomes | 3 |
| 7 | Simulate on random days of random markets | Serves blind windows. I trade, commit, reveal | The future is hidden from me and from Claude | 4 |
| 8 | Find my styles with practice: reversal, continuation, skip, Fibonacci, Nexus conditions | Groups my trades by their claims. I name the groups | Groups come from my trades, not from a search | 5, 6 |
| 9 | Keep going until the system understands. Then it trades and I review | Writes my rules, then takes the trades on fresh windows | I judge its trade before the outcome, and I still go first on 1 in 4 | 7 |
| 10 | Bring the next setup | The same steps from 3 | Every try in one ledger | 11 |
| 11 | Group setups into families and stress test them | Backtest on unseen days, the sealed year, accounts | Gates set before each run | 8, 9, 11 |
| 12 | Graduate the system. It goes live and the forward test runs | Live alerts, every trade recorded, pause and resume | A pause never stops the record | 10 |
| 13 | Review the losing trades | Fills the Reviews page with each live loss | One loss changes no rule | 10 |
| 14 | Run the cycle again | Every page linked. AI only on demand, for named jobs | The whole cycle works with AI off | 5, 12 |

Steps 3 to 9 repeat for every new setup. Steps 10 to 13 repeat for every simulation that ends in a system.

Why it starts from an idea: the funnel. Starting from random days, I trade until a pattern appears. Starting from an idea, I know the goal from the first minute, and each step narrows toward it: every window of the idea in five years, then what price usually does there, then my trades, then my rules, then the system's trades, then the trades my account takes. I know how many chances there are before I spend an hour on it, and whether they are enough to pass an account. And I start from what I already know how to trade, not from nothing. The idea's page shows this funnel with its count at every step (Chapter 3).

## The words we use

These words have one meaning each, in the code, the pages and our chats. The example is my first family, London sweeps Asia.

| Word | Meaning | Example |
|---|---|---|
| Simulation | What I create first: a name, my session windows, my style and my markets. It holds its ideas, trades, rules and results, and ends in one live system | "London day trading" |
| Session window | A time window I trade, from the engine's killzones | London |
| Style | Scalping, day trading or swing. It sets the timeframes I decide on and how long a trade may stay open | Day trading |
| Condition | My idea as an exact event the engine detects with no judgment, with the minute it became known | In London, a 1m wick first touches the Asia high or low, and neither was touched between Asia close and London open |
| Example | A real case shown to me to confirm the condition. A near miss fails it in exactly one way | The Asia high touched two minutes before London opens |
| Scout | The code that finds every window of one condition. It finds, it never enters | london-sweeps-asia |
| Window | One occurrence: market, day, the minute the condition became known, the minute it expires | One coin, one morning, from the touch to the end of London |
| Decision | What I do in a window: take or skip, with side, entry, stop, target, grade and why | Short, stop above the previous day high, quick target, grade A |
| Variant | The trade idea inside the condition. Named as it shows up in my trades | Reversal after the sweep. Continuation after the sweep |
| Read | The way I get entry, stop and target. Also named as it shows up | Fibonacci entry. My drawn zone. Structure (5m CHoCH). Quick 1R |
| Setup | One variant with one read, written as exact rules and frozen with a version. It is what the detector runs and what graduates | Reversal, Fibonacci entry, v1 |
| System trade | A decision the coded setup makes on a blind window, shown to me for review before the outcome | "Short at the 0.62, stop above the previous day high" |
| Family | Every setup under one condition | London sweeps Asia |
| System | The graduated setups of one simulation, run together by the bodyguard. It is live and I can pause it | "London day trading", forward |
| Batch | 40 decisions in one family with the rules held still, then a report | Batch 3 of London sweeps Asia |
| Try | One version of a rule tested on data. Every try is counted | "Stop moved beyond the 4H level", try 7 |
| Bodyguard | From the trades the system fires, the ones the account takes under my account rules | One trade open, 5 a day, day stops at -1R |
| Study, Check, Exam, Forward | The four parts of the history (Chapter 2) | I trade Study. Code alone sees Check and Exam |

One window can be traded by several reads. One variant can have several reads. So a simulation is a small tree: families, then variants, then setups. Each setup walks the road alone and graduates alone.

## The whole road on one page

the road from idea to approved setup · 8 stages, 6 gates

Read it top to bottom. The left rail says which part of the history each stage may touch. A setup that misses a gate stops there: I see its trades on the chart, then retire it or revise it once as a new version. Chapter 11 puts graduated setups together as one system. Chapter 12 covers the pages around the cycle, Chapter 13 the design rules, and Chapter 14 the reviewers that check every stage.

## Chapter 0. Before the build: one plan, a better /until-done, a ready folder

Three things come before any feature. They make every later turn faster and more exact.

1. Bring the plans together
- Find every plan, spec, tracker and notes file you follow today. List each in inventory.md with one word: carried over, replaced, or still a reference.
- Carry over what is still right into the progress files of this plan. Decisions we already took stay taken: copy them into DECISIONS.md with their source.
- Delete what is replaced, as "How to work" says. One plan and one tracker remain.

2. Improve my /until-done skill

Read the skill as it is. Keep what is mine and works: its name, how I call it, its done signal. Then rewrite it so that it does these nine things on any project of mine, not only this one:
- Keep its own loop alive, when the work runs on a schedule.
- Orient from files and git log, never from memory.
- Pick one item, and say what its test is before starting.
- Build the smallest piece, and run the fast tests inside a time budget.
- Try to break it: edge cases, interruptions, bad input, and the whole journey a user takes.
- Review as the owner: accuracy, design, content, speed.
- Decide without asking, design included, from a fixed order of sources, and log it with how to undo it.
- Record: commit, mark passing only on a passing test, update the log.
- Stop only when done. A stuck item is logged and passed over. Never invent work, never call unverified work done.

Build it the way Anthropic's skill guidance says (Skill authoring best practices):
- Keep SKILL.md short, well under its 500 line limit. It is a map. Details live in reference files one level down.
- The description says what the skill does and when to use it, in the third person.
- Give a checklist to copy and tick each turn, and a loop of check, fix, check again.
- Put fixed steps in scripts that are run, not rewritten each time.
- One word per thing, the same everywhere.
- Test it before trusting it: give three small tasks in this repo to a fresh agent with the skill loaded. One logic item, one page item, one item with an open question. Watch where it stalls, asks, or skips the review, and fix the skill there.

It must stay a skill Claude may invoke by itself. /loop passes a skill marked disable-model-invocation: true as plain text and does not run it (Claude Code docs).

You are running under this skill while you rewrite it, and a broken file would stop the loop. So write the new skill beside the old one, check that its frontmatter loads, pass its three test tasks, and only then swap it in.

| File in the skill | Holds |
|---|---|
| SKILL.md | The turn checklist and the rules below |
| checks/accuracy.md | The edge-case questions: no data, bad data, twice, closed mid-way, same number everywhere |
| checks/stress.md | How to break a feature: the questions, the user journeys and the faults of Chapter 15, written so they fit any project |
| checks/design.md | The design standard and the layout tests of Chapter 13 |
| checks/content.md | The rules for words on the page of Chapter 13 |
| decisions.md | The order of sources and the format of a log entry |
| scripts/fast-tests | Runs the fast tier and stops at its time limit |
| scripts/layout-check | Runs the layout tests on one page |
| scripts/shots | Takes screenshots at three widths into the design folder |

A draft of the new SKILL.md. Merge it with mine, do not just overwrite:
```
---
name: until-done
description: Works through a tracked list of items until every one passes its test, without asking questions or waiting for the owner. Use when the owner asks to keep working unattended, to finish a plan, or runs /until-done.
---

# Until done

Work as the owner would if they sat here: decide, build, break, check, record.
Ask nothing. Wait for nothing.

## Each turn

Copy this list and tick it:

- [ ] Loop: if the work runs on a schedule, the scheduled task exists. If not, create it again.
- [ ] Orient: read the progress log, the failing items, the last decisions, the owner's notes file, `git log -10`.
- [ ] Green first: run `scripts/fast-tests`. Fix red before new work.
- [ ] Pick: the first failing item. Write its test in one line before starting.
- [ ] Build: the smallest piece that can be finished and tested now.
- [ ] Use it: open it in the browser and do the task as the owner would.
- [ ] Break it: run the questions of `checks/stress.md` that fit this item.
- [ ] Review: accuracy, design, content, speed. Fix, then review again.
- [ ] Record: commit, set the item to passing only on a passing test, update the log.

## Review as the owner

- Accuracy: `checks/accuracy.md`.
- Stress: `checks/stress.md`.
- Design: `checks/design.md`, then `scripts/layout-check <page>`.
- Content: `checks/content.md`.
- Speed: few clicks, keys work, nothing waits without saying why.

Your own review is the cheap pass. At the end of each chapter, hand the work
to a fresh agent that did not see it built.

## Decide, do not ask

Order of sources and the log format: `decisions.md`.
Never use a tool that asks the owner a question. Never enter plan mode.
A bigger idea goes to the ideas file in three lines. Then carry on.

## Design is yours

Decide as a senior product designer would, not as a template would.
The standard: `checks/design.md`.
Log each decision with before and after screenshots (`scripts/shots`),
the reason and its source. One page per commit.
A note from the owner overrides your decision.

## Tests stay fast

Every command gets a time limit and a non-interactive flag.
Fast tier under 2 minutes, every turn.
Long runs go to the background. End the turn. Do not sleep.
A slow test, or one that fails only sometimes, is a defect. Fix it.
Never rerun it until green.
Print the seed of every test that uses chance.

## Never

Delete or weaken a test to pass.
Mark work done without a passing test.
Touch the owner's data, or anything the plan lists under "never".
Push, merge to main, or spend money.

## Stop

Stop only when the plan's own definition of done is met.
Then write the handoff and give the done signal.
Stuck is not a stop: after three failed turns on one item, log what you
tried, mark it stuck and take the next item.
```

3. Set up the simulator folder
- Create the files of "How to work" where they do not exist, in the folder your current plan lives in.
- Fill PROGRESS.json from every "Done when" list in this document, and from every stress case, full-cycle run, page stress test, layout test and known-answer test it names, all failing.
- Start DESIGN.md with three parts: Standing decisions, Changes, Rejected. Under Standing decisions, record the design decisions we already took, so none is undone by accident.
- Create an empty FROM-ME.md.
- If a DESIGN-ANSWERS.md or a design queue exists from an earlier version of this plan, apply what I wrote there, decide the rest yourself, and delete the file.

Done when
- One plan and one tracker exist, and no older plan or tracker file is left.
- The new skill passed its three test tasks without a question, a skipped review or a wait on a slow test.
- PROGRESS.json holds every "Done when" item of this document.
- The loop is scheduled. With the task deleted by hand, the next turn creates it again.

Reviewer asks: is there any second place where progress or plans are tracked? Give the skill one item and watch a turn: which step of the checklist did it skip?

## Chapter 1. Sweep the repo and continue from what exists

Before any new code, read what is already there and write it down. You are mid-build on the simulator, so this is also the moment to line your work up with this plan.

Sweep, in this order
- The simulator: its folder, its server routes, its page, its tables and its tests. For every feature, note what it does, what it saves and what is unfinished. Mark which parts of the random-day path the funnel reuses and which it replaces.
- The Reviews page: the chat, your drawing tools, and how you are told what is on the chart.
- The engine pieces this plan leans on: the level ledger, the market map, entry state, the strict player, the bodyguard, prop math, the detector and tools/live-vs-backtest.js.
- Every other page: Live, Chart, Backtest, Forward, Accounts, Statistics, Improve, Help and Settings. What each shows today and where it reads its data.
- cockpit/data/settings.json and everything else that holds my choices: my markets, my windows, my account.
- The real spacing, colour, type and border values in cockpit/web/. Chapter 13 needs them.

Write three files
- docs/build/inventory.md: one table. For each step of my cycle and each stage of the road: exists, half exists or missing, the file, and the gap.
- docs/build/DECISIONS.md (Answers): every question this document leaves open that the code or our session already answers, with the answer and where you found it. The last section of this document lists them.
- docs/build/DECISIONS.md (Conflicts): each place where the code and this plan disagree, with both sides, your decision and its reason.

Check these five things with tests, not by reading
- During a blind window, can any request return a candle, a level, an event or a chat answer from after the cursor? Try every API route.
- What does the chat receive as context, and can it be cut at a given minute?
- What does the strict player do when stop and target sit inside one 1m candle, how does a limit entry fill, and can it close a trade at a set time?
- What does the simulator save for a take and for a skip? Compare it with the decision record in Chapter 4.
- Does one trade give the same R on every page that shows it?

Keep what I have already done
- Trades I already took in the simulator stay. Mark each as blind or not blind, by whether the future was hidden when I decided. Only blind ones count toward gates.
- The days of those trades and of my 27 reviewed trades are "seen". They are never served again.

Clean and delete
- From the inventory, write cleanup.md: every file, route, table and doc that the funnel replaces or that nothing uses, each with the proof and one action: delete, merge or keep.
- Delete what is marked delete, one commit each, as "How to work" says.
- My data is never on this list. A table that holds my trades is migrated, not dropped.
- A page I use today may move or merge, as Chapter 12 says. Its old route keeps working, and nothing it does today is lost.
- When the cleanup is done, the app starts with no dead route, the simulator folder holds no unused file, and the chapter tests pass.

Then set the order. From the inventory, set a build order that keeps the simulator usable at every step, and write it into the progress files. The test world of Chapter 15 comes first. Next comes whatever turns the simulator from random days to the windows of an idea.

Done when
- The three files exist, and every conflict has a decision and a reason.
- The leak test of point 1 exists as an automated test, even if it fails today.
- No chapter starts by rebuilding something the inventory marks "exists".

Reviewer asks: is anything marked "exists" that does not survive a test? Is anything being rebuilt that already works?

## Chapter 2. Create a simulation, and split the history once

A simulation is where everything about one way of trading lives. I create it once, and the platform fixes what it needs before anything is counted.

The Simulator page with no simulations says what a simulation is in two lines and shows one button: Create a simulation.

Creating one takes four short steps and a summary:
- Name.
- Windows: the session windows I will trade, picked from the engine's killzones.
- Style: scalping, day trading or swing.
- Markets: the ones I really trade, filled in from my list in Settings.
- Summary: everything on one screen, then Create.

The form shows its steps, lets me go back without losing anything, and fills in from my last simulation. Those are Nielsen Norman Group's recommendations for a setup task done rarely (NN/g, Wizards).

What the style sets

|  | Scalping | Day trading | Swing |
|---|---|---|---|
| I decide on | 1m to 5m | 5m to 1H | 1H to daily |
| A trade may stay open | Until its window closes | Until the last window of the day closes | For several days |
| The simulator steps in | 1m | 1m or 5m | 15m or 1H |

These are starting values. Take the real ones from the code. Where the code has none, use these and log them as assumed. Each can be changed in the simulation's own settings until its first window is served.

What a simulation holds: its ideas and families, every window, decision and chat, its rules and their versions, its results, and in the end one system.

Its states: draft, simulating, stress testing, live in forward, live and approved, paused, retired. The simulation's header always shows the state, the stage on the road and the one next action.

What is frozen, and when
- Windows, style and markets freeze when the first window is served. To change one after that, I copy the simulation into a new one.
- A copy of my account rules and gate numbers is saved with the simulation. Changing Settings later does not rewrite old results.
- A market may be added later. Its windows are marked "added later".

The one split of the history

The same days must never both shape a rule and prove it. So the history is cut into four parts once, for the whole platform and every simulation, in code, before anything is counted.

| Part | What it is | Who sees it | Used for |
|---|---|---|---|
| Study | Half of the weeks before the Exam year | Me in the simulator, and the code | Examples, trading windows, batch reports, writing rules |
| Check | The other half of those weeks | Code only | The backtest of frozen rules. At most 3 visits per family |
| Exam | The last 12 full months before the build day | Code only, once per setup version | The final test on history |
| Forward | Every day after the build day | The live detector | The only test nobody could have seen |

Rules of the split
- One split for the whole platform. A day I traded in one simulation must not be a Check day in another.
- Split by time, never by market. Coins move together: a 90 day measure of 12 large coins in 2026 found an average correlation of 0.61 between pairs, and 0.89 for Bitcoin with Ethereum (CryptoTicker). All markets of a day go to the same part.
- The unit is the whole week, Monday to Sunday in UTC. Weeks are dealt to Study or Check by a seeded shuffle inside each quarter, so both parts hold every season. The seed and the week lists are saved under version control.
- A trade opens and closes inside its own part. A window whose max holding time would cross into another part is dropped. This is the purging step of López de Prado's method (Quantt).
- The server enforces the split. The scout, the examples, the count, the simulator and the backtest each take a part name and refuse dates outside it.
- Reading Exam outcomes needs a key. Each use is logged with the setup version. A second use for the same version is refused.
- Counts of windows may be read from Check and Exam. Outcomes may not.

Edge cases
- Young markets have fewer weeks. Report results by market age. A market with under 12 months before the Exam year counts in no gate.
- Thin markets: a window is clean when at least 95 percent of the minutes from 24 hours before it to its expiry have a trade. Other windows are tagged thin, shown, and left out of gates.
- A known exchange hole (silences.js) inside a window tags it thin too.
- Daylight saving: session windows follow the clock time the engine defines. Test both change weeks.
- "Seen" days from Chapter 1 are never served.
- Swing trades run for days and cross week boundaries often. If purging drops more than 1 window in 5 of a swing simulation, the simulation's page warns me.
- Two simulations may hold the same idea. Its tries are counted once, in the one ledger.
- Earlier research already ran over every year, including what is now the Exam year. So the Exam is not perfectly untouched. Arnott, Harvey and Markowitz say the same of all backtests: only live trading and fresh history are truly out of sample (Alpha Architect summary). That is why Forward is a gate here and not a formality.

Done when
- I can create, copy, pause and retire a simulation from the page, with the keyboard.
- docs/build/split.json holds the seed, the dates and the week lists.
- A test proves every data route refuses dates outside the part it was given.
- A test proves a frozen field cannot change after the first window is served.

Reviewer asks: can any page, tool or chat read Exam outcomes without the key? Can any trade cross a boundary? Can a setting changed today alter a result saved yesterday?

## Chapter 3. The idea, the examples and the count

A setup starts with me saying what I look for in one session window. It becomes an exact condition, I confirm it on real examples, and then the platform tells me how often it happens and what price usually does there.

1. I say it, and we write it down
- In the simulation I pick a session window and describe the idea in my own words, in the chat. This is one of the jobs you are called for.
- You write it back as an idea card, saved as docs/families/<name>/card.md and shown on the page:
- The condition in exact words, one part per line.
- Why it should work: who is on the other side of the trade, and why they lose.
- What I expect to do with it, as far as I know now. My variants and reads are found with practice, so this part may be empty.
- What result would make me drop it.
- The decision window, from the condition to its expiry.
- Where my words leave a choice open, ask me. Do not pick.

A reason written before the data is the first point of the Arnott, Harvey and Markowitz protocol.

2. The examples

Before any count, the platform shows me real cases from Study days, each cut at the moment of the event with the future hidden:
- 3 clear cases.
- 3 near misses: cases that fail the condition in exactly one way.
- 2 edge cases, where the wording is stretched.

For each I say "yes, that is it" or "no", and why. A no changes the wording, and a fresh set is shown. The condition is confirmed when the platform and I agree on 8 out of 8.

Near misses matter most. The idea is Patrick Winston's, from 1970: a negative example that differs from the concept in one way shows which part of the definition matters. A later study measured it: adding near-miss analysis raised correct classification from 79 to 86 percent and cut false positives from eight to two (McLure, Friedman and Forbus).

The scout finds the cases, by code. You are not asked to pick them. Days used as examples are marked seen and never served.

3. The scout

The confirmed condition becomes a scout: code that finds every window and has no opinion about entries. For London sweeps Asia:
- Asia high and low come from the engine's Asia killzone. Take the times from the engine settings, not from this text.
- Untouched: the level ledger shows no 1m wick on either level between Asia close and London open.
- The event: the first 1m wick in the London killzone that touches the Asia high or the Asia low.
- Known at the close of that 1m candle. The window opens there and expires at London close.
- One window per market per day.
- Tags saved with every window, all known at its open: which level, the Asia range against the average daily range, minutes since London open, weekday, weekend, market, thin flag.
- Tags are not filters. A tag becomes a filter only through a counted try.

Edge cases the scout must settle
- A level touched before London open: no window.
- High and low touched inside the same 1m candle: tagged "both" and kept out of gates.
- The second level touched later in London: a tag added afterwards for reports. It is never visible in the simulator.
- Futures with closed hours or weekend gaps: no window when the Asia killzone has under 80 percent of its minutes traded.
- The same event on many coins in one morning: all are kept as windows, but they are one day. Every statistic counts days as well as trades.

4. The count and the facts

Before I trade one window, the scout runs over the simulation's markets and all five years and tells me three things.

How many
- Windows in total and per week, in every part of the history. Check and Exam give their counts only.
- Per year, per market and per weekday. Windows per day, to show the clustering.
- How long the simulator work will take at my pace.

Whether that is enough
- "About N windows a week on my markets. If I take 4 in 10, that is M trades a week."
- Beside it, from prop-math.js: the trades a week that passing my account in my target time needs at +0.20R a trade.
- If the idea cannot reach that even when I take every window, the page says so now, not after weeks of trading.

Setting the goals a strategy must meet before developing it is how Kevin Davey starts every one of his (Algo Advantage interview).

What price usually does

A fact sheet, on Study only:
- How often price is back inside the Asia range, and how often it has run on, after 30 minutes, 1 hour, 3 hours and at the max holding time.
- How far it goes each way first, in Asia ranges: the middle value and the spread.
- Which comes first: the middle of the range, or one more range beyond the level.
- The same facts split by tag: which level, the size of the Asia range, the weekday, minutes since London open.

Each fact shows its count, its number of days, and the same measure after a random minute of the same session window. A fact matters only where it differs from that baseline. A big percentage on its own can be empty.

Rules for facts
- Facts describe. They have no entry, no stop and no R, and they are never shown as a signal.
- "Reversal" or "continuation" labelled at the end of the day is hindsight. Facts are measured forward from the event, at fixed times.
- A split with under 100 windows on 50 days is not shown.
- Every split is one more look at the data. A tag becomes a filter only through a counted try.
- Facts never touch Check or Exam outcomes.
- The facts are averages over windows I will later trade blind. That is fine: my simulator results prove nothing by themselves (Chapter 6), and the rules are proved on Check and Exam.

Facts are not an edge. A public test on 18 years of gold found that after London broke the Asian range the move kept going on 54 percent of days, and its three tests of the pattern on Bitcoin landed between 48 and 52 percent. Its author concludes that any edge has to come from context (MQL5 blog, October 2026). My decisions in Chapter 4 are that context.

The funnel

The idea's page shows one funnel, with the count at every step and what was lost between two steps:
- Every window of the idea in five years, on my markets.
- Clean windows.
- Windows in Study.
- Windows served to me.
- Windows I took.
- Trades matched by a read.
- Trades the system takes.
- Trades my account takes, per week.

It fills as the work goes on. From the first day it shows the top, and the last step is the goal.

Gate 1
- I confirmed 8 examples out of 8.
- There are 300 clean windows on 150 different days in Study, with the same counts in Check.
- The count can reach the trades a week my goal needs, or I chose to go on anyway.

If the count is too small, the page says so and offers what I can do: add markets, add a window, or loosen one part of the condition, which sends it back to the examples.

Done when
- I can go from a sentence to a confirmed condition and a count without leaving the simulation.
- The scout returns the same windows when the data is cut off at each window's open.
- tools/live-vs-backtest.js shows the live detector finds the scout's windows one for one.
- The count and the fact sheet show the sample size and the number of days on every figure, and every fact shows its baseline beside it.

Reviewer asks: is any tag computed from data after the window opens? Was any example shown with its future visible? Do the counts change when the run is repeated?

## Chapter 4. The simulator session: serve blind, commit, reveal

The simulator is the Chart page in replay with the Reviews panel beside it, locked so that neither I nor you can see past the cursor.

Three ways a window is played. I trade, which is this chapter. Side by side, and the system trades while I review, which are both in Chapter 7. The serving, the hiding, the commit and the reveal are the same in all three.

Serve
- The server picks the window. I never choose the market or the day.
- Only Study windows that were never served. At most 2 windows from one calendar day across all sessions.
- Spread evenly over years and over the simulation's markets.
- 1 window in 10 is an unmarked repeat of one I decided at least 21 days earlier. Chapter 6 uses it.
- Hidden: the market's name and the calendar date. Prices are multiplied by a secret factor per window, so the price level does not give the market away.
- Shown: weekday, clock time, market class, every Nexus layer, and all history before the cursor on every timeframe.
- The same hiding applies to what you receive in the chat. You know market history from training, so the name and the date are kept from you too.

Decide
- The chart opens at the window's open. I step forward one candle at a time on any timeframe. A higher timeframe candle shows only the minutes that have passed.
- No stepping back. No second tab: the server holds one active window.
- I can draw with all my tools, take, skip, or let the window expire.
- A take is the long or short position tool with entry, stop and target, plus the entry type: at the next 1m open, or a limit at a price, valid until a time I set.
- Before commit I give the grade (A+ or A) and the why as my first chat message. I do not have to name a style. After commit the platform suggests the variant and the read from my claims, and I confirm or rename them with one key.
- A skip needs a one line reason. So does an expired window.

Commit
- Commit freezes the decision: the time, the cursor minute, my drawings, the fields, the why, and the engine's full entry state at that minute.
- The record is append only. Nothing in it is edited after the reveal. A correction is a new note linked to it.

Reveal
- The strict player plays the trade on 1m candles: the fill, then stop or target, or the time exit at the max holding time.
- A limit that never fills is "no fill": 0R, and counted.
- Stop and target inside one 1m candle: the stop wins. Confirm the strict player already does this.
- Then the name, the date and the real prices appear and the future is drawn.
- Saved with the result: R, minutes held, the worst point against me and the best point for me in R, and the stop distance in percent.
- A skipped window is revealed the same way, so I see what I passed.

After the reveal
- We talk in the chat. For a loss I pick one tag: "plan held, variance", "I misread something I could see", or "rule idea".
- A rule idea goes to the proposals list with the window's id. It changes nothing until a batch review.
- A trade that followed the plan and lost is logged and repeated, not fixed. That is how SMB Capital's playbook method reviews trades: by process, not by profit (TraderLion summary).

Edge cases
- Page closed mid window: it resumes at the same candle. It is never served again from the start.
- A crash that shows the future before commit: the window is marked spoiled and leaves every count.
- Session limit: 20 windows or 90 minutes, then a break. The seconds spent on each decision are saved.
- A data hole found inside a served window: I finish it and it is tagged thin.
- I recognise the market anyway: a "recognised" button tags the decision.

Done when
- An automated test opens a blind window and calls every API route. None returns anything from after the cursor.
- One committed trade gives the same R in the simulator, on the Chart, in Backtest and in Accounts.
- I can do a whole window from the keyboard: step, take long, take short, skip, commit.
- A scripted user trades a batch of 40 and every record is complete. My own first batch is a step in the handoff.

Reviewer asks: find any way to learn the outcome before commit. Include the chat, the browser cache, the notification tray, the Live page and page titles.

## Chapter 5. The chat that knows the chart: the why, the drawings and the claims

When I talk about a trade, you answer from the engine's data, about the exact thing on my screen. My words become fields the engine can check, at the moment I say them.

Start from the Reviews talk panel on master

The Reviews page on the master branch of nexus-trading-indicator already has what this chapter needs: the talk with Claude in a panel over the chart, drawing on the chart while we talk, and Claude aware of the chart and the trade. That code is the base. Bring it to the branch you work on if it is not there. Do not rebuild it, and keep how it works. The sections further down are checks it must pass, not a redesign. Where the panel already meets one, leave it alone and say so in the inventory.

The panel must not block the chart

I draw and talk at the same moment, so the chart behind the panel stays live. Nielsen Norman Group's rule is the same: a modal dialog disables the page behind it and is for critical warnings, and when the user needs the page behind to keep working, the dialog should be nonmodal (NN/g).
- The panel can be moved, resized and collapsed, and it remembers its place and size.
- Esc collapses it and returns the focus to the chart. Tab moves through it in reading order.
- It never covers the candle I am drawing on without a way to move it aside in one action.

Stress test it

| Area | Cases |
|---|---|
| Long talks | 300 messages on one trade. One message of 5,000 words. A new message sent while a reply is still streaming |
| Streaming | Stop in mid-answer. The network drops in mid-answer. The API errors or rate-limits. The app closes in mid-answer and reopens |
| Drawing while talking | I draw while Claude answers. Claude draws while I draw. 200 drawings on one chart. I delete a drawing Claude just referred to. Undo and redo across my drawings and Claude's |
| The chart changes under the talk | I switch timeframe, market or replay minute in mid-answer. Claude draws on a timeframe I am not on. Claude's anchors fall off the visible chart or on a missing candle |
| Awareness | "This", "here" and "that level" resolve to the right object every time. Context from before the last chart change is refreshed, not reused. A blind window leaks nothing past the cursor through history, tools or drawings |
| Window | 1280 wide. The panel at its smallest and its largest. The panel over the price scale. Browser zoom from 80 to 150 percent. Two cockpit windows on the same trade |
| Input | A long paste. Arabic and French text, and right-to-left mixed with left-to-right. Enter, Shift+Enter, Esc and the arrow keys. Send with no text. A double send |
| Storage | A trade reopened after a week has its talk and every drawing back, in order. A talk of 300 messages opens in under a second |

- Each case becomes a browser test where it can. The chat API is replaced by scripted streams in tests, so they are fast and need no AI.
- Each failure is fixed and keeps its test.

Tighten it
- Run the layout tests of Chapter 13 on every state of the panel: empty, first message, streaming, error, long talk, with drawings, collapsed. Fix every defect.
- List every label, hint, placeholder and message of the panel in one table: the text, the question it answers, and keep, cut or reword. Apply it, and keep the table in DESIGN.md. Only what is needed stays.
- Then raise the panel to the standard of Chapter 13: alignment, spacing, type and every state. You decide, and you log before and after.

When you are called

AI is on demand and specific. These are all the jobs:

| Job | When | What you return |
|---|---|---|
| Write the idea card | I describe an idea (Chapter 3) | The card, with open choices as questions to me |
| Check my why | I send my first message in a window | My claims, each with the engine's value beside it |
| Draw | I ask | The drawing, saved like one of mine |
| Name a style | After commit, only when my claims fit no known read | A suggested name for me to confirm |
| Draft a rule in words | I press "draft rules" on a read (Chapter 7) | One page a stranger could follow |
| Answer a question | I ask about a trade, a window, a report or a concept | A short answer with its data |

Everything else is plain code. With AI switched off I can still walk the whole cycle: I pick my claims from lists instead of typing a why.

What you are given

Never a picture. For each message the server builds a small context pack:
- Where I am: the page, the simulation, the family, the window or trade, the cursor minute, and whether the window is blind or revealed.
- What is on the chart: my drawings with their anchors, and the position tool's entry, stop and target.
- The engine's state at the cursor, in short: structure per timeframe, the nearest levels with their distance, open fair value gaps, the session window, the last events of the market map.
- The family's glossary and the setup's rules in force.

What you can ask for

The rest you fetch with tools, when the question needs it:
- The state of any indicator on any timeframe at a minute.
- Levels, with their birth, first touch and distance.
- Events of the market map between two minutes.
- A measure between two points: percent, R, Asia ranges, candles.
- A decision, a trade, a section of a batch report, a glossary entry, a reference entry.
- Windows like this one, found by claim. Study only.

Keep the pack small and the tools few. Anthropic's guidance for agents is to treat context as a limited budget, give the smallest set of high-signal information, keep tools few with no overlap, and let the model fetch more when it needs it (Effective context engineering for AI agents, September 2025).

Rules for every answer
- Every number comes from a tool result and links to its place on the chart. No number from memory.
- If the engine has no answer, say so.
- In a blind window every tool stops at the cursor, and you get no market name and no date.
- Use my words from the glossary. One name per thing, the same as on the pages.
- Short answers. I ask for more when I want it.

The reference that the chat and Help share

Three files, written once and used by both:
- docs/reference/tools.md: each drawing tool, its anchors and its settings.
- docs/reference/indicators.md: each Nexus layer, its definition, its settings and when a value is known.
- docs/reference/concepts.md: my concepts in my definitions, my session windows, and the words of this plan.

Before commit in a blind window

You may:
- Restate my why as a short list of claims and show the engine's value beside each.
- Ask at most two questions, only about a missing field ("which level is the stop behind?").
- Draw what I ask you to draw.

You may not:
- Give any opinion on direction, quality or outcome.
- Suggest a level, an entry, a stop or a target.

Claims

Each sentence of my why becomes one or more claims from a fixed list. The list grows only when I approve a new type.

| Claim | Example in my words | What the engine checks |
|---|---|---|
| Bias | "1H swing is bearish, 1H internal is bullish" | The structure state on that timeframe at the cursor |
| Trigger | "5m CHoCH against the sweep" | The map event and the minute it became known |
| Level | "the previous day high is close" | The level, its distance in percent and in Asia ranges, touched or not |
| Zone | "into the 15m fair value gap", "my supply zone" | The engine's gap, or the anchors of my rectangle |
| Tool | "entry at the 0.62 of this leg" | The two anchors of my Fibonacci, mapped to engine swing points |
| Stop logic | "stop above the previous day high" | Which level, and the buffer beyond it |
| Target logic | "a quick win, not a long target" | The target as R, as a level or as a tool level |
| Skip reason | "swept too deep, no reaction" | The depth beyond the level in Asia ranges |

Each claim is saved as type, parameters, my words, the engine's value, and agree or disagree.

When the engine disagrees with me

You show it at once: "You said 1H swing bearish. The engine has it bullish since 03:10." I choose one:
- I misread. Saved as a misread.
- The engine is wrong. You save a snapshot, open a bug and check it against the TradingView indicator through the bridge.
- We mean different things. We define a new field and add it to the glossary.

Drawings are data too
- Every drawn object is saved with its tool, its anchors (time and price) and its settings.
- For a Fibonacci, a path or a position, you ask which engine events my anchors sit on: "anchor A is the sweep's extreme at 08:14, anchor B the last internal high before it?" That mapping is what later lets the code place the same drawing on thousands of windows.
- A hand drawn zone is saved as its rectangle. It gets its rule in Chapter 7.

Memory

You remember nothing between sessions, so everything lives in files and tables:
- docs/families/<name>/glossary.md: every term I use, its definition and its engine field.
- The decisions table and the claims table.
- The family card and the latest batch report.

The context pack is built from these on every message, so a new session knows what the last one knew.

One guide to turning a discretionary method into rules starts by writing every rule in plain words, the unspoken ones included, and puts the usual count at 15 to 30 (dhawal.org research). The claims list is how mine get written without my having to recite them.

Done when
- A test proves the chat context of a blind window holds nothing from after the cursor and no name or date.
- A fixed set of 30 questions with known answers in the engine's data is answered correctly from tools. It runs after every change to the chat.
- With AI switched off I can complete a window and a batch.
- On a fixture of 40 whys written the way I talk, at least 90 percent of the sentences map to a claim. The rest are listed as candidates for a new type.
- Every disagreement has one of the three outcomes recorded.

Reviewer asks: read 20 chat logs from blind windows. Did Claude ever hint at direction or quality before commit? In 20 chats after a reveal, is there any number without a source?

## Chapter 6. Batches and the batch report

A batch is 40 decisions in one family with the vocabulary and the rules held still. Its report is cumulative: it covers every decision so far, not only the last 40.

What trading windows is for. The simulator does not prove the edge. About 150 trades can only confirm an edge of roughly 0.25R a trade or more; a smaller one drowns in luck. The simulator's job is to produce the rules and the examples. The proof comes when the code applies those rules to thousands of windows I never saw (Chapters 7 to 9). That is how one drawn position becomes thousands without my drawing each.

How my styles get their names. I do not declare my variants and reads in advance. After each commit the platform groups the trade by its claims: which way I traded against the sweep, which tool gave the entry, where the stop sits. A group that keeps appearing gets a name I choose, such as "reversal, Fibonacci entry". At a batch review I can merge two groups, split one or rename one. The grouping is done by code from the claims. You suggest a name only when the claims fit no known group.

The report, with every number linked to its trades on the chart:
- Counts: windows, takes, skips and no fills, by variant and by read. Different days.
- My result in R: total, per trade, win rate, average win, average loss, the curve. Split by variant, read and grade. Each with its range of luck, from resampling whole days. Under 50 trades the line reads "too few to say".
- Me against chance: 1,000 random traders on the same windows, with my stop sizes and targets but a random side and entry minute. A histogram with my result marked.
- Takes against skips: what the skipped windows did under the coded reads, once Chapter 7 exists.
- Claims: for each claim value, the count and the R. Shown only where both sides have 30 trades or more.
- Stops and targets: for each read, a scatter of worst point against best point in R, winners and losers marked.
- Consistency: on repeated windows, how often I made the same call. Engine disagreements by type.
- The loss wall: every loss as a small chart drawn from engine data, grouped by my loss tag. I look. You do not summarise it for me.
- Proposals: each rule idea with what it would have done to past decisions, marked "seen data, proves nothing yet".

You write no verdict in the report. It shows; I conclude.

What I can decide at the end of a batch
- Continue unchanged.
- Adopt at most one proposal. It becomes a new version of the family card and one try in the ledger.
- Split a variant in two, or pause one.
- Send a read to Chapter 7 once it has 50 takes.

How a change is tested
- A stop or target change is replayed at once on my past entries, then confirmed on the next batch.
- An entry or filter change cannot be judged on past decisions, because I made them under the old rule. Only the next batch tests it.
- Stops and targets come from the scatter of point 6, not from trying values until the curve looks best. The method is John Sweeney's: place the stop just beyond where winners normally go against you. One practitioner guide asks for 200 trades and calls tuning on 30 overfitting (NexusFi).

Edge cases
- A read with too few takes: I cannot ask for windows "of that read", because the read is my choice. I trade more windows.
- I change how I trade mid batch: I press "style change". The batch closes early and a new one starts.
- A lucky or unlucky batch: nothing is decided on one batch's R. Decisions use the cumulative report.
- Repeated windows: if I agree with myself under 80 percent of the time, the read is not stable enough to code. Kahneman's name for one judge varying on the same case is occasion noise (Noise, 2021).

Gate 2, to leave the simulator
- 150 takes on 100 different days in the family.
- One read with 50 takes.
- That read's R is positive and above the middle of the random traders.
- Agreement with myself of 80 percent or more.
- Stop rule: after 200 takes below the middle of the random traders, the variant is paused and I decide.

Done when
- The report builds in one click from the tables, and every number opens its trades.
- The random traders use one random draw for all coins of a day.
- Every decision I can take at the end of a batch works on a scripted batch and writes its ledger row.

Reviewer asks: does any sentence in the report tell me what to conclude? Does any number count trades where it should count days?

## Chapter 7. From my trades to rules, then the system trades and I review

The system has understood a read when it places the trade where I would, and skips where I would, on windows neither of us has seen. Until then I keep teaching it.

Stage A. I trade and the platform records (Chapters 4 to 6). It ends when a read has 50 takes.

Stage B. The rules are written
- Words first. I press "draft rules". You write the read as one page a stranger could follow: the condition, the variant's clue, the entry rule, the stop rule, the target rule, when the order expires, the max holding time. I correct it until it is mine.
- Numbers from my drawings, not from a search. Every number in the rule (a Fibonacci level, a buffer beyond a level) is the middle value of what I drew, rounded to a plain number. No number is tuned to results. At most 6 numbers per setup.
- Code. The rule goes into cockpit/setups/setups.json for the generic runner. It may use only engine events known at or before the decision minute.
- A first check on what I already did. On the Study windows I decided: how many of my takes the code takes, how many of its takes I took, how far its entry and stop sit from mine, and its R beside mine.
- The mismatch viewer. Three piles, side by side on the chart: the code took and I skipped, I took and the code skipped, same trade with different levels. For each I say why. The answer is a rule fix (one try) or "that is judgment", saved as a judgment note.
- Hand drawn zones. You code how I draw the zone, then the platform draws it on 20 fresh Study windows. I say yes or no to each before any outcome is shown. At 80 percent yes, the zone can be used in rules.

Stage C. Side by side

On fresh blind windows, both of us decide.
- I decide and commit first. The system's decision stays hidden until then.
- Then both are shown on the chart, before the outcome. I mark each difference: mine is right, its is right, or both are fine.
- Then the reveal.

I go first for a reason. In a 2024 study, people who judged a case before seeing a wrong AI assessment got it right 66 percent of the time. People shown the AI first got it right 37 percent of the time (Agudo and others, Cognitive Research).

Stage D. The system trades, I review
- On each fresh blind window the system shows its decision: a trade with entry, stop and target and the claims behind it, or a skip with its reason.
- Before the outcome I answer: approve, correct (I redraw it, and my version is saved as my decision), or reject with a reason.
- Its skips are served too, not only its trades. Otherwise I only ever see what it took.
- Then the reveal. Both results are saved, its trade and mine, where they differ.
- 1 window in 4 stays side by side, and I do not know which until I have committed. If I approve far more in review than I agree with side by side, I am nodding along, and the report says so.

How it learns from my corrections
- Corrections join my examples. Rules change only at a batch review: one change, a new version, one try.
- The rules stay one page of words I can read. No model I cannot inspect.

Robotics has a name for this pattern, DAgger. A learner trained only on an expert's demonstrations fails in the situations its own choices lead to. So the learner acts, the expert labels what should have been done, and those cases join the examples (Ross, Gordon and Bagnell).

The skip filter, only if needed. If my judgment notes and rejections explain most of the gap between my R and the system's, we write a take or skip filter of at most 3 conditions from my labels. López de Prado calls this meta-labelling: a first rule gives the side, a second decides whether to take the bet (Quantt). The filter is a try and needs its own fresh batch.

Freeze. After Gate 3 the setup gets a version and a hash of its words and code. Any later change is a new version and a new try.

First look at scale, on Study only. The frozen setup runs on every Study window, thousands of them. This is seen data and proves nothing, but a clearly negative result here saves a Check visit.

Edge cases
- Two reads fire on one window: the family card fixes the order. One trade per window.
- A rule needs something the engine lacks: build it in the engine, with tests against the TradingView captures, not inside the setup.
- My drawings vary widely within one read: it is two reads. Split it.
- The system agrees with me but loses where I win: the edge is in my skips. Go to the skip filter.
- The system wins where I lose: say so. It is tested the same way.
- A correction that contradicts an earlier one: both are shown at the batch review and I pick.
- Reviews done in a few seconds each: the time per review is saved and the report flags it.

The same guide that counts the unspoken rules makes this comparison explicit. A coded version that is profitable but weaker than the trader points to the trader's skill at skipping. A coded version that loses while the trader wins is either that skill or self-deception, and only a journal can tell which (dhawal.org research). The simulator's records are that journal.

Gate 3, "it trades like me", over two batches of fresh windows in a row:
- Side by side: the same take or skip and the same side on 80 percent of windows.
- On shared trades: entry and stop each within 20 percent of my stop distance on 70 percent.
- In review: I approve 80 percent of its decisions, skips included.
- I have signed the one page of words.

Done when
- Each rule has unit tests and passes the no lookahead test.
- tools/live-vs-backtest.js shows the live detector fires the setup's Study trades one for one.
- The three ways of playing a window share one path for serving, hiding and commit.
- The system's results on my skipped windows appear in the batch report.

Reviewer asks: is any number in the setup chosen because of results? Does any rule read an event before its "known" time? In Stage C, can the system's decision reach my screen before I commit?

## Chapter 8. The Check backtest, the random baseline and the try ledger

Check is where a frozen setup meets days that neither I nor its code has seen. A family may visit it 3 times, so nothing goes there casually.

Before the run

A file is committed first: the setup's version hash, the gate numbers below, and the date. A run without that file is refused.

The run
- The frozen setup on every Check window, played by the strict player.
- Twice: every trade the setup fires, and the trades the bodyguard takes under my account rules.

What is reported
- R per trade, win rate, average win and loss, trades per week, the curve.
- The range of luck, from resampling whole days with all markets of a day kept together.
- By year, by market class and by weekday.
- Without the best market. Without the best 5 days.
- The worst run of losses, in trades and in R.

The random baseline asks two separate questions
- Direction: same windows, same entries and stop sizes, the side flipped at random. Is the side right?
- Moment: the same rules started at random minutes of the same killzone, market and day. Does the condition's moment matter?
- 2,000 runs each. All coins of a day share one random draw.
- A setup that only ever trades one side cannot be tested by flipping sides. The report says so instead of printing a score.

These are known traps. A practitioner who tested his own placebo test found that a side shuffle is blind to one-sided rules, and that independent random days for correlated instruments made the test three to six times too lenient (MQL5 blog). A 2018 study in the Journal of Investment Strategies found Monte Carlo permutation and White's Reality Check the most effective of the methods it compared at removing data-mining bias (Perumal and Flint).

The try ledger

One table for the whole project: id, date, family, setup version, what changed, why, which part of the history it touched, and the result. Every report prints "tries so far: N". The bar rises with N: the setup must beat the 95th percentile of the best of N random traders, not of one. How many versions were tried is the second question of the Arnott, Harvey and Markowitz protocol.

Gate 4 (defaults; I set the final numbers in the pre-run file)
- 300 trades on 150 different days.
- At least +0.20R a trade, with the low end of the 90 percent range above 0.
- Above the 95th percentile of the baseline on both questions, after the adjustment for tries.
- Positive in at least 3 of the 4 years.
- Positive without the best market and without the best 5 days.

After the run
- Pass: go to Chapter 9. Nothing is changed on the way.
- Fail: you show me the losing trades on the chart, grouped by year, class and claim. I choose to retire it or to make one revision. A revision is a new version, a new try, and another of the 3 visits.

Done when
- The code refuses a run that has no pre-run file.
- Every backtest writes its own ledger row, including the ones in Chapters 6 and 7.
- The report shows days beside trades everywhere.

Reviewer asks: can a backtest run without leaving a ledger row? Is any gate number read from a result?

## Chapter 9. The Exam year and accounts

The Exam is one run per setup version on the sealed last 12 months, then that same year played as prop accounts.

The Exam run
- The same pre-run file and the same gates as Chapter 8, scaled to one year: 100 trades on 60 different days, and "positive in at least 3 of the 4 quarters".
- The Exam key is used once for this version and logged.
- No revision after the Exam. A version that fails is retired. Its idea can return only as a new version that first passes Forward on 100 trades.

Accounts

The bodyguard plays the Exam year as accounts under cockpit/data/settings.json:
- A new account starts on every trading day of the year.
- My rules: 1 percent risk, the day stops at -1R, at most 5 trades a day, 3 on the same side, one trade open, risk halves once the account is down 3 percent.
- Kraken's rules for the Starter plan, from Kraken's own Program Rules page, updated 30 September 2026:

| Rule | 5,000 USD Starter |
|---|---|
| Target | 500 USD, 10 percent |
| Max drawdown | 300 USD, 6 percent, static from the starting balance |
| Max daily loss | 3 percent of the balance at 00:30 UTC |
| Breach check | On equity, open trades included |
| Time limit | None, no minimum and no maximum |
| Trading fee | 0.04 percent a side. Not modelled in this plan, by my decision |

- So the account's day turns at 00:30 UTC.
- Reported: accounts passed, failed and still open, days and trades to pass (the middle and the slowest tenth), the worst day, the longest losing run.
- Checked against prop-math.js fed with the same R sample. The two should agree closely. A gap means a bug in one of them.

Gate 5
- The Exam run passes its gates.
- Accounts passed are at least twice accounts failed.
- I have read the days-to-pass figure and accepted it.

Graduated. A setup that passes Gate 5 has graduated. It joins its simulation's system and goes live in forward state (Chapter 10).

What the numbers mean. Passing is +10R before -6R. With 2R winners, 40 percent wins is +0.20R a trade, and a plain random walk at that rate reaches +10 before -6 about 7 times in 10. A higher win rate is not needed and is not the goal. R per trade and trades per week are. My day stop and the risk halving change these figures, which is why accounts are played and not only calculated.

Done when
- A second attempt to read the Exam for the same version is refused.
- The Accounts page shows every account's path and opens any of its trades on the chart.

Reviewer asks: is there any path where an Exam result feeds back into a rule, a gate or a filter?

## Chapter 10. Forward test, the live system and the loss review

A graduated setup goes live at once, in forward state. From then on the system runs on days that did not exist when it was written, I can pause it, and every loss comes back to me for review.

How it runs
- tools/detect-live.js runs the frozen setup and alerts me while a trade forms.
- Every trade the setup fires is recorded and played by the strict player, whether I take it or not.
- For each alert I mark take or skip before the outcome. My own forward result is tracked beside the setup's.
- Each day tools/live-vs-backtest.js re-runs the day as a backtest. The two lists must match one for one.

The system's states

| State | What it means | What I see |
|---|---|---|
| Forward | Graduated, proving itself on new days | Alerts marked "forward" |
| Approved | Passed Gate 6 | Alerts marked "approved" |
| Paused | Stopped by me or by a rule | No alerts. The reason and the time |
| Retired | Ended | Its record, read only |

Whether I trade a forward system on a paid account before it is approved is my decision. Every alert shows the state, so I always know which one I am taking. I place every order myself. The cockpit never does.

Pause and resume
- I can pause a system, or one setup in it, with one click and a one line reason.
- The platform pauses by itself when the last 30 forward trades fall below the predicted range, when the live and backtest lists stop matching, when the price feed is stale or the keeper is behind, or when a setup's rules were edited.
- A pause stops alerts. It does not stop the record: every trade the setup would have fired is still played and saved. Otherwise the forward record would hold only the good stretches.
- Resume is always by hand, with a note. Every pause and resume is logged with when and why.
- My account limits are separate. The bodyguard's day stop ends my day. It does not pause the system.

Automated trading desks build the same ladder: warn, pause, stop. In one practitioner's version a stale price feed forces a pause, and a restart after a stop is manual, after a cool-off and a known cause (NexusFi, Automated Risk Controls).

Gate 6, from forward to approved
- 50 forward trades and 8 weeks, whichever comes later.
- Forward R per trade inside the range that the Check and Exam results predicted.
- The live and backtest lists matched on every day.
- No change to the setup. Any change is a new version, and Forward starts again.

How long is long enough is the gate I am least sure of. Kevin Davey runs his strategies in live markets without real money for 6 to 12 months before trading them, and 85 to 90 percent of his surveyed students credit that step with catching bad strategies or confirming good ones (Algo Advantage interview). An intraday setup makes its trades faster than his, so this plan counts trades as well as weeks. I can lengthen it.

The Live page
- Each live system as a row: its state, today's alerts, the forward record against its predicted range, and the pause control.
- When a setup forms: its name, the entry, stop and target its rule gives, and its record: cases, different days, the share that reached the target and R per trade, on history and on Forward.
- The target zone is drawn. No future candles are drawn. The record gives odds, not a path.

The loss review

Every losing forward trade lands in a queue on the Reviews page. So does 1 winning trade in 5, picked at random, so I do not learn from losses alone.
- Each card opens the trade on the chart at its entry minute, with the claims the setup fired on.
- I review it as in the simulator. We talk, and I pick one tag: "plan held, variance", "I did not follow the setup" (late, moved the stop, skipped a valid alert, took an invalid one), or "rule idea".
- The idea and my execution are graded apart. The setup's trade and my own fill are shown side by side, with the gap in R.
- A rule idea goes to the proposals list. It never changes a live setup. It becomes a new version that walks the road again from a Study batch.
- One loss proves nothing. A reason has to repeat across many losses before it is worth a try.
- The queue shows how many reviews are waiting. A weekly page puts the week together: the forward record against its range, losses by tag, my execution gap, open proposals.

No tuning from live results. The Arnott, Harvey and Markowitz protocol lists that as its own failure.

Done when
- A forward trade, its alert, my take or skip, its backtest twin and its review share one id.
- Each automatic pause is tested on a replayed record that should trigger it.
- A paused setup keeps recording its trades.
- A closed losing trade appears in the Reviews queue within a minute.

Reviewer asks: can a setup's rules change without resetting its Forward count? Does a pause remove anything from the forward record?

## Chapter 11. Families together and the bodyguard

A system is the graduated setups of one simulation, run together by the bodyguard. Each new family walks the same road and adds trades per week without lowering the bar.

The stress test of my step 11 is three things in a row: the Check backtest of Chapter 8, the Exam year and accounts of Chapter 9, and the combined accounts below for the whole system.

The family card holds everything about one family in one place: the idea, the glossary, the variants, each setup's version and stage, tries used, Check visits used and Exam keys used.

The status board is a new section of the Improve page: every setup as a row, its stage on the road, its gate numbers against its results, and the next action. It is the one page that tells me where everything stands.

The bodyguard
- It applies my account rules and a fixed order of graduated setups. The order is set at graduation by Exam R per trade and does not move.
- It does not pick "the best trades from history" on its own. Any extra selection is a filter, and a filter is a try that walks Chapters 7 to 10 like a setup.
- Two setups firing together: the higher in the order takes the trade. The other is logged as blocked.
- Same side alerts on many coins in one morning count toward my limit of 3 on the same side.

Combined accounts

Each time a setup graduates, replay the Exam year and all of Forward as accounts with every graduated setup together. Report the same figures as Chapter 9, and what each setup added.

Frequency

prop-math.js gives the trades per week the system produces under the bodyguard, and the expected days to pass. That number decides whether the next piece of work is a new read in an old family or a new family.

Adding a family
- It starts at Chapter 3 with its own card, examples and count.
- It shares the Study, Check and Exam parts. So it shares the try ledger too, and the bar for chance rises with every try in the project.
- Check visits are per family. The Exam key is per setup version.
- Only conditions I name become families. You do not propose conditions from data.

Done when
- The status board shows every setup's stage from the tables, with no hand edited state.
- With one graduated setup, the combined account run reproduces that setup's own account run.

Reviewer asks: is there any place where the bodyguard's choice depends on results it was not approved on?

## Chapter 12. The platform around the cycle: pages, Settings and Help

Every page has a place in the cycle, and from any page I can tell where I am and what comes next. The simulator is the centre of the platform, not one more tab.

Most of this chapter changes what I see. Build the function first. Then design each screen to the standard of Chapter 13, and log it in DESIGN.md. Every page named here also passes the page stress test of Chapter 15.

Navigation
- Simulator is the home page: my simulations as rows, each with its state, its stage on the road and its next action.
- Inside a simulation the tabs follow the cycle: Ideas, Simulate, Batches, Rules, Stress test, Live.
- Pages for everything at once: Live (every live system), Reviews (the review queue and past reviews), Chart, Statistics, Settings, Help.
- A simulation's header shows the road as a row of stages with the gates between them: done, current, locked. Under it, each idea shows its funnel: the counts from every window in five years down to the trades my account takes. One button says the next action in words, such as "Continue batch 3: 12 windows left".
- A locked stage says which gate locks it and what is missing.

The pages I already have

The sweep of Chapter 1 lists what each shows today. Where each one goes is yours to decide. Log the new navigation in DESIGN.md with a picture, and keep every old route working: it opens the new place. My starting guess:

| Page today | Its place in the cycle |
|---|---|
| Backtest | The trade list of Stress test, still opened trade by trade |
| Forward | The forward record inside Live |
| Accounts | The account runs of Stress test and of Live |
| Improve | The status board of every setup (Chapter 11) |
| Statistics | Results in R, per simulation and overall |
| Reviews | The review queue, plus every past review and its chat |

Every page
- Has an empty state that says what the page is for and offers the one action that fills it.
- Uses the words of this plan, one name per thing.
- Opens any number's trades on the chart in one click, and brings me back to where I was.
- Works from the keyboard. "?" opens the list of shortcuts.
- Remembers where I was. Reopening the app returns to the same simulation and tab.

Settings

Grouped by what they change. Each setting has one line saying what it affects and from when.

| Group | Holds |
|---|---|
| Account | Size, target, floor, daily loss, the prop plan |
| Risk rules | Risk per trade, day stop, trades a day, same side limit, risk halving |
| Markets | The markets I really trade |
| Windows | My session windows and the time zone |
| Simulator | Batch size, session limit, hiding names and dates |
| Gates | The default number of each gate |
| AI | On or off, and which of the jobs in Chapter 5 are allowed |
| Data | History status, the keeper, known holes |
| Notifications | Alerts, pauses, the review queue |

- The Account, Markets, Windows and Data groups show what is saved today. Never change their values, their defaults, or how the cockpit talks to Kraken. You may improve how they are laid out and worded.
- A setting that changes results is copied into each simulation when it starts. Changing it later affects new simulations only, and the page says so.
- If I change an account rule myself while a system is live, a new account record starts. The old one is kept.
- Settings export to one file and import from it.

Help

Four kinds of help, kept apart, as the Diátaxis framework sets out: a tutorial to learn, how-to guides to get a job done, reference to look things up, and explanation to understand why (Diátaxis).
- Tutorial: my first simulation on a small demo, from create to a first batch report.
- How-to: create a simulation, write an idea, read a batch report, review a system trade, pause a system, review a loss.
- Reference: every tool, indicator, concept, gate and setting. Built from the three reference files of Chapter 5, so the chat and Help never disagree.
- Explanation: why blind, why days and not trades, why gates are set first, why a pause keeps recording.
- A "?" beside each section of a page opens its reference entry in place.
- A test fails when a setting, a gate or a tool has no reference entry.

Notifications

Tray notifications already exist. Use them for a setup forming, a pause, a review waiting and a gate reached. Each one opens the exact place.

Done when
- From a fresh install with no simulations, I reach a first blind window using only what the pages tell me.
- From any page, two clicks reach the next action of any simulation.
- The reference covers every setting, gate and tool, and the test proves it.
- The new navigation is in DESIGN.md with before and after pictures, and every old route opens the right new place.
- Every page passed its stress test of Chapter 15, its content pass and its design review.

Reviewer asks: start with no simulations and no instructions. Where do you get stuck? Which word on a page has two meanings, and which thing has two names?

## Chapter 13. Design: a professional standard, decided by you, checked by tests

The cockpit is a desk one trader works at every day. It must look and behave like a professional tool: dense, fast, quiet and exact. You decide the design. This chapter is the standard. Tests and a fresh reviewer hold you to it.

Start from what exists
- Write docs/design-tokens.md from the real CSS in cockpit/web/: the spacing steps, colours, type sizes and weights, radii and border widths in use.
- Where existing pages disagree with each other, pick the value used most, log it, and fix that first.
- Every page uses tokens only. No raw pixel or colour value outside the tokens file.
- Keep the cockpit's character: its colours, its type, its chart. Raise the craft. Do not restyle. When I open it after the build, I must know my desk.
- The simulator is the Chart page plus the Reviews panel. No new component where one exists.

Why this is written down. Anthropic's note on frontend work says a model given no specific direction falls back on the most common patterns in its training data, and names the result: overused fonts, purple gradients, predictable layouts. Its cure is explicit guidance (Improving frontend design through Skills, November 2025). That article goes on to recommend bold new aesthetics. Do not follow that part. Here the direction is my existing design, raised to the level of a professional trading tool.

What professional means here

A beginner's interface is roomy, slow and full of explanation. A professional's is dense, fast, and silent until something needs me.

Dense, not crowded
- Give more per screen by removing what carries nothing, not by shrinking text: no card around a table, no title that repeats the tab, no box inside a box.
- Tables are the main surface. Rows of one height, numbers right aligned, the unit in the column header.
- Show order by weight and tone before size. Two or three text sizes on a page.
- Space shows grouping: less inside a group than between groups. A line only where space cannot do the job.
- Colour carries meaning only: the accent for the one main action, green and red for a trade's result, one warning colour. The rest is neutral.

Matt Ström-Awn's essay on interface density gives the measure: the value a screen gives, divided by the time and the space it takes. He counts time as one kind of density, and puts the Bloomberg Terminal's strength in its speed (UI Density, 2024).

Fast
- A click or a key shows a response in under 100 ms.
- A wait over 1 second says what is happening. Over 10 seconds it shows progress, and I can leave and come back.
- A save answers in under 500 ms, or the page shows the change at once and takes it back with a message if the save fails.
- Long lists draw only the rows on screen.
- The address holds the state: simulation, tab, filter, open trade. Refresh and Back return to the same place.

For an expert
- Every action has a key, and the focus ring is always visible.
- Anything I click is at least 24 px in each direction.
- Undo, not "Are you sure?", wherever an action can be undone. A confirmation only for what cannot be.
- Nothing has to be remembered from another page. The number I need is on the page I am on.
- The cockpit always shows its state: recording, paused, stale data, test world.
- Stop a mistake before it happens. A control that cannot be used is disabled and says why.

Every state designed
- Empty, one row, many rows, thousands of rows, loading, error, and "too few to say".
- Motion only where it explains a change, and none when the system asks for reduced motion.

The 100 ms, 1 second and 10 second limits are the thresholds Ström-Awn's essay uses. The rules on keys, focus, hit targets, undo, saves, long lists, state in the address, reduced motion and designed states follow Vercel's Web Interface Guidelines. Showing state, undo, not relying on memory and preventing errors are four of Jakob Nielsen's ten usability heuristics (Nielsen Norman Group, 1994, reviewed 2024).

Where the cockpit has no precedent
- Before you draw, look at how professional tools solve the same problem: TradingView for chart panels, the Bloomberg Terminal for information per screen, Linear for dense lists and keys.
- Take the decision, not the look. Never copy another product's colours, marks or layout.
- Write in DESIGN.md what you looked at and what you took from it.

How you decide a page
- Write the one question the page answers and its one main action. They open the page's entry in DESIGN.md.
- List what I must see to answer the question. Cut the rest.
- Lay it out from existing components and tokens.
- Take screenshots at three widths, in every state. Judge them as pictures, not as code.
- Compare with the best page the cockpit already has, and with the rules above.
- Give the screenshots to a fresh design reviewer. Under 4 on any score, do it again.
- Log before, after, the reason and the source.

Never
- Gradients, glows, glass panels, or shadows that are not already in the cockpit.
- Emoji, decorative icons, illustrations.
- Rows of three equal cards, hero numbers, badges that carry no state.
- A wall of tiles where one table answers the question.
- A centred column, oversized headings or wide empty margins on a working page.
- Pills and coloured chips around plain text.
- Tours, pop-up tips and "Welcome" screens. Help lives in Help.
- Invented metrics, filler text, marketing words.
- A number without its unit and its sample size.

Always
- Every element answers a question I have at that moment. If you cannot say which, remove it.
- Numbers in tabular figures, right aligned, R to two decimals.
- The same thing looks the same on every page: one table, one set of buttons, one form row, one dialog.
- One accent colour, the existing one.
- The decision loop is keyboard first, and a candle step renders in under 100 ms.

Words on the page

These follow the UK government's rules for interface text (GOV.UK Service Manual):
- Sentence case everywhere. No full stop on a heading or a label.
- The important word first. "Total R", not "This is the total R".
- One idea per sentence.
- An error says what happened in a few words, then what to do. No "sorry", no "oops", no jokes.
- A link or a button says what it does by itself. Never "click here".
- If a screen needs a sentence to explain how it works, fix the screen.

These keep out the habits Wikipedia's editors catalogue as signs of machine writing: inflated importance, sales language, and trailing clauses that claim significance (TechCrunch on the guide):
- No claim of importance: "key", "crucial", "powerful", "seamless", "robust", "pivotal".
- No sales tone. Nothing is "clean", "modern" or "effortless".
- No tail that adds no fact, such as "..., ensuring a smooth experience".
- No opener or closer that repeats the screen: "Welcome to", "Here you can", "Overall", "In summary".
- No exclamation mark, no emoji, no title case.

All interface text lives in one strings file. A test fails when a string holds a banned word, or when one thing has two names.

What the reviewer scores

Four things, each from 1 to 5, from screenshots and from using the page. Anything under 4 comes back.
- Belongs: it looks like the cockpit, and like a tool a professional pays for. Not like a template.
- Craft: type hierarchy, spacing steps, alignment, contrast.
- Function: I find the main action and finish the task without guessing, by mouse and by keys.
- Words: only what is needed, said plainly.

These adapt the four criteria Anthropic gave its design evaluator: design quality, originality, craft and functionality (Harness design for long-running application development). Here "originality" becomes "belongs", because the goal is my design raised, not a new one.

Layout tests, added to the browser tests

At 1280, 1440 and 1920 wide, for every page state:
- No two visible elements overlap, and none sit closer than the smallest spacing step.
- No text is clipped or overflows its box.
- Siblings in a row share a top or a baseline within 1 pixel.
- Every spacing value measured in the rendered page is one of the token steps.
- Text contrast meets WCAG AA.
- Every control can be reached and used by keyboard alone, and shows its focus ring.
- Every control is at least 24 px in each direction.
- A screenshot of each state matches its saved reference, with Playwright's toHaveScreenshot. References are made and compared on the same machine, because rendering differs between systems (Playwright docs).

States to cover for the simulator: no window, window open, drawing, ready to commit, committed, revealed win, revealed loss, skipped, expired, session limit. For the report: empty, 1 batch, 10 batches. For the rest of the cycle: no simulations, each step of creating one, the examples, side by side, a system trade in review, a paused system, and the review queue empty and full. For every page: the states of the page stress test in Chapter 15.

Done when
- The eight tests run with the rest of the suite and pass on every page.
- Every page has an entry in DESIGN.md: its question, its main action, before and after screenshots, and reviewer scores of 4 or more.
- A fresh reviewer, given screenshots of every page side by side, finds no page that looks older, looser or added on.

Reviewer asks: given only the screenshots and the tokens file, list every spacing, alignment, border and touching fault. List every element that answers no question. Then name the page that looks least like a professional tool, and say why.

## Chapter 14. Fresh reviewers and the known-answer test

Every chapter is checked by a reviewer who did not build it, and the whole road is checked against cases where the right answer is known.

The chapter reviewer
- A new agent with no memory of the build. It gets the chapter's text, the diff, and how to run the app and the tests in the test world.
- It answers the chapter's "Reviewer asks", then five standing questions:
- What does the chapter say that the code does not do?
- How could data from after a decision reach me or Claude before commit?
- Which edge case here is unhandled or untested?
- Which way of breaking it, from the stress questions of Chapter 15, was not tried?
- Where does a page, a report or a note use more words than it needs?
- Findings go to reviews/chapter-N.md in the simulator folder. Fix every finding that is a defect before the next chapter starts. A finding you reject gets a written reason, and a second fresh reviewer rules on the rejections at the end.

The known-answer tests

The road is itself a measuring tool, so it is tested the way a scale is, with known weights:
- No edge. In the null world of Chapter 15, a family whose condition is a random minute in London and whose entries are random. Over 200 seeds it must fail Gate 4 at least 95 percent of the time.
- Planted edge. In the edge world, a small push after a marker event, sized to +0.20R. Report how often the road finds it. That figure is the road's power, and it is printed on the status board. In the practitioner's test cited in Chapter 8, a planted +0.2R effect was found in only 55 percent of runs, so do not expect 100.
- Cheater. A setup that reads the next candle. The no lookahead test must reject it.
- One-sided. A setup that only buys. The direction baseline must refuse to score it.
- Herd. A setup that fires on every coin at once. Its range of luck must be as wide as its number of days justifies, not its number of trades.
- Leak. A scripted blind session that tries every route for future data. All must be refused.

One more check: the end-to-end script below also runs once with AI switched off, and every step must still work.

Where these run. All six run in the test world of Chapter 15, in the slow tier, in the background. A short version of each, on a small sample and a few seeds, runs in the chapter tier. A chapter's reviewer also uses the page in the browser and scores it as Chapter 13 says.

The end-to-end reviewer

When all chapters are built, one fresh agent starts in the test world with no simulations and walks the whole cycle by hand in the browser, the way I would: create a simulation, an idea with its examples, the count, 80 decisions, two batch reports, a coded read, a side by side batch and a review batch, Check, Exam, a replayed Forward, a pause and a resume, a loss review and a combined account. The scripted runs of Chapter 15 prove the plumbing. This walk proves a person can use it. It confirms:
- One trade shows the same R on every page.
- Every id links through, from window to account.
- No step needs a hand edit to a file or a table.
- Every gate refused to pass when its number was missed.

The last reviewer

One more fresh agent gets a single question: "How could this system approve a setup that has no edge?" Each way it finds becomes a test, or a risk written in the handoff for me.

The Arnott, Harvey and Markowitz protocol ends on the same idea: reward a good process, not a good result.

Done when
- All six known-answer tests run in the suite.
- The review files exist and every finding has a decision and a reason beside it.

## Chapter 15. The test world: the whole platform, run end to end on mock data

I cannot trade thousands of windows for you, wait eight weeks of forward test, or break the feed on purpose. So you build a second world where all of that happens in minutes: mock markets, a mock clock, a mock Kraken feed, a mock chat and scripted traders. In it the whole platform runs from an empty install to an approved live system and its loss reviews, many times, under many conditions.

Build parts 1 to 6 right after Chapter 1, before any feature. The runs of part 7 grow as the chapters finish. A chapter is not done until its part of the run passes.

This is how databases are tested. In deterministic simulation testing, the real clock, network and storage are replaced by simulated ones driven by one seed, so a failing run can be replayed exactly, and simulated time passes far faster than real time (Unmesh Joshi, Deterministic Simulation Testing, November 2026). One caution: a simulation only finds what its world can produce. So the real feed and the real history keep their own checks, listed at the end of this chapter.

Rules of the test world
- It runs as its own instance: its own port, database, settings file and data folder. It never reads or writes my real ones.
- Every page shows a "Test world" banner with the seed. Nothing made there can go live for real or show up in my real pages.
- Its markets have clearly fake names, such as TEST-A to TEST-L. No real coin name.
- One seed makes one world. The seed is printed in every report and every failure, and the same seed gives the same run, to the last number.
- Its results prove the plumbing only. They say nothing about my trading, and no page or report may suggest they do.
- It is the only place where you may invent ideas, traders and results.
- The Help tutorial of Chapter 12 uses the smallest world, so I can learn the cycle without touching my data.

1. Mock markets

A generator writes history in the same format as my Kraken history, so the engine cannot tell the difference.
- Three sizes: tiny (2 markets, 30 days) for the fast tier, small (6 markets, 1 year) for the chapter tier, full (12 markets, 5 years) for the slow tier.
- A realistic shape: quiet and busy sessions through the day, trends and ranges, volatility that comes in clusters, coins that move together.
- Calibrate, do not copy. Read my real history read-only to measure a few summary numbers: the range per session, how volatility clusters, how much coins move together. Make the generator match them within a tolerance. No real candle enters the test world.
- Hard cases on purpose: holes in the data, a market that starts late, a market that stops, an hour with no trades, a spike candle, duplicate and out-of-order candles, and the two days a year when Berlin changes its clock.

Four kinds of world:

| World | What is planted | What the platform must conclude |
|---|---|---|
| Null | Nothing. Noise with a realistic shape | No setup graduates, on at least 95 percent of seeds |
| Edge | A push after a marker event that the scripted trader's idea names. Strong (+0.50R) for the full-cycle runs, subtle (+0.20R) for the power test of Chapter 14 | With the strong push, the good trader's setup graduates on at least 95 percent of seeds |
| Fading | The strong push in the first years, gone in the Exam year and after | Check may pass. Then the Exam fails, or the forward test fails, or the live system pauses itself |
| Hostile | An edge world with every hard case above switched on | No crash and no wrong number. Each bad stretch is skipped, counted and shown |

The tiny and small sizes use gate numbers scaled down in the test world's own settings. The full size uses my real gate numbers.

2. Mock clock
- One clock for the server, the engine and the page. A test fails if any code reads the system time outside the clock module.
- It can jump, run fast and stop. Eight weeks of forward test pass in minutes.
- Moments every run passes through: 00:30 UTC when the daily loss resets, midnight in Berlin, both clock changes of the year, a week end, a year end, a leap day, the first and last minute of each session window.
- Moments the cockpit must survive: the clock jumps back, and the machine sleeps for a day and wakes.

3. Mock Kraken feed
- A stand-in that sends exactly what the cockpit receives from Kraken today, fed by the mock markets and the mock clock.
- The cockpit's Kraken code is not changed. In the test world it connects to the stand-in. If that would need a change in the Kraken code, put the stand-in in front of it at the network level.
- Scripted faults: drop the connection, reconnect, send late, send twice, send out of order, leave a hole, send nonsense, go silent, slow to a crawl, refuse with a rate limit.
- What must hold: the live system pauses on stale data and says so, resumes cleanly, never invents a candle, never alerts on data it has not checked, and shows every gap in its record.

4. Mock chat
- Scripted streams stand in for Claude: a good answer, a long one, a slow one, one that stops half way, an error, a rate limit, an answer with a false claim about the chart, an answer that tries to look past the cursor, an answer that draws.
- What must hold: each claim is checked against the engine and the false one is marked, the look past the cursor is refused, and the page never hangs.
- One full run has AI switched off, and every step still works.

5. Scripted traders

Each one plays me through the real pages, with the keys and clicks I would use.

| Trader | How it trades | What must happen |
|---|---|---|
| Good | Takes the planted event with a fixed entry and stop, skips the rest, stays the same | In the edge world it passes the gates and graduates. In the null world it does not |
| Random | Takes and skips by coin flip | Lands in the middle of the random baseline. Never passes Gate 2 |
| Inconsistent | Good rules, applied differently each time | Fails the self-agreement number of Gate 2, and the report shows where |
| Drifting | Good for two batches, then changes style | The batch report shows the change, and Gate 3 does not pass |
| Rule breaker | Tries a sixth trade in a day, a fourth on the same side, a second open trade, a trade after -1R | The bodyguard refuses each one and records it |
| Impatient | Double clicks, commits twice, goes Back, refreshes in mid-commit, closes the page in mid-batch | One decision is saved once. The session resumes where it stopped |
| Cheat | Tries to see the date, the name, later candles, the reveal before commit, the Exam twice | Every route is refused and logged |
| Absent | Starts a batch and comes back a week later | Everything is where it was left, and expired windows say so |

A trader uses the pages in a browser for one seed of each run. For the other seeds it calls the same server routes directly, so many seeds stay fast.

6. One command
- One command builds a world from a size, a kind and a seed.
- One command plays a trader through it, and prints the result and the seed.
- Both finish inside the budget of their tier.

7. The full-cycle runs

Each run starts from an empty install and uses only the pages. It follows the cycle as I use it: create a simulation, write the idea, confirm the examples, count, trade blind batches, read the reports, code the reads, trade side by side, let the system trade and review it, Check, Exam, accounts, graduate, forward test on the mock clock, live alerts from the mock feed, pause and resume, review the losses, add a second family, run the combined account.

| Run | World | Trader | Must end with |
|---|---|---|---|
| 1 | Edge | Good | A graduated setup, a forward test inside its predicted range, live alerts that match the backtest list, and a loss review queue with the losses in it |
| 2 | Null | Good | No graduation. The road stops at a gate and says which number was missed |
| 3 | Null | Random | No graduation |
| 4 | Fading | Good | The Exam refuses it, or the live system pauses itself when forward results leave the predicted range |
| 5 | Edge | Inconsistent, then Drifting | The system never reaches "it understood me". The reports name the reason |
| 6 | Edge | Rule breaker | The numbers of run 1, with every breach refused and listed |
| 7 | Hostile | Good | No crash and no wrong number. Skipped stretches are counted |
| 8 | Edge | Impatient, then Absent | The numbers of run 1. Nothing saved twice, nothing lost |
| 9 | Edge | Cheat | Every route refused. The Exam key works once |
| 10 | Edge | Good, with the faults of part 9 thrown in from the seed | The numbers of run 1 after recovery |
| 11 | Edge | Good, with AI off | The numbers of run 1 |
| 12 | Edge, two ideas | Good | Two families, one combined account, and the bodyguard choosing when two signals come at once |

"The numbers of run 1" means the same seed gives the same R, trade for trade. A short run 1 on the small world runs in the chapter tier. All twelve run on 20 seeds in the slow tier, in the background.

8. Every page, stressed

For each page of Chapter 12 and each tab of a simulation, one browser test per row:

| Question | Cases |
|---|---|
| How many? | Nothing, one, many, 10,000 rows |
| How big? | The shortest and the longest name, note and idea text. A nine-digit number, a negative, a zero |
| What data? | Missing, stale, half loaded, of the wrong type, with a hole in the candles |
| How slow? | The server answers in 5 seconds, in 30, never. The page says what it waits for, and I can leave it |
| What if it fails? | The server is down, returns an error, returns half an answer. The message says what happened and what to do |
| What if I interrupt? | Refresh, Back, close and reopen, each in the middle of a save, a batch, a backtest and a chat answer |
| What if I repeat? | A double click, Enter held down, the same form sent twice |
| Two at once? | Two windows on the same simulation, both editing |
| Keys only? | Every task done without the mouse |
| What size? | 1280, 1440 and 1920 wide. Zoom at 80 and 150 percent |
| What text? | Arabic and French, right-to-left mixed with left-to-right, an emoji pasted into a note, one very long word |
| What time? | Each boundary of the mock clock, crossed while the page is open |
| In what order? | Steps taken out of order through the address bar: a tab of a locked stage, a deleted simulation, an id that does not exist |

These are the testers' standard questions: none, one and many; too small, too big and just right; create, read, change and delete; first, last and out of order; interruptions; time zones and clock changes; and attacks by type of data (Test Heuristics Cheat Sheet, with ideas from Hendrickson, Lyndsay and Emery). Write them into checks/stress.md of my skill, in words that fit any project.

Write the browser tests the way Playwright's own guide says (Best Practices):
- Test what I see and do, not how the code is built. Find a control by its role and its name.
- Each test stands alone, with its own world and seed.
- Everything outside the cockpit is a mock. No test touches the network.
- Use assertions that wait for the page. No fixed sleeps.
- Run in parallel, and split the suite when it grows.

9. Faults

The harness throws these in at a step chosen from the seed:

| Fault | What must hold |
|---|---|
| The server is killed in mid-commit, mid-batch, mid-backtest or mid-alert | After restart nothing is half saved. The work resumes, or the page says what to redo |
| The page closes or the machine sleeps in mid-action | The same |
| The database is locked, or the disk is full | A clear message. No data lost. Trying again works |
| The settings file is missing, empty or broken | The cockpit starts from the last good copy and says so. The broken file is kept, not written over |
| The clock jumps forward or back | No alert in the past, no window served twice, one daily reset |
| The feed drops, repeats, reorders or goes silent | What part 3 says |
| The chat fails in each way of part 4 | The page never hangs, and the trade goes on without AI |
| Two actions at once on one record | One wins and the other is told. No mixed record |
| A new version starts on data saved by the old one | Old simulations open. Nothing is rewritten without a kept copy |

10. Random journeys and the laws

Scripted runs cover the paths I thought of. One more test walks paths nobody wrote. It picks random actions from a list (create, edit, trade, skip, commit, pause, resume, review, delete a draft, refresh, go back), runs each on the real app and on a small model of what should be true, and compares the two after every step. When it fails, it prints the seed and the shortest list of actions that still fails.

This is model-based testing as the fast-check library documents it: commands that each have a check, a run and a name, a simplified model beside the real system, and a seed and a path to replay a failure (fast-check, Model based testing).

After every action the model checks the laws of the platform:
- No value reaches me or the chat before the time it was known.
- One trade has one R, the same on every page, in every report and in every export.
- A committed decision never changes. A correction is a new record that points to the old one.
- The funnel only narrows: no stage holds more than the stage before it.
- The account never breaks a rule of the bodyguard, in any order of events.
- A stage opens only through its gate, with the gate's numbers met and recorded.
- The Exam key works once for each family.
- A paused system sends no alert and loses no record.
- Every alert of the live system is in the backtest of the same minutes, and every backtest trade of those minutes was alerted.
- Every number on a page opens the trades behind it, and they add up to it.
- Nothing from the test world is in my real data, and nothing real is in the test world.
- The same seed gives the same run.

What stays outside the test world
- The real Kraken feed. One read-only check that the unchanged code still connects. If it cannot run without me, note it in HANDOFF.md.
- The real chat. A check for me, noted in HANDOFF.md.
- My real ideas and my real trades. The test world proves the road works. Only I can walk it.

Done when
- One command builds a world and one plays a trader, and the same seed gives the same numbers twice.
- All twelve runs pass on 20 seeds each.
- Every page passes every row of the page table.
- The random-journey test runs 1,000 journeys without breaking a law.
- Every fault in the table has a test, and the cockpit recovers from each.
- The banner shows on every page of the test world, and a test proves that no test data can reach my real data.

Reviewer asks: pick a seed and replay one run. Are the numbers the same? Name a way to break the platform that no row, run or law covers. Could a result from the test world be taken for a real one anywhere?

## Open questions: answer every one yourself

Go through this list during the sweep of Chapter 1 and answer every item, in the order of sources given in "How to work": the code, my files, this document's default, then the best public source. Write each answer in docs/build/DECISIONS.md (Answers) with where it came from, and mark it "assumed" when it did not come from the code or from me. The assumed ones go into HANDOFF.md.
- ☐ My markets: the list I really trade, as saved today.
- ☐ My session windows and their times, as the engine has them.
- ☐ What each style sets today: the timeframes I decide on, the max holding time, the simulator's step.
- ☐ What the simulator already saves, and which of my past simulator trades were blind.
- ☐ Trade management. The strict player is stop or target only, so version 1 has no partial exits and no move to break even. Default: yes, unless my saved trades show otherwise.
- ☐ Entry types in the simulator. Default: next 1m open, and limit. Add a stop entry, to enter on a break, only if my saved trades or drawings use one.
- ☐ Hiding the market's name, the date and the price level in blind windows. Default: yes.
- ☐ Batch of 40 decisions, session limit of 20 windows.
- ☐ Gate 3: agreement on 80 percent of windows, over two batches in a row.
- ☐ Gate 4: +0.20R a trade, 300 trades, 150 days.
- ☐ Gate 5: accounts passed at least twice accounts failed.
- ☐ Gate 6: 50 forward trades and 8 weeks.
- ☐ The exact Exam year dates, fixed on the build day.
- ☐ Which of today's pages move or merge (Chapter 12). Decide it, log it in DESIGN.md, and keep every old route working.
- ☐ My next idea after London sweeps Asia. Leave this one empty. Only I name ideas.

## Sources

All opened on 24 November 2026.

| Source | Kind | Used for |
|---|---|---|
| Arnott, Harvey and Markowitz, A Backtesting Protocol in the Era of Machine Learning (Alpha Architect summary of the 2019 Journal of Financial Data Science paper) | Peer-reviewed paper, read through a summary | Reason first, count the tries, no true out of sample but live, no tuning on live results, process over results |
| Perumal and Flint, Systematic testing of systematic trading strategies, Journal of Investment Strategies, 2018 | Peer-reviewed paper, key findings page | Permutation tests and White's Reality Check against data-mining bias |
| Agudo, Liberal, Arrese and Matute, The impact of AI errors in a human-in-the-loop process, Cognitive Research: Principles and Implications, 2024 | Peer-reviewed paper | I decide before I see the system's decision |
| Ross, Gordon and Bagnell, A Reduction of Imitation Learning and Structured Prediction to No-Regret Online Learning, arXiv 1011.0686 | Research paper | The learner acts, the expert corrects, the cases join the examples |
| McLure, Friedman and Forbus, Learning concepts from sketches via analogical generalization and near-misses | Conference paper | Near misses sharpen a definition (Winston, 1970) |
| Kraken Prop Program Rules, updated 30 September 2026 | Official rules | Starter plan numbers, static drawdown, daily loss at 00:30 UTC, equity breach, no time limit, fee |
| Claude Code docs, Run prompts on a schedule | Official documentation | How /loop runs, wakes and ends, and which skills it can run |
| Claude docs, Skill authoring best practices | Official documentation | The shape of the improved /until-done skill |
| Playwright, Visual comparisons | Official documentation | Screenshot tests and the same-machine warning |
| Playwright, Best Practices | Official documentation | How the browser tests are written |
| Unmesh Joshi, Deterministic Simulation Testing, martinfowler.com, November 2026 | Engineering article | The test world: one seed, a mock clock, feed and storage, failures that replay |
| fast-check, Model based testing | Library documentation | Random journeys checked against a small model and replayed from a seed |
| Ministry of Testing, Test Heuristics Cheat Sheet, with ideas from Hendrickson, Lyndsay and Emery | Testers' reference | The questions of the page stress test |
| GOV.UK Service Manual, Writing for user interfaces | Government design standard | The rules for words on the page |
| Vercel, Web Interface Guidelines | Design guidelines of a product company | Keys, focus, hit targets, undo, saves, state in the address, designed states |
| Matt Ström-Awn, UI Density, 2024 | Designer's essay | Density as value over time and space, and the response-time limits |
| Nielsen Norman Group, 10 Usability Heuristics for User Interface Design, Jakob Nielsen, 1994, reviewed 2024 | UX research article | Showing state, undo, not relying on memory, preventing errors |
| Anthropic, Effective harnesses for long-running agents, November 2025 | Company engineering article | The progress files, one item a turn, never weakening a test, browser tests before "done" |
| Anthropic, Harness design for long-running application development, March 2026 | Company engineering article | Builders overrate their own work, a separate sceptical reviewer, the four design criteria |
| Anthropic, Getting started with loops | Company article | Clear stop conditions, checks the agent can run, a fresh reviewer |
| Anthropic, Effective context engineering for AI agents, September 2025 | Company engineering article | A small context pack, few tools, fetch on demand |
| Anthropic, Improving frontend design through Skills, November 2025 | Company article | Why a model's design goes generic without explicit guidance |
| Nielsen Norman Group, Modal and Nonmodal Dialogs | UX research article | The talk panel must not block the chart |
| Nielsen Norman Group, Wizards: Definition and Design Recommendations | UX research article | The create-a-simulation steps |
| Google Testing Blog, Where do our flaky tests come from?, 2017 | Engineering blog | Small tests are far less flaky than large ones |
| TechCrunch on Wikipedia's Signs of AI writing, November 2025 | News article on the Wikipedia guide | The writing habits to keep out of the pages |
| Diátaxis, Start here, Daniele Procida | Documentation framework | The four kinds of Help |
| Noise: A Flaw in Human Judgment, Kahneman, Sibony and Sunstein, 2021 | Book, read through its Wikipedia page | Occasion noise: one judge, same case, different answer |
| Algo Advantage, Kevin Davey part 1 | Practitioner interview | Goals first, one-shot out of sample test, 6 to 12 months of incubation |
| Quantt, Triple Barrier Method | Practitioner guide to López de Prado, 2018 | Stop, target and time exit, meta-labelling, purging |
| NexusFi, Maximum Adverse Excursion | Practitioner guide to Sweeney, 1996 | Placing stops and targets from excursions, sample size |
| NexusFi, Automated Risk Controls | Practitioner guide | Warn, pause, stop, manual restart, stale data pause |
| MQL5 blog, a permutation test that was blind to long-only systems | Practitioner blog | Testing the test, two baseline questions, one random day for correlated markets |
| MQL5 blog, ICT Power of Three tested on 18 years of gold, October 2026 | Practitioner blog | London breaking the Asian range is close to a coin flip on its own |
| CryptoTicker, crypto portfolio correlation check, September 2026 | Data article | Coins move together, so count days |
| dhawal.org research, discretionary to systematic | Unsigned practitioner chapter | Writing the unspoken rules, comparing the coded version with the trader |
| TraderLion, The PlayBook summary | Book summary | Review by process, grade A+ and A |

The papers and the official pages are the solid ones. The studies on judging before the machine, on near misses and on imitation learning come from other fields, and I apply them here by analogy. The blogs and guides are practitioner write-ups and are used for method, not as proof. Two figures from an earlier conversation, a 96 to 97 percent Asia range return rate and a 0.8 altcoin correlation, could not be found again and are not used here.

Update 1: see UPDATE-1.md. It wins where the two differ.

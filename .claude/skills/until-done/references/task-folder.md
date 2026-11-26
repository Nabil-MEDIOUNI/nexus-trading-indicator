# The task's state

Three things carry a task across sessions, tools and crashes: a handoff, a goal sheet and a ledger. Write them so a colleague
who never saw the chat could finish the work from them alone. **Never make a file the project already has an equivalent
for.** Two copies drift, and the next session reads the wrong one.

## A long build with a plan: the default tracker

When the owner's plan names its own files, use those. When it asks for the usual set, these are the names:

| File | Holds |
| --- | --- |
| PLAN.md | The owner's plan. Never edited |
| PROGRESS.json | Every "done when" item as one entry, `passes: false` until its test passes. Only `passes` and a short note change. No item is deleted or reworded |
| PROGRESS.md | A short log: what the last turn did, what is next, what a fresh reader must know |
| DECISIONS.md | Every choice taken in the owner's place ([decisions](../decisions.md)) |
| FROM-ME.md | The owner's notes. Only the owner writes it. Read it first every turn |
| IDEAS.md | Bigger ideas in three lines each |
| HANDOFF.md | What the owner should look at when done, `Status: finished` at the end |
| .until-done.json | The project's commands for the scripts: `fastTests`, `fastBudgetSeconds`, `layoutCheck`, `env` |

The full list of items marked failing at the start, one item at a time, a progress file and git history to recover from,
and end to end tests before an item is marked done: this is what Anthropic found works for agents that run for hours
(Effective harnesses for long-running agents, November 2025).

## Where

| Where | Handoff | Goal sheet | Ledger |
| --- | --- | --- | --- |
| A project skill with its own state | its own handoff or progress file, in its own headings | its own list of what done means (acceptance criteria, a rules file), each line given a measure and a bar | its own ledger, or `<name>.ledger.md` beside its handoff when it has none, holding at its top what its handoff has no heading for (the files edited before round 1, the best version) |
| Anything else | `$HOME/.agents/handoff/until-done/<slug>/handoff.md` | `goal.md` there | `ledger.md` there |

The slug is a short kebab name of the outcome, for example
`$HOME/.agents/handoff/until-done/checkout-every-device/`. That folder sits outside every repo, so it never lands
in a commit, and Claude and Codex both find it. Copy the files from `templates/`. Keep their headings.

"Continue" with no name: look first for the project's own state (the project skill says where). Else list the folders, keep
those whose handoff `Repo:` line is the current repo, and take the one with the newest `Updated` line.

## How each one changes

| Part | Holds | How it changes |
| --- | --- | --- |
| Goal sheet | The outcome, the checks with their measure, bar, start, now, state and evidence, what is out of scope, the budget | The now, state and evidence change every round. A check itself changes only as [frame the goal](frame-the-goal.md) allows |
| Ledger | One entry per round: the bet written before, the result after, the decision. Open and closed questions | A round's bet lines are never changed after acting and its result lines are filled in once. Entries are never removed. The question lists are kept current |
| Handoff | Where things stand: repo, branch, the files that were already edited before round 1, what is on disk only, the best version, the next step, open decisions, follow ups | Replaced, not appended, except its short log |

## When to read and write

- **Read** all three at the start of every session and every loop wake, before any other step.
- **Write** the bet before acting, the result right after measuring, the goal sheet when a check changes, and the handoff at
  the end of every round, before any long command, and before a turn ends with work left. Quota can end a session at any
  moment, so a note one step behind costs a step of work.

## Rules for the content

- Results, not intentions: the command and its output with counts, the number, the file and line, the link.
- Decisions with who made them and when. A decision that lives only in the chat is lost at the next session.
- Files edited before round 1 are listed in the handoff, so no round ever reverts the user's own work.
- No secrets, tokens or `.env` values.
- When the task is finished, `Status: finished` under `Updated` in the handoff. Leave everything in place.

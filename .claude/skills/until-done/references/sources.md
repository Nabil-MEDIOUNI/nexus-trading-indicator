# The sources this skill was built from

Read again when a rule here seems wrong for a task. Checked 2026-11-11.

## Agents that work until a goal is met

- Anthropic, "Effective harnesses for long-running agents" (Nov 2025):
  https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
  A full list of features written up front, all marked failing. One feature per session. A progress file and git read at the
  start of every session. A feature is marked passing only after an end to end test. Tests are never removed or edited to pass.
  The state is left ready to merge. A machine readable list is less likely to be overwritten than prose.
- Anthropic, "Harness design for long-running application development" (Mar 2026):
  https://www.anthropic.com/engineering/harness-design-long-running-apps
  A planner, a generator and a separate evaluator. "Agents reliably skew positive when grading their own work." A contract of
  what will be built and how it will be checked, agreed before the work. Hard thresholds per criterion. Each round chooses to
  refine or to pivot. Every part of a harness encodes an assumption about what the model cannot do alone, so remove parts
  one at a time to find which still matter.
- Claude Code, "Best practices": https://code.claude.com/docs/en/best-practices
  "Give Claude something it can run that comes back pass or fail." "Claude stops when the work looks done." A reviewer that
  never saw the reasoning. After two failed corrections, start clean with a better prompt instead of a third. Rules with no
  exceptions belong in hooks. Budgets and turn caps for unattended runs.
- Anthropic, "Building effective agents" (Dec 2024): https://www.anthropic.com/research/building-effective-agents
  The evaluator and optimizer loop: one model produces, another critiques, repeat. Works best with clear criteria and when
  refinement brings measurable value.
- Geoffrey Huntley, the "Ralph" loop (Jul 2025), summarised at https://shipyard.build/blog/claude-code-ralph-loop/ and
  https://devinterrupted.substack.com/p/inventing-the-ralph-wiggum-loop-creator
  The same prompt run again and again, each pass seeing the last one's changes in the files. Needs round caps, a clear
  completion promise and a budget, or it runs forever.
- Shinn and others, "Reflexion: language agents with verbal reinforcement learning" (NeurIPS 2023):
  https://arxiv.org/abs/2303.11366
  After each attempt the agent writes what went wrong in words and keeps it for the next attempt. The ledger is that memory.

- A talk the user shared on 2026-11-11: prompting tricks go out of date with every model, the lasting skill is imagining the
  outcome and describing success so a system can check it. The worked example: an AI built a word processor over weeks
  against one test (the same complex document edited in Word and in the new editor, both saved, swapped, opened in the
  other, screenshots compared). That test, not the wording, carried the work. It is why the deciding test comes first.

## Improvement and problem solving

- Mike Rother, "Toyota Kata": the direction, the current condition, the next target condition in numbers, then short
  experiments, each with its prediction written before and compared after.
  https://www.methodsandtools.com/archive/toyotakata.php
- W. Edwards Deming, plan, do, check, act.
- George Polya, "How to Solve It": understand the problem, make a plan, carry it out, look back. Solve a smaller or related
  problem first.

## Debugging and testing

- David Agans, "Debugging: The 9 Indispensable Rules" (2002): https://embeddedartistry.com/blog/2017/9/6/debugging-9-indispensable-rules
  Understand the system, make it fail, quit thinking and look, divide and conquer, change one thing at a time, keep an audit
  trail, check the plug, get a fresh view, if you did not fix it, it is not fixed.
- Kent Beck, test driven development: a failing test first, the smallest change to pass, then clean up.

## Where it was proven

- A research project's first study (2026-11-07 to 2026-11-08), kept in that project's own skill as its rounds playbook. Rules written before the run, every try counted, a best book that never went backwards,
  two rounds without progress changed the approach, the screening of millions of combinations wasted rounds.
- A web app's device rounds (2026-11-08 to 2026-11-09): six rounds, one page group each, screenshots at five widths,
  every test file after each round, one finding caught by review (prices running together on a phone card) fixed with a
  test that failed first.
- A team workflow skill shared by Claude and Codex: one folder, a handoff note that is never one step behind.

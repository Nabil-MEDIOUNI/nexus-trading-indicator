# Deciding without asking

When you would have asked the owner, answer it yourself, in this order, and log it.

1. **The code and its tests.** What exists and works is the answer.
2. **The owner's files:** their instructions, the project's rules and settings, the plans, notes and memory.
3. **The plan's defaults.** Its defaults are the owner's defaults.
4. **The best public source:** official documentation first, then peer reviewed work, then known practitioners. Cite it.
   A number from a blog never becomes a gate.
5. **Nothing settles it:** take the option easiest to undo, and mark it "assumed".

What always stands: the owner's money, accounts and data rules, and anything their plan lists under "never".

## The log entry

Write the entry before acting on the choice, and add the result after. One entry a decision, in the project's
decisions file, newest first:

```
### <date>. <the question in a few words>
- Question: what had to be decided.
- Options: the ones considered.
- Choice: what was taken.
- Reason: why, in one or two lines.
- Source: the file, the code, the document or the link it came from. "assumed" when none settled it.
- Undo: how to take it back.
```

An "assumed" decision is also listed in the handoff, so the owner sees it.

## Changes to this skill

### 2026-11-26. Keep the quality, cut the waiting
- Question: a loop passed about one item an hour, most of it waiting on tests and on ticks that only said "still
  running". How should the skill run checks and ticks?
- Options: keep every check at every commit, or check by risk.
- Choice: an owner's ten rules, written for any project. Light ticks. Checks at three moments (the touched module while
  building, the change tier once an item ends, the full tier and the review once a chapter ends). A change tier fitted
  to the change by a `reaches` map (`scripts/fast-tests.js`). Never idle while a run goes, never edit what it reads.
  Small things grouped. The editing tool only. A short fresh review between chapters only for what must stay hidden,
  stored data or the owner's accounts. One rerun under load. A checkpoint and the pace at each chapter's end.
- Reason: the quality gates (one item at a time, the failing test first, the chapter's fresh review, root cause first)
  found every real defect. The waiting found none.
- Source: the owner's Update 2 (the Nexus Cockpit build, FROM-ME.md), and that session's measures: the change tier went
  from 272 to 351 s whatever changed to 94 s plus the touched module's tests.
- Undo: revert SKILL.md ("Each turn", "Review as the owner", "Tests stay fast"), references/rounds.md ("Keeping it
  fast") and scripts/fast-tests.js (the `reaches` block).

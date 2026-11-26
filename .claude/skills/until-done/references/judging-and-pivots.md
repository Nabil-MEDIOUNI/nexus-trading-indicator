# Judging and pivots: progress you can see, never a circle

## Is this progress?

After every round answer these from the ledger, not from memory:

- **Did a check move toward its bar?** By its own measure, from its last value. A check that did not move is no progress,
  however much was written.
- **Did anything that passed now fail?** Then it is not progress, whatever else moved. Revert or fix first.
- **Is the best version better than one round ago?** If not for two rounds, the approach is wrong.
- **Did this round learn something that changes the plan?** A clear "this cause is ruled out" with its numbers counts as
  learning, and the next round must use it. Learning without a changed next round is a circle.

## Signs of a circle

- The same kind of change tried a third time (another threshold, another wording, another retry).
- Rounds that add work but no ledger row moves a check.
- A fix that brings back a failure an earlier round fixed.
- Choosing among thousands of variants by their result (the winner is luck). Check any pick against the same choice made at
  random.
- Bending the measure or the bar so a result passes.
- Explaining why the result is fine instead of measuring again.

Any of these: stop the line of work and pivot.

## The pivots

Pick the one the ledger points to. Write which one and why in the ledger. A pivot that cannot apply to this check is skipped
with a one line reason, so a goal that is out of reach is shown in a few rounds, not twenty.

1. **Find the cause, not the symptom.** Go to [debugging](debugging.md): reproduce, look, divide.
2. **Shrink it.** The smallest case that still fails, or the smallest experiment that would answer the open question in
   minutes.
3. **Split it.** The check is two problems. Make two checks.
4. **Turn it around.** Ask what would make it fail for sure, then avoid that. Or start from the end state and walk back.
5. **Find who solved it.** [Research](research.md), then reverse engineer a working example.
6. **Change the level.** The problem sits one layer down (data, config, a library) or one layer up (the design, the goal).
7. **Change the tool.** Another library, another method, a script instead of reading, a measurement instead of reasoning.
8. **Remove instead of add.** Take a part away and see if the check moves. Often the cause is something already there.
9. **Question the check.** Does it measure the outcome the user wants? If a measurement proves not, change it as
   [frame the goal](frame-the-goal.md) allows. A bar never changes after its data was seen.
10. **Ask the user for one decision**, only when the block is theirs to decide (taste, money, a goal trade off). Ask one
    question with two or three options and your recommendation, then carry on with other checks while you wait.
11. **Prove a no before you accept it.** A baseline matching the variants tried so far says those variants fail, not that
    the goal is out of reach. A no is proven only when a written map of every path (from the ask, the sources, research
    and the pivots above) has each row tried with its numbers or ruled out with a reason, and a fresh reviewer given the
    map, not the conclusion, finds no row open and no path missing. Then write the answer with its numbers, show the best
    attempt, keep what was built, and run the finish steps.

## Creative moves

When the pivots are thin, generate ideas before choosing. Where the project says new candidates come only from the user (a
research method's families, a ticket's scope), the ideas go to the user as a proposal instead of into a round.

- List five ways the best people in this field would attack it, then five ways nobody would, then pick the cheapest test.
- Borrow from another field: what does this look like in another domain (a cache is a memory, a layout is a grid of jobs)?
- Combine two things that each half worked.
- Make the constraint the feature (the small screen gets its own design, not a squeezed big one).

## The fresh reviewer

You do not grade your own work. A reviewer that never saw your reasoning:

- gets the goal sheet and the work itself, never your summary or your hypothesis, so it is not anchored on you
- is asked to find what fails a check or what a senior reviewer would reject, and to skip style unless asked
- returns findings with where and how to reproduce, each with its level (blocking, should fix, style, see
  [frame the goal](frame-the-goal.md)).

In Claude it is a subagent. In Codex it is a new process from the shell given only the goal sheet and the diff (`codex exec`
or `claude -p`), or a new session the user opens. Those two tools need no asking. A second pass in the same session is not fresh.

A reviewer asked to find problems will always find something. Judge each finding against the sheet: blocking and should fix
inside the scope become rounds, outside the scope they go to the follow ups, style is dropped with a line in the ledger.

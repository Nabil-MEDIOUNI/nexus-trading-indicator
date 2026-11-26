# Debugging: find the cause before you change anything

Use this whenever a result surprises you, a test fails, or a round did not do what the bet said. A fix without a known cause
is a new bet, and usually a wrong one.

## The rules

These follow David Agans' nine rules of debugging (see [sources](sources.md)), written as steps.

1. **Understand the system.** Read the code path and the docs of what it calls. Know what it should do before judging
   what it does.
2. **Make it fail.** A reliable way to reproduce, written as a command or a test. A failure you cannot repeat cannot be
   proven fixed.
3. **Look, do not guess.** Logs, the real data, the DOM, the network, a debugger, a print at the boundary. Measure the
   actual value at each step instead of reasoning about it.
4. **Divide and conquer.** Halve the search each step: the half of the input, the half of the history (`git bisect`), the
   half of the pipeline where the value is still right.
5. **Change one thing at a time**, and put it back if it did not help.
6. **Keep an audit trail.** Every try and its result in the ledger. The trail is how a later round avoids repeating you.
7. **Check the plug.** The obvious first: the right file, the right branch, the server restarted, the cache, the version,
   the environment, the path.
8. **Get a fresh view.** Explain it to a subagent that sees only the facts, or read it again after a break.
9. **If you did not fix it, it is not fixed.** Prove the fix with the reproduction from step 2, failing before and passing
   after. Keep it as a test.

## Traps that cost rounds

- **A fact that knows the future.** In data work, a value computed with information from after its moment looks like a
  great result. Test every input for what it may know.
- **A bug that looks like progress.** A result much better than expected is checked before it is celebrated.
- **Fixing the symptom.** The error disappears but its cause stays and comes back elsewhere.
- **Several fixes at once.** The problem goes away and nobody knows why, so it comes back.
- **Editing the test to pass.** Never. A test changes only when it checks the old behaviour on purpose, said and explained.

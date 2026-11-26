# Stress testing and edge cases

A check that passes on the happy path proves little. Before calling a feature reliable, test it where it breaks: at its
edges, under load, over time, and when what it depends on fails. Use this file when framing the checks of anything the user
will rely on, and again at the finish.

## The lessons this file holds (each learned on real work)

- **Test the path the user takes, not a quiet copy of it.** A speed test at a fixed past moment on an idle test server
  passed, while on the user's own machine, live, with a slow network, the same switch took 1 to 9 seconds. Frame the deciding
  test on the user's real conditions: their data, the live moment, a slow or failing dependency.
- **Act like the user acts.** A click made in code on an element is not a mouse click: an overlay can take the mouse and not
  the code. Check a hypothesis about input with real input (a real mouse, a real keyboard) before trusting it.
- **A fix can carry its own bug.** A fresh reviewer found a blocking data gap inside a speed fix. Run the reviewer on every
  change that touches stored data, caches or concurrency, before shipping.
- **A cache is a promise that the old answer is still true.** Every cache gets a test that writes, then reads, and gets the
  new value, including two writes inside one tick of the clock.

## The kinds of test, and what each finds

| Kind | What it finds | How |
| --- | --- | --- |
| **Boundary values** | Off by one, the edge of a range | Test just below, at and just above each limit: the first and last record, midnight, a clock change day, an empty list, one item. |
| **Equivalence classes** | Whole groups of inputs that behave alike | Pick one input from each class (empty, one, many, huge, malformed) instead of many from one class. |
| **Property based** | Cases nobody thought of | State a rule that must hold for every input ("no value changes when later data arrives", "the total equals the sum of its parts") and let a generator throw many inputs at it, shrinking a failure to its smallest case. |
| **Metamorphic** | Wrong answers where the right answer is unknown | Change the input in a way whose effect on the output is known (shift every time by a day, scale every price by 10, reverse the order of arrival) and check the outputs relate as they should. |
| **Differential** | A new version drifting from a trusted one | Run both on the same inputs and compare byte for byte, before and after a refactor. |
| **Stateful** | Sequences that break state | Random sequences of user actions (switch, undo, reload, step, cancel) at speed, checking the state after each. |
| **Load** | Slowness under expected use | Realistic data sizes and access patterns, measured against a baseline. |
| **Stress** | The breaking point | Push past expected use until something fails, and see that it fails cleanly. |
| **Soak** | Leaks over time | Run for hours, watch memory, file handles, temp files and timers. |
| **Fault injection** | What happens when a dependency fails | A slow or unreachable network, a missing, locked or corrupted file, a full disk, a killed process, a restart mid write. |
| **Recovery** | Data safety after a crash | Kill the process mid operation and check the data is intact and the app starts again. |

## The edge case checklist

Go through it for every feature the user relies on, and write down which apply:

- **Empty and tiny:** no data, one record, fewer records than a calculation needs.
- **Huge:** the largest real input, and ten times it.
- **Time:** midnight, the first and last moment of a period, the days clocks change (in every time zone the code knows),
  leap days, a moment before the data starts or after it ends, the live moment.
- **Gaps:** missing data in the middle, data arriving late, data arriving out of order, the same data twice.
- **Concurrency:** two actions at once, an action while a load is still running, a fast repeat of the same action.
- **Old data:** a file written by an earlier version, with fields that no longer exist or are new.
- **Dependencies:** slow, failing, returning garbage, returning more than asked.
- **Input:** every input method (mouse, keyboard, touch, code), every screen size the user uses.
- **Lookahead and leaks:** a value that uses information it could not have had yet.

## How to run it

1. **Baseline first.** Measure the steady state before changing anything, so a result has something to compare with.
2. **Prove the test catches a break.** Break the thing on purpose and see the test fail, then remove the break.
3. **Small blast radius.** Run destructive tests on a copy of the data, never on the user's own, with a kill switch.
4. **Seeded and repeatable.** Random tests use a seed, so a failure can be run again.
5. **Count, do not glance.** Record each run's numbers. A flaky test is reported with its counts, not called passing.

## Sources

- Boundary values and test case selection: [kuniwak, how to select test cases](https://dev.to/kuniwak/software-testing-theory-and-practice-part-5-how-to-select-test-cases-4h8o), [test case design techniques](https://yrkan.com/blog/test-case-design-best-practices/)
- Property based testing: [Hedgehog best practices](https://hedgehogqa.github.io/fsharp-hedgehog/articles/best-practices.html), [InfoQ guide](https://www.infoq.com/news/2020/02/property-based-testing-guide)
- Metamorphic testing: [Chen et al., Metamorphic Testing](https://www.academia.edu/48316079/Metamorphic_Testing)
- Load, stress, soak and fault injection: [Microsoft reliability testing strategy](https://learn.microsoft.com/azure/well-architected/resiliency/testing), [AWS reliability, fault injection](https://docs.aws.amazon.com/wellarchitected/latest/framework/rel12-bp04.html), [chaos engineering and reliability testing](https://knowledge-space.pages.dev/devops/chaos-engineering-and-testing)

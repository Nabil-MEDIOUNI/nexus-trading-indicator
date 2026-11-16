# The Fibonacci study: the handoff

State: waiting on the trader. All 52 atlas examples are on the Reviews page of the trader's Cockpit (port 1111), named
"Fib Axx, COIN TF (drawn by Claude)". The trader corrects their fib and position. My own drawings are in
`claude-drawings.json`.

Next, when the trader says they are done: read every "Fib A" trade from `/api/lab/trades`, compare its fib points and its
position with `claude-drawings.json` one by one, write in the ledger what each correction shows (where the 1 and the 0
moved, where the stop and the target moved, and why), then write the rule of the 1 from his drawings in `rules.md`, hold
the code to all of them (a test like `cockpit/tests/fib-leg.test.js`), and only then rebuild with `legs.js all` and
`read.js`. The lesson (`docs/concepts/fibonacci.md`) is under review until then.

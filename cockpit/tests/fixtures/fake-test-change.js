#!/usr/bin/env node
// A stand-in for tools/test-change.js in the tests: prints a fixed comparison for the change it is given, at once.
// FAKE_TEST_CHANGE_FAIL=1 makes it fail like a broken backtest.
if (process.env.FAKE_TEST_CHANGE_FAIL === "1") { process.stderr.write("the backtest failed"); process.exit(2); }
const argv = process.argv.slice(2), kind = argv[0], value = argv[1];
const s = (n, exp) => ({ n, exp, sum: +(n * exp).toFixed(3), winRate: 0.4 });
process.stdout.write(JSON.stringify({
  variant: kind === "--variant" ? value : null, condition: kind === "--condition" ? value : null, set: "fake=" + value, days: 365, holdoutDays: 365,
  engineVersion: "fake", at: new Date().toISOString(),
  control: s(54, 0.179), candidate: s(53, 0.269), holdout: { control: s(56, 0.714), candidate: s(59, 0.443) },
  recent: { control: s(10, 0.001), candidate: s(10, 0.002) }, verdict: "reject",
  reasons: ["+0.090R per trade overall.", "Holdout (older history): 0.714 to 0.443R per trade."], blocksWon: 4, blocks: 4, keepShare: 0.98,
}));

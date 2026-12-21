// Writes tests/fixtures/many-accounts-chain.json: made up trades, played by the lab's chain() (autolab/bodyguard.js on the
// lab's branch, read only). Run once from the lab's tree:
//   node cockpit/tests/fixtures/many-accounts-chain.gen.js <path of autolab/bodyguard.js> <path of the fixture>
"use strict";
const bg = require(process.argv[2]);
const out = process.argv[3];
const M = 60000;
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// a Berlin wall clock minute in winter (UTC+1), January to March 2026, before the clock change
const berlin = (y, mo, d, h, mi) => Date.UTC(y, mo - 1, d, h - 1, mi);
const coins = ["BTC", "ETH", "SOL", "XRP"];
function world(seed, days) {
  const r = rng(seed), trades = [];
  for (let d = 0; d < days; d++) {
    const n = Math.floor(r() * 9);
    for (let i = 0; i < n; i++) {
      const day = new Date(Date.UTC(2026, 0, 5 + d));
      const h = 8 + Math.floor(r() * 12), mi = Math.floor(r() * 60);
      const t = berlin(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, mi);
      const hold = [5, 20, 45, 90, 120][Math.floor(r() * 5)];
      const R = (seed % 2 ? [-1, -1, -1, -0.5, 0, 1, 1.5, 2, 3] : [-1, -1, -1, -1, -1, -0.5, 0, 1, 2])[Math.floor(r() * 9)];
      const coin = coins[Math.floor(r() * 4)];
      const stopPct = [0.3, 0.5, 0.8, 1.2, 2, 0.15, 3.5][Math.floor(r() * 7)];
      trades.push({ id: `s${seed}|${coin}|${t}|${i}`, coin, side: r() < 0.5 ? "long" : "short", orderAt: t, fillT: t, at: t + hold * M, R, stopPct });
    }
  }
  return trades.sort((a, b) => a.orderAt - b.orderAt || (a.id < b.id ? -1 : 1));
}
const rules = { dip: "soft" };
const cases = [];
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
  const trades = world(seed, 75);
  const groups = bg.groupsOf(trades);
  const c = bg.chain(groups, rules, -Infinity, { log: true });
  const side = (a) => a && { result: a.result, endedBy: a.endedBy, end: a.end, taken: a.decisions.filter((x) => x.took).map((x) => x.id), finalPct: Math.round(a.finalPct * 1e6) / 1e6 };
  cases.push({ seed, trades, evaluation: side(c.evaluation), funded: side(c.funded) });
}
const fx = {
  about: "Made up trades played by the lab's chain() (autolab/bodyguard.js, commit e5a14351, read only) with its RULES and dip soft. "
    + "Every order fills at its order minute, one trade a group, orders from 08:00 to 20:00 Berlin in winter. "
    + "trader_book must take the same trades, one for one, with the same result and end. Written by the generator once, never by hand.",
  rules: { lab: Object.assign({}, bg.RULES, rules, { leverage: undefined }) },
  cases,
};
// the trades after the chain ended (a day after) are left out: they change nothing
for (const c of fx.cases) {
  const e = (c.funded && c.funded.end) || c.evaluation.end || Infinity;
  const lim = c.funded && c.funded.result === null ? Infinity : e + 86400000;
  c.trades = c.trades.filter((x) => x.orderAt <= lim);
}
require("fs").writeFileSync(out, JSON.stringify(fx).replace(/\{"id"/g, '\n{"id"') + "\n");
for (const c of cases) console.log(c.seed, c.trades.length, c.evaluation.result, c.evaluation.endedBy, c.evaluation.taken.length, c.funded && [c.funded.result, c.funded.endedBy, c.funded.taken.length]);

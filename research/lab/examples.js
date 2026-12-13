// The examples of Step 3 (LAB.md, board line 3.1): eight charts for each setup, each cut at its event, for the trader to
// judge on the Cockpit's chart (the lab's panel on the Chart page, cockpit/web/lab-view.js). Picked by a seed from the
// count's rows (research/lab/count.js), Study weeks only, from different markets and years. Never by what happened after
// the cut: every fact used is known at the cut.
//
// For each setup, in this order:
//   3 clear cases. The morning's box is the setup, no tag, the 5m candle of the touch went past the line by a tenth of
//     the Asia range or more, and the touch is not in the first 5 minutes of its box.
//   3 near misses. No line was taken before the setup's window ended, and price came within a twentieth of the Asia
//     range of a line in that window. The cut is the window's end.
//   2 hard cases. The box is the setup, no tag. One touch in the first 5 minutes of its box (the hour that divides two
//     boxes). One whose 5m candle went past the line by 2 ticks or fewer (a hairline). A tie exactly at the line is never
//     picked here: today's chart still runs a line on through a tie (FAMILY-CARD.md, item 1), so ties are listed apart.
//
// The sheet holds no answer: the chart's question is "is this the setup?", and the kind is shown only after the answer.
//
//   node research/lab/examples.js [--seed N] [--count FILE] [--out FILE]
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const { HISTORY_DB, DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { clocksOf, berlin } = require("./clocks.js");

const MIN = 60000, M5 = 5 * MIN;
const SETUPS = [
  { key: "london", name: "London Sweep", window: (c) => c.london },
  { key: "early", name: "Early Sweep", window: (c) => ({ from: c.asia.to, to: c.london.from }) },
  { key: "late", name: "Late Sweep", window: (c) => ({ from: c.london.to, to: c.nyOpen }) },
];
const SEEN = new Set(["BTC 2026-12-10", "BTC 2026-12-11", "BTC 2026-11-24"]); // the trader's own mornings of Step 2

function random(seed) { // the platform's picker (cockpit/tools/history-split.js)
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(list, rnd) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function main(argv) {
  const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const seed = Number(arg("--seed", 20261213));
  const sheets = path.join(DATA_HOME, "lab", "sheets");
  const count = JSON.parse(fs.readFileSync(arg("--count", path.join(sheets, "3-map.json")), "utf8"));
  const out = arg("--out", path.join(sheets, "3.1-examples.json"));
  const col = Object.fromEntries(count.columns.map((k, i) => [k, i]));
  const rows = count.rows.map((r) => Object.fromEntries(count.columns.map((k) => [k, r[col[k]]])));
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
  const q = db.prepare("SELECT t, h, l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const asia = (r) => { const c = clocksOf(r.date), b = q.all(r.coin, c.asia.from, c.asia.to); return { high: Math.max(...b.map((x) => x.h)), low: Math.min(...b.map((x) => x.l)) }; };
  const past = (r) => { // the 5m candle of the touch, past the line, in price
    const from = Math.floor(r.at / M5) * M5, b = q.all(r.coin, from, from + M5), a = asia(r);
    return r.side === "high" ? Math.max(...b.map((x) => x.h)) - a.high : a.low - Math.min(...b.map((x) => x.l));
  };

  const study = rows.filter((r) => r.part === "study" && !SEEN.has(`${r.coin} ${r.date}`) && r.range > 0);
  const rnd = random(seed);
  const usedDays = new Set();
  const examples = [];
  for (const s of SETUPS) {
    const clean = (r) => r.box === s.key && !r.tags;
    const border = (r) => { const w = s.window(clocksOf(r.date)); return r.at - w.from < M5; };
    const closest = { early: "closestEarly", london: "closestLondon", late: "closestLate" }[s.key];
    const order = ["early", "london", "late"];
    const near = (r) => !r.weekend && !(r.tags || "").includes("thin") && !(r.tags || "").includes("young") && (r.box === "inside" || order.indexOf(r.box) > order.indexOf(s.key)) && r[closest] > 0 && r[closest] <= 0.05;
    const kinds = [
      { kind: "clear", n: 3, pool: study.filter((r) => clean(r) && !border(r)), ok: (r) => past(r) >= 0.1 * r.range },
      { kind: "near miss", n: 3, pool: study.filter(near), ok: () => true },
      { kind: "hard", sub: "border", n: 1, pool: study.filter((r) => clean(r) && border(r)), ok: (r) => past(r) > 0 },
      { kind: "hard", sub: "hairline", n: 1, pool: study.filter((r) => clean(r) && !border(r)), ok: (r) => { const p = past(r); return p > 0 && p <= 2 * r.tick; } },
    ];
    const coins = new Set(), years = new Set();
    for (const k of kinds) {
      let got = 0;
      for (const r of shuffle(k.pool, rnd)) {
        if (got === k.n) break;
        const year = r.date.slice(0, 4);
        if (coins.has(r.coin) || years.has(year) || usedDays.has(r.date)) continue;
        if (!k.ok(r)) continue;
        const c = clocksOf(r.date), w = s.window(c);
        const cut = k.kind === "near miss" ? w.to : Math.floor(r.at / M5) * M5 + M5;
        coins.add(r.coin); years.add(year); usedDays.add(r.date); got++;
        examples.push({ setup: s.key, setupName: s.name, kind: k.kind, sub: k.sub || null, coin: r.coin, date: r.date, cut, cutBerlin: berlin(cut), side: k.kind === "near miss" ? null : r.side, touchBerlin: k.kind === "near miss" ? null : berlin(r.at), asiaFrom: c.asia.from, asiaFromBerlin: berlin(c.asia.from), ...asia(r) });
      }
      if (got < k.n) throw new Error(`${s.name}: only ${got} of ${k.n} ${k.kind} cases`);
    }
  }
  db.close();
  // the order the trader sees: setup by setup, the kinds mixed by the seed inside each, so the kind is not guessed
  const shown = [];
  for (const s of SETUPS) shown.push(...shuffle(examples.filter((e) => e.setup === s.key), rnd));
  shown.forEach((e, i) => { e.id = `${e.setup}-${i + 1}`; e.n = i + 1; });
  const sheet = { sheet: "3.1 the examples", ...require("./stamp.js").stamp(), seed, from: "3-map.json", question: "Is this the setup, as you mean it?", examples: shown };
  fs.writeFileSync(out, JSON.stringify(sheet, null, 1));
  for (const e of shown) console.log(`${String(e.n).padStart(2)} ${e.setupName.padEnd(13)} ${e.kind.padEnd(9)} ${e.coin.padEnd(6)} ${e.date} cut ${e.cutBerlin}`);
  console.log(`saved ${shown.length} examples to ${out}`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { SETUPS, random, shuffle };

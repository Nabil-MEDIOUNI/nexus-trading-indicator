// The sheet of Step 2 (LAB.md, In the report): the map's answer for each hand-made case, and for the trader's three
// mornings. The three mornings are the ones he chose and already knows: nothing after 15:30 is read.
//
//   node research/lab/family-sheet.js [--out FILE]
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const { HISTORY_DB } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { tickOf } = require(path.join(ROOT, "cockpit/tools/scout.js"));
const SIL = require(path.join(ROOT, "cockpit/engine/silences.js"));
const { classify } = require("./family-map.js");
const { clocksOf } = require("./clocks.js");
const HAND = require("./hand-cases.js");

const DAY = 86400000;
const MORNINGS = [["BTC", "2026-12-10"], ["BTC", "2026-12-11"], ["BTC", "2026-11-24"]];

const answer = (r) => ({ box: r.box, side: r.side ?? null, at: r.at ?? null, knownAt: r.knownAt ?? null, tradable: r.tradable ?? null, tags: r.tags || [], atLondonOpen: r.atLondonOpen ?? null, high: r.high ?? null, low: r.low ?? null, why: r.why ?? null });

function main(argv) {
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : null;
  const run = (k) => classify({ bars: k.bars(), date: HAND.DATE, tick: 0.1, firstTradeAt: HAND.FIRST, ...(k.more || {}) });
  const hand = HAND.CASES.map((k) => {
    return { id: k.id, words: k.words, says: k.says, want: k.want, got: answer(run(k)) };
  });
  const file = process.env.NEXUS_KRAKEN_DB || HISTORY_DB;
  const db = new DatabaseSync(file, { readOnly: true });
  const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const mornings = MORNINGS.map(([coin, date]) => {
    const c = clocksOf(date);
    const rows = q.all(coin, c.asia.from, c.dayEnd);
    const bars = rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
    const eth = q.all("ETH", c.asia.from, c.dayEnd).map((r) => r.t);
    const silences = SIL.silencesOfBoth(rows.map((r) => r.t), eth, c.asia.from, c.dayEnd);
    const tick = tickOf(q.all(coin, c.asia.from - 30 * DAY, c.asia.from).slice(-5000).map((r) => ({ open: r.o, high: r.h, low: r.l, close: r.c })));
    const first = db.prepare("SELECT MIN(t) AS t FROM m1 WHERE pair=?").get(coin).t;
    const r = classify({ bars, date, tick, firstTradeAt: first, silences });
    // the tags "both sides" read to 23:59: the picture and the sheet keep only what is known by 15:30
    const got = answer(r);
    got.tags = got.tags.filter((x) => x !== "both sides");
    return { coin, date, tick, got };
  });
  db.close();
  const sheet = { sheet: "2 the family", ...require("./stamp.js").stamp(), card: "research/ideas/london/FAMILY-CARD.md", hand, mornings };
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(sheet)); }
  const agree = hand.filter((h) => h.got.box === h.want.box && (!("side" in h.want) || h.got.side === h.want.side)).length;
  console.log(`hand-made cases: ${agree} of ${hand.length} answer as written. Mornings: ${mornings.map((m) => `${m.date} ${m.got.box}`).join(", ")}`);
}

if (require.main === module) main(process.argv.slice(2));

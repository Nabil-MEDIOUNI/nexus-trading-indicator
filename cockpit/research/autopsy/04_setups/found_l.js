// Stage 4 of the autopsy program (D145), base L: every verified rule of `03_judge/rules_L.json` as a setup. Each of its trades is
// read again by the second round's engine (engine/session-edge2.js: the window, the reference session's level, the take, the
// confirmation, the position with its stop and target, the fill on the 1m candles), with the facts the trader reads, named in
// plain words; the rule is checked again on the base row (engine/autopsy-rules.js) and the random baseline (A4) is read.
//   node cockpit/research/autopsy/04_setups/found_l.js [rules file] [COIN ...]   -> 04_setups/setups-L.json
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../../tools/find-setups.js");
const E = require("../../../engine/session-edge2.js");
const L = require("../../edge/lib/edge-lib.js");
const Fe = require("../../../engine/features.js");
const A = require("../../../engine/autopsy-rules.js");
const W = require("./words.js");

const MIN = 60000, DAY = 864e5, YEAR = 365.25 * DAY;
const DATA = process.env.AUTOPSY_OUT || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "autopsy");
// D171: the four years end where the base ends (AUTOPSY_END, else the base files' own end), as base_l.js builds them. They
// were fixed at 2026-10-17: after Run the backtest rolled the base to the 21st, no L trade of the days since was built, and
// Check the system found 7 forward trades missing from the Backtest list.
const baseEnd = () => { try { return Math.max(...fs.readdirSync(DATA).filter((f) => /^baseL-.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")).to || 0)); } catch (e) { return 0; } };
const Y4 = process.env.AUTOPSY_END ? Date.parse(process.env.AUTOPSY_END) : baseEnd() > 0 ? baseEnd() : Date.UTC(2022, 9, 17) + 4 * YEAR, Y0 = Y4 - 4 * YEAR;
const WCODE = { London: 2, NYAM: 4, NYPM: 6, Out1: 3, Out2: 5, Out3: 7 };
const WIN = { London: "London", NYAM: "New York AM", NYPM: "New York PM", Out1: "After London", Out2: "New York midday", Out3: "After New York PM", Asia: "Asia" };
const REF = { Asia: "Asia", London: "London", NYAM: "New York AM", NYPM: "New York PM", pLondon: "yesterday's London", pNYAM: "yesterday's New York AM", pNYPM: "yesterday's New York PM", pDay: "yesterday", p2NYAM: "New York AM of two days ago", p2NYPM: "New York PM of two days ago", p2Day: "two days ago", gapAsia: "the overnight range before Asia", gapLondon: "the overnight range before London", gapNYAM: "the range before New York AM", gapNYPM: "the midday range before New York PM" };
const said = (p) => +(+p).toPrecision(8);
if (process.env.FOUND_SPAN === "1") { console.log(JSON.stringify({ from: Y0, to: Y4 })); process.exit(0); } // the test of D171 reads the four years
const args = process.argv.slice(2), rulesFile = args[0] && args[0].endsWith(".json") ? args[0] : path.join(__dirname, "..", "03_judge", "rules_L.json");
const onlyCoins = args.filter((a) => !a.endsWith(".json"));
const R = JSON.parse(fs.readFileSync(rulesFile, "utf8"));
const keyOf = (rule) => `${rule.conf === 1 ? "c5" : "c15"}|${rule.entry === "mid" ? "mid" : "close"}|${rule.stopKind}|${rule.target === 1.5 ? "R1.5" : rule.target === 2 ? "R2" : "level"}`; // D173: the limit entry too

// the base rows of a coin, by the confirmation's close, pair, kind and conf (for the features the facts quote)
function baseOf(coin) {
  const m = JSON.parse(fs.readFileSync(path.join(DATA, `baseL-${coin}.json`), "utf8"));
  const buf = fs.readFileSync(path.join(DATA, `baseL-${coin}.f32`));
  const rows = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), nC = m.cols.length, CI = Object.fromEntries(m.cols.map((c, i) => [c, i]));
  const by = new Map();
  for (let r = 0; r < m.n; r++) by.set(`${rows[r * nC + CI.confAt]}|${rows[r * nC + CI.pair]}|${rows[r * nC + CI.kind]}|${rows[r * nC + CI.conf]}`, r);
  return { by, get: (r, c) => rows[r * nC + CI[c]] };
}

// what each rule wants on this coin: by window start and pair key
function wanted(coin) {
  const ci = R.coins.indexOf(coin), by = new Map();
  R.list.forEach((rule, k) => {
    for (const row of rule.rows) {
      if (row[0] !== ci) continue;
      const [, , side, confAt, pair, first, kind, conf, start] = row, startMs = Fe.EPOCH + Math.round(start) * MIN, key = `${W.PAIRS[pair]}|${startMs}`;
      (by.get(key) || by.set(key, []).get(key)).push({ k, rule, side, confAt, pair, first, kind, conf });
    }
  });
  return by;
}

let mismatches = 0;
function runCoin(coin, out) {
  const want = wanted(coin);
  if (!want.size) return 0;
  const base = baseOf(coin);
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const m1 = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const minutes = (a, z) => m1.all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  let n = 0;
  for (let a = Y0; a < Y4; a += 183 * DAY) {
    const z = Math.min(Y4, a + 183 * DAY);
    const bars = { b5: T.load(db, coin, "5m", a - 20 * DAY, z + 3 * DAY), b15: T.load(db, coin, "15m", a - 40 * DAY, z + 3 * DAY), b1h: T.load(db, coin, "1h", a - 130 * DAY, z + 3 * DAY), b4h: T.load(db, coin, "4h", a - 420 * DAY, z + 3 * DAY), b1d: T.load(db, coin, "1d", a - 600 * DAY, z + 3 * DAY), b1w: T.load(db, coin, "1w", a - 1500 * DAY, z + 3 * DAY) };
    if (bars.b5.length < 2000) continue;
    const ctx = E.prepare(bars, minutes);
    for (const d of E.days(ctx)) for (const p of E.PAIRS) {
      const kz = d[p.kz];
      if (!kz || kz.start < a || kz.start >= z) continue;
      const list = want.get(`${p.key}|${kz.start}`);
      if (!list) continue;
      for (const w of list) {
        const kindName = w.kind === 1 ? "rev" : "cont", key = keyOf(w.rule), got = E.position(ctx, d, p, kindName, key);
        if (!got) continue;
        const { row, f, side, res } = got;
        if (side !== w.side) continue;
        const [Rv, , , entry, stop, target, orderAt, exit, filledAt, exitAt] = res;
        if (Rv == null) continue;
        // the rule on the base row: the module must read it as the research did
        const br = base.by.get(`${w.confAt}|${w.pair}|${w.kind}|${w.conf}`);
        let condFacts = [];
        if (br != null) {
          const get = (c) => base.get(br, c), htf = {};
          for (const h of ["15m", "1h", "4h"]) for (const c of ["rsi", "relVol", "atrPct"]) htf[`${c}_${h}`] = get(`${c}_${h}`);
          const f2 = {}; for (const nm of A.F2) f2[nm] = get("f2_" + nm);
          const feats = A.features({ get, side, htf, risk: { riskPctSweep: get("riskPctSweep"), stopAtrSweep: get("stopAtrSweep") }, lvl: { pair: w.pair, first: w.first, kind: w.kind, before: get("before"), refDuring: get("refDuring"), confChoch: get("confChoch"), touchMin: get("touchMin"), confMin: get("confMin"), refRangePct: get("refRangePct"), openPosPD: get("openPosPD"), seqLondon: get("seqLondon"), seqNYAM: get("seqNYAM"), m5Before: get("m5Before"), depthAtr: get("depthAtr"), f2 } });
          if (!A.holds(w.rule, feats)) mismatches++;
          condFacts = W.conditionFacts(w.rule, feats);
        } else mismatches++;
        const [wk, ref] = p.key.split("|"), rn = REF[ref], lvSide = w.first === 1 ? "high" : "low", tg = w.rule.target === 1.5 ? "1.5R" : w.rule.target === 2 ? "2R" : "the next level";
        // the name from the rule alone: the rule's pair (null for every window) and its side condition, never the row's (one name for a setup)
        const name = W.nameL(w.rule, w.rule.segmentCode == null ? null : w.pair, 0, w.kind, w.conf, w.rule.stopKind, w.rule.target === 1.5 ? "1.5R" : w.rule.target === 2 ? "2R" : "next level");
        out.push({
          setupKey: `L${w.k + 1}`,
          finding: {
            id: `found|${coin}|${filledAt || orderAt}|${side}|l${w.k + 1}`, coin, tf: w.conf === 1 ? "5m" : "15m", side, kz: p.kz, setup: name,
            orderAt, touchAt: row.touchAt, entry, stop, target,
            facts: [
              { t: row.start, text: `${WIN[wk]} opened with ${rn}'s high at ${said(row.H)} and low at ${said(row.L)}${row.before === "neither" ? ", neither taken before" : row.before === "both" ? ", both taken before" : `, the ${row.before} taken before`}` },
              { t: row.touchAt, text: `Price reached the ${lvSide} (${said(w.first === 1 ? row.H : row.L)}), the first side the window took` },
              ...condFacts.map((text) => ({ t: orderAt, text })),
              { t: orderAt, text: `${w.conf === 1 ? "5m" : "15m"} ${E.feature({ f }, "choch", key) ? "change of character" : "break of structure"} ${side === 1 ? "up" : "down"} closed: ${w.rule.entry === "mid" ? `a limit order at ${said(entry)} (the middle of the turn), filled at ${new Date(filledAt).toISOString().slice(11, 16)} UTC` : `entry at its close (${said(entry)})`}, stop ${said(stop)}, target ${tg} (${said(target)})` },
            ],
            study: `The autopsy program (D145): ${w.rule.n} trades over the 4 years one at a time per coin, ${Math.round(100 * w.rule.win)} percent won, each year at 60 percent or more.`,
            result: { exit, R: Rv, at: exitAt },
          },
          _b: { coin, time: orderAt - (w.conf === 1 ? 5 : 15) * MIN, side, window: WCODE[wk], weekday: row.weekday, entry, stop, target, tf: w.conf === 1 ? "5m" : "15m", tag: `L${w.k + 1}` },
        });
        n++;
      }
    }
  }
  db.close();
  return n;
}

const coins = onlyCoins.length ? onlyCoins : R.coins.filter((c) => R.list.some((r) => r.rows.some((x) => R.coins[x[0]] === c)));
const out = [];
for (const c of coins) { const t0 = Date.now(); const n = runCoin(c, out); process.stderr.write(`${c} ${n} trades ${Math.round((Date.now() - t0) / 1000)} s\n`); }
// A4: one baseline run for every setup's trades, per timeframe, measured per setup by its tag
const base5 = L.baseline(out.filter((x) => x._b.tf === "5m").map((x) => x._b), "5m", 11), base15 = L.baseline(out.filter((x) => x._b.tf === "15m").map((x) => x._b), "15m", 12), base = base5.concat(base15);
const setups = R.list.map((rule, k) => {
  const key = `L${k + 1}`, mine = out.filter((x) => x.setupKey === key), m = L.measure(base.filter((t) => t.tag === key));
  const first = mine[0];
  return { key, base: "L", name: first ? first.finding.setup : W.nameL(rule, rule.rows[0] ? rule.rows[0][4] : 0, rule.rows[0] ? rule.rows[0][5] : 1, rule.kind, rule.conf, rule.stopKind, rule.target === 1.5 ? "1.5R" : rule.target === 2 ? "2R" : "next level"), rule: { conf: rule.conf, kind: rule.kind, stopKind: rule.stopKind, target: rule.target, pair: rule.segmentCode, conds: rule.conds, words: rule.words.map(W.polish) }, segment: rule.segment,
    n: rule.n, win: rule.win, avgR: rule.avgR, years: rule.years, groups: rule.groups, raw: rule.raw || null, baseline: { n: m.n, win: m.win, avgR: m.avgR }, trades: mine.map((x) => x.finding) };
});
fs.writeFileSync(process.env.FOUND_OUT || path.join(__dirname, "setups-L.json"), /* D165: a version of a setup writes elsewhere */ JSON.stringify({ base: "L", setups }));
console.log(JSON.stringify({ setups: setups.length, trades: out.length, rulesNotHoldingOnTheirOwnRows: mismatches }));

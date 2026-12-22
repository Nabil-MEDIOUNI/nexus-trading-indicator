"use strict";
// The chart held against the raw minutes, from outside. Written on 22 December 2026 by a fresh agent that never read the
// platform's code: engine.js is its own build of every drawing from the 1m candles (the second build the chart is compared
// with), defs.js the published definitions (a swing, a break, a gap, a level), compare.js the comparison. It opens replays
// on random days and edge days (29 Feb, clock changes, a market's first days) and the live chart, and says each difference.
// Run it on a probe desk with a copy of the data, never on 1111: a replay page writes where the trader is.
//   NEXUS_WARM=0 NEXUS_TRAY=0 NEXUS_JOURNAL_DIR=<a copy> python cockpit/server/server.py 1199
// node check.js --base http://localhost:1199 --seed 1 [--aligned] [--days 24] [--no-live] [--lower 10] [--spoil <name>|all]
//   --aligned  only moments on a full UTC hour: leaves out the open higher candles that lag inside an hour
//   --lower    the below 1H pivot length the chart is held to. 10 is what the chart uses, 8 is the Pine's default (line 63)
//   --spoil    proof that a check can fail: changes one value of what the chart gave and expects a mismatch
const P = require("./page.js"), makeData = require("./data.js"), E = require("./engine.js"), cmp = require("./compare.js"), pixels = require("./pix.js"), defs = require("./defs.js"), { liveTruth, liveOnly } = require("./live.js");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : true; };
const base = arg("base", "http://localhost:1199"), aligned = !!arg("aligned", false), days = +arg("days", 24), lower = +arg("lower", 10), D = makeData(base);
let seed = +arg("seed", 1) * 7919; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pick = (a) => a[Math.floor(rnd() * a.length)];
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"], TFS = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"], iso = cmp.iso;
let checks = 0, wrong = 0; const kinds = new Map(), t0 = Date.now(), cover = {};
function report(where, o) {
  wrong++; const kind = o.what.replace(/ (high|low)? ?\d{4}-\d\d-\d\dT.*$/, "").replace(/ [\d.]+$/, ""); kinds.set(kind, (kinds.get(kind) || 0) + 1);
  console.log(`${where} | ${o.what} | expected ${o.expected.slice(0, 200)} | got ${o.got.slice(0, 200)}`);
}
const notes = new Map();
function define(where, s, h, opt) { const d = defs(s, h, opt); checks += d.checks; for (const o of d.out) report(where, o); for (const [k, [a, n]] of d.notes) { const x = notes.get(k) || [0, 0]; notes.set(k, [x[0] + a, x[1] + n]); } }
const drawn = (s) => JSON.stringify([s.ov?.swings?.live, s.ov?.swings?.labels.slice(-6), s.ov?.overlay?.slice(-6), s.ov?.breaks, s.ov?.levels, s.ov?.sessions?.lines.filter((l) => l.t1 > s.bars.at(-1)[0] - 864e5 / 2), s.lq?.levels.slice(-6).map((l) => [l.t1, l.y, l.dashed]), s.fvgs, s.liqHtf, s.table, s.bars.slice(-20)]);

async function hold(p, tag, coin, tf, moment) {
  const late = await P.settle(p, coin, tf, moment), s = await P.snap(p), where = `${tag} ${coin} ${tf} ${iso(s.moment)}`;
  if (late) { checks++; report(where, { what: "the chart came to rest", expected: "within 20 s", got: late }); if (!s.ov || s.coin !== coin || s.tf !== tf) return s; }
  if (s.moment == null) return s; // no replay there (the caller says so): nothing of the past to compare with
  const r = cmp(s, await D.at(coin, s.moment), { lowerLen: lower });
  checks += r.checks; cover[tf] = (cover[tf] || 0) + 1; for (const o of r.out) report(where, o);
  define(where, s, await D.at(coin, s.moment));
  return s;
}
const at = (coin, tf, y, m, d, minute) => [coin, tf, P.berlinMidnight(y, m - 1, d), minute];
// The days that break clocks and candles. The minute is counted from Berlin midnight.
const EDGES = [
  ["leap day", at("BTC", "15m", 2024, 2, 29, 1200)], ["day after the leap day", at("ETH", "1d", 2024, 3, 1, 120)],
  ["US clocks changed, Europe not", at("BTC", "5m", 2026, 3, 16, 900)], ["the US change itself", at("SOL", "15m", 2026, 3, 9, 720)],
  ["Europe's change", at("ETH", "15m", 2026, 3, 29, 780)], ["Europe back, US not", at("XRP", "5m", 2025, 10, 28, 1080)],
  ["week turn", at("BTC", "1h", 2026, 6, 15, 180)], ["month turn, midnight UTC", at("ADA", "4h", 2026, 9, 1, 120)],
  ["year turn", at("LTC", "15m", 2025, 1, 1, 180)], ["midnight Berlin", at("BTC", "5m", 2026, 7, 8, 5)],
  ["midnight UTC", at("BTC", "15m", 2026, 7, 8, 120)], ["the 4H turn", at("ETH", "5m", 2026, 7, 8, 600)],
];
const ODD = [["quiet minutes", at("XRP", "1m", 2023, 2, 25, 330)], ["a quiet 15m", at("XRP", "15m", 2023, 4, 30, 332)], ["late in the UTC day", at("ETH", "1m", 2026, 10, 7, 90)], ["inside a 4H candle", at("DOGE", "4h", 2024, 3, 4, 428)], ["futures market", at("GOLD", "15m", 2026, 9, 16, 905)]];

const SPOIL = {
  candle: (s) => { s.bars.at(-3)[2] *= 1.001; }, volume: (s) => { s.bars.at(-3)[5] *= 1.01; },
  "swing label": (s) => { s.ov.swings.labels.at(-2).text = "XX"; }, "swing price": (s) => { s.ov.swings.labels.at(-2).y *= 1.0001; }, "swing gone": (s) => { s.ov.swings.labels.splice(-2, 1); }, "live leg": (s) => { s.ov.swings.live.y2 *= 1.0001; },
  "internal structure": (s) => { s.ov.overlay.at(-2).y2 *= 1.0001; }, "break kind": (s) => { const b = s.ov.breaks.at(-1); b.isChoch = !b.isChoch; }, "break gone": (s) => { s.ov.breaks.pop(); }, ema: (s) => { s.ov.ema.at(-1).fast *= 1.00001; },
  "session line": (s) => { s.ov.sessions.lines[0].t2 += 9e5; }, "session box": (s) => { s.ov.sessions.boxes[0].top *= 1.0001; }, "session gone": (s) => { s.ov.sessions.lines.splice(0, 1); }, level: (s) => { s.ov.levels[0].y *= 1.0001; }, "level gone": (s) => { s.ov.levels.pop(); },
  equal: (s) => { s.ov.equal[0].t2 += 9e5; }, "equal gone": (s) => { s.ov.equal.pop(); }, "liquidity taken": (s) => { const l = s.lq.levels.at(-3); l.dashed = !l.dashed; }, "liquidity volume": (s) => { s.lq.labels.at(-3).text = "9.999M"; }, "liquidity gone": (s) => { s.lq.levels.splice(-3, 1); },
  "higher liquidity": (s) => { s.liqHtf.pop(); }, gap: (s) => { s.fvgs[0].top *= 1.0001; }, "gap gone": (s) => { s.fvgs.pop(); }, table: (s) => { s.table[2][2] = s.table[2][2] === "▲" ? "▼" : "▲"; }, "kill zone": (s) => { s.table.at(-1)[1] = "Nowhere"; }, "not drawn": (s) => { s.base = s.base.filter((i) => i.text !== "PDH"); },
};
// The same proof for the definitions.
const BOOK = {
  "swing off its candle": (s) => { s.ov.swings.labels.at(-2).y *= 1.0001; }, "swing word": (s) => { const l = s.ov.swings.labels.at(-2); l.text = l.isHigh ? (l.text === "LH" ? "HH" : "LH") : l.text === "HL" ? "LL" : "HL"; },
  "CHoCH with the trend": (s) => { const b = s.ov.breaks; for (let i = 1; i < b.length; i++) b[i].isChoch = !b[i].isChoch; }, "break without a close": (s, h) => { s.ov.breaks.at(-1).t2 -= 9e5; }, "break of no swing": (s) => { s.ov.breaks.at(-1).y *= 1.0001; },
  "gap edge": (s) => { s.fvgs[0].top *= 1.0001; }, "gap elsewhere": (s) => { s.fvgs[0].from -= 36e5; }, "gap closed through": (s, h) => { const g = s.fvgs[0], tf = { "FVG (15min)": "15m", "FVG (1H)": "1h", "FVG (4H)": "4h", "FVG (D)": "1d" }[g.name], b = h[tf], i = b.findIndex((c) => c[0] === g.from), bull = b[i + 2][3] > b[i][2]; h[tf] = b.concat([[b.at(-1)[0] + 1, 0, 0, 0, bull ? g.bottom * 0.99 : g.top * 1.01, 0]]); },
  "liquidity off its candle": (s) => { s.lq.levels.at(-3).y *= 1.0001; }, "higher liquidity traded through": (s, h) => { const l = s.liqHtf[0], tf = { "Liq (15min)": "15m", "Liq (1H)": "1h", "Liq (4H)": "4h" }[l.name]; h[tf] = h[tf].concat([[h[tf].at(-1)[0] + 1, l.price, l.price * 1.01, l.price * 0.99, l.price, 0]]); },
  "equal off its candle": (s) => { s.ov.equal.at(-1).y2 *= 1.0001; }, "equal far apart": (s) => { s.ov.equal.at(-1).y1 *= 1.05; },
  "P4H": (s) => { s.ov.levels.find((l) => l.text === "P4HH").y *= 1.0001; }, "PD": (s) => { s.ov.levels.find((l) => l.text === "PDL").y *= 1.0001; }, "session extreme": (s) => { s.ov.sessions.boxes[0].top *= 1.0001; },
};
async function spoil(p, which) {
  const [c, tf, d, m] = at("BTC", "15m", 2026, 10, 8, 1005); await p.goto(base + P.replayPath(c, tf, d, m)); await P.settle(p, c, tf);
  const s = await P.snap(p), h = await D.at(c, s.moment), clean = cmp(s, h, { lowerLen: lower }).out.length; let missed = 0;
  for (const k of Object.keys(SPOIL)) { if (which !== true && which !== "all" && which !== k) continue; const x = JSON.parse(JSON.stringify(s)); let n; try { SPOIL[k](x); n = cmp(x, h, { lowerLen: lower }).out.length - clean; } catch (e) { n = "nothing to spoil on this day: " + e.message; } if (!(n > 0)) missed++; console.log(`spoiled ${k}: ${n > 0 ? "caught, " + n + " more mismatches" : "MISSED " + n}`); }
  const book = defs(s, h).out.length;
  for (const k of Object.keys(BOOK)) { if (which !== true && which !== "all" && which !== k) continue; const x = JSON.parse(JSON.stringify(s)), y = { ...h }; let n; try { BOOK[k](x, y); n = defs(x, y).out.length - book; } catch (e) { n = "nothing to spoil on this day: " + e.message; } if (!(n > 0)) missed++; console.log(`spoiled definition ${k}: ${n > 0 ? "caught, " + n + " more" : "MISSED " + n}`); }
  console.log(`TOTAL ${Object.keys(SPOIL).length + Object.keys(BOOK).length} spoils, ${missed} missed`); return missed;
}

(async () => {
  const b = await P.open(), p = await b.page(); let code = 0;
  p.on("pageerror", (e) => report("page", { what: "script error", expected: "none", got: e.message }));
  try {
    if (arg("spoil", false)) { code = (await spoil(p, arg("spoil"))) ? 1 : 0; return; }
    const go = async (tag, [coin, tf, day, minute]) => { await p.goto(base + P.replayPath(coin, tf, day, minute)); return hold(p, tag, coin, tf, day + minute * 6e4); };
    for (const [tag, a] of aligned ? EDGES : EDGES.concat(ODD)) await go(tag, a);
    // 1. random days
    for (let i = 0; i < days; i++) {
      const t = new Date(Date.UTC(2022, 0, 1) + rnd() * (Date.now() - 3 * 864e5 - Date.UTC(2022, 0, 1))), day = P.berlinMidnight(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
      await go("random day", [pick(COINS), TFS[i % 7], day, aligned ? 60 * (1 + Math.floor(rnd() * 22)) : 1 + Math.floor(rnd() * 1437)]);
      if (i % 5 === 2) { await p.waitForTimeout(300); const r = await pixels(p).catch((e) => ({ out: [{ what: "picture read " + e.message, min: 255 }] })); for (const o of r.out) { checks++; if (o.min > 215) report("on the screen", { what: "nothing drawn at " + o.what, expected: "a line", got: "brightness " + Math.round(o.min) }); } }
    }
    // 2. one moment, many ways
    const press = (sel) => p.click(sel);
    for (let k = 0; k < 2; k++) {
      const coin = pick(COINS), tf = ["15m", "5m"][k], t = new Date(Date.UTC(2023, 0, 1) + rnd() * 3.8 * 365 * 864e5), day = P.berlinMidnight(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()), T = day + 60 * (6 + Math.floor(rnd() * 12)) * 6e4, step = E.TF[tf];
      const from = T - 12 * step; let s = await go("start", [coin, tf, day, (from - day) / 6e4]);
      for (let i = 0; i < 12; i++) { await press("#rpStep"); if (i % 4 === 3) { await p.waitForTimeout(120); await hold(p, `step ${i + 1}`, coin, tf); } }
      const same = (tag, x) => { checks++; if (x.moment !== s.moment || drawn(x) !== first) { let a = "", c = ""; for (const q of ["swings", "overlay", "breaks", "levels", "sessions"]) if (JSON.stringify(x.ov?.[q])?.slice(-900) !== JSON.stringify(s.ov?.[q])?.slice(-900)) a += q + " "; if (JSON.stringify(x.table) !== JSON.stringify(s.table)) c = "table " + x.table.map((r) => r.slice(1).join("")).join(" ") + " was " + s.table.map((r) => r.slice(1).join("")).join(" "); report(`${coin} ${tf} ${iso(s.moment)}`, { what: "same moment by " + tag, expected: "the same drawings", got: `other ones at ${iso(x.moment)}: ${a}${c}` }); } };
      s = await hold(p, "stepped to", coin, tf); const first = drawn(s), M = s.moment;
      same("address", await go("address", [coin, tf, day, (M - day) / 6e4]));
      for (let i = 0; i < 5; i++) await press("#rpStep"); await p.waitForTimeout(150); for (let i = 0; i < 5; i++) await press("#rpBack"); await p.waitForTimeout(250); let x = await hold(p, "5 on and 5 back", coin, tf);
      if (x.moment === M) same("steps back", x); // a quiet block is stepped over in one step, so the way back may stand elsewhere
      await p.evaluate((ms) => ChartView.chart.replay.startAt(ms), M - 150 * step); await p.waitForTimeout(400); await hold(p, "jump back", coin, tf); await p.evaluate((ms) => ChartView.chart.replay.startAt(ms), M); await p.waitForTimeout(1200); same("a jump", await hold(p, "jump on again", coin, tf, M));
      for (const q of ["1h", "1d", "1m", "4h"]) { await press(`#cvTfs [data-tf="${q}"]`); await p.waitForTimeout(40 + rnd() * 120); } await hold(p, "after fast switches", coin, "4h", M);
      await press(`#cvTfs [data-tf="${tf}"]`); same("timeframe switches", await hold(p, "switched home", coin, tf, M));
      await p.evaluate(() => ChartView.chart.replay.play(20)); await p.waitForTimeout(1500); await p.evaluate(() => ChartView.chart.replay.pause()); await p.waitForTimeout(300); await hold(p, "played", coin, tf);
    }
    // 2b. the same chart opened its other ways: the Replay button of the live chart, and far in the past
    for (const [coin, tf] of [["BTC", "15m"], ["SOL", "1h"]]) {
      await p.goto(base + `/chart/${coin}/${tf}`); await P.settle(p, coin, tf); await p.waitForTimeout(1200); await p.locator("button", { hasText: "Replay" }).first().click(); await p.waitForTimeout(300); await p.mouse.click(420 + rnd() * 250, 420); await p.waitForTimeout(700);
      let s = await hold(p, "Replay button", coin, tf); checks++; if (!s.moment) { report(`Replay button ${coin} ${tf}`, { what: "a replay starts", expected: "a moment", got: "none" }); continue; }
      for (let i = 0; i < 4; i++) await p.evaluate(() => ChartView.chart.replay.step()); await p.waitForTimeout(300); s = await hold(p, "Replay button, 4 steps", coin, tf); await press('#cvTfs [data-tf="5m"]'); await p.waitForTimeout(200); await hold(p, "Replay button, on 5m", coin, "5m", s.moment);
    }
    for (const [coin, tf, y, m, d, minute] of [["ETH", "5m", 2017, 6, 21, 1200], ["XRP", "4h", 2018, 1, 8, 600], ["BTC", "15m", 2014, 3, 12, 900]]) await go("far in the past", at(coin, tf, y, m, d, minute));
    // 3. the live chart: the closed minutes the desk stores with the chart's own open candle on top
    if (!arg("no-live", false)) for (const [coin, tf] of [["BTC", "15m"], ["ETH", "5m"], ["SOL", "1h"]]) {
      await p.goto(base + `/chart/${coin}/${tf}`); await P.settle(p, coin, tf); await p.waitForTimeout(3500); const s = await P.snap(p), where = `live ${coin} ${tf} ${iso(s.now)}`;
      checks++; if (s.now - s.bars.at(-1)[0] > E.TF[tf] * 2 + 6e4) report(where, { what: "live candle", expected: "the open one", got: iso(s.bars.at(-1)[0]) });
      const r = cmp(s, await liveTruth(base, s), { lowerLen: lower, moment: s.now }); checks += r.checks; cover["live " + tf] = 1;
      // ACCEPTED live: the table and the higher candles come from the server a few seconds apart from the ticking candle.
      for (const o of r.out.filter((o) => !/^table|^higher (candle|volume)|^volume/.test(o.what))) report(where, o);
      const M = E.blockStart(s.bars.at(-1)[0], tf), day = P.berlinMidnight(...((d) => [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()])(new Date(M)));
      if (M > day) await go("replay near the present", [coin, tf, day, (M - day) / 6e4]);
    }
  } catch (e) { checks++; report("check.js", { what: "stopped", expected: "a whole run", got: e.stack.slice(0, 900) }); }
  finally {
    await b.browser.close();
    if (!arg("spoil", false)) { console.log("moments by timeframe " + JSON.stringify(cover) + `, ${Math.round((Date.now() - t0) / 1000)} s`); for (const [k, n] of [...kinds].sort((a, b) => b[1] - a[1])) console.log(`  ${n} x ${k}`); console.log("against the published definitions, on purpose in the trader's script or the platform, not counted as wrong:"); for (const [k, [a, n]] of notes) console.log(`  ${k}: ${a} of ${n}`); console.log(`TOTAL ${checks} checks, ${wrong} wrong`); code = wrong ? 1 : 0; }
    process.exitCode = code;
  }
})();

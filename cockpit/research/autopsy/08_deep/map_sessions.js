// The deep research, stage 1 (00_rules.md, "The deep research"): the map of the session, day and overnight references, read
// from the window rows of engine/session-edge2.js (session-edge2/v6 and v7-gap). One compact row per take (a window that
// reached its reference's high or low), with the turn, the trades the engine played and the excursions, for the four years
// 2022-04-25 to 2026-04-25. No decision is made here. Streams the rows files line by line.
//   node cockpit/research/autopsy/08_deep/map_sessions.js COIN   -> %LOCALAPPDATA%/nexus-cockpit/research/deep/mapS-<coin>.f32 + .json
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), readline = require("readline");
const E2 = require("../../../engine/session-edge2.js");

const MIN = 60000, DAY = 864e5, WEEK = 7 * DAY;
const Y0 = Date.UTC(2022, 3, 25), Y4 = Date.UTC(2026, 3, 25); // the four years, Monday 2022-04-25 to 2026-04-25
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit");
const ROWS = [path.join(LOCAL, "nexus-cockpit", "research", "session-edge2", "v6"), path.join(LOCAL, "nexus-cockpit", "research", "session-edge2", "v7-gap")];
const OUT = process.env.DEEP_OUT || path.join(LOCAL, "nexus-cockpit", "research", "deep");
const PAIRS = E2.PAIRS.map((q) => q.key);
const BEFORE = { neither: 0, high: 1, low: 2, both: 3 }, DURING = { nothing: 0, reversal: 1, continuation: 2, both: 3 };
const TRIG = ["c5", "c15"], KINDS = ["rev", "cont"], STOPS = ["sweep", "zone", "swing"], TGS = ["R1.5", "R2", "level"];
const COLS = ["pair", "start", "week", "holdout", "weekday", "first", "during", "before", "refDuring", "touchMin", "backMin", "refRangePct", "lv", "sweepExt", "depthRange", "favPct", "advPct", "favRange", "advRange", "favR", "advR", "oppKz", "oppDay", "takesPD", "takesP4", "takesEq", "shadowFirst", "shadow", "c5intMin", "c15intMin"];
for (const k of KINDS) for (const c of TRIG) {
  COLS.push(`${k}_${c}_T`, `${k}_${c}_choch`, `${k}_${c}_ext`, `${k}_${c}_clearPath`, `${k}_${c}_zone`);
  for (const s of STOPS) for (const t of TGS) COLS.push(`${k}_${c}_${s}_${t.replace(".", "")}`, `${k}_${c}_${s}_${t.replace(".", "")}_fill`, `${k}_${c}_${s}_${t.replace(".", "")}_exit`);
  for (const t of TGS) COLS.push(`${k}_${c}_mid_sweep_${t.replace(".", "")}`);
}
const CI = Object.fromEntries(COLS.map((c, i) => [c, i]));
const nn = (v) => (v == null || Number.isNaN(v) ? NaN : +v);
const b01 = (v) => (v == null ? NaN : v ? 1 : 0);

async function run(coin) {
  fs.mkdirSync(OUT, { recursive: true });
  const rows = [];
  let windows = 0, takes = 0;
  for (const dir of ROWS) {
    const file = path.join(dir, `rows-${coin}.jsonl`);
    if (!fs.existsSync(file)) continue;
    const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line) continue;
      const s = line.indexOf('"start":'), st = +line.slice(s + 8, line.indexOf(",", s));
      if (!(st >= Y0 && st < Y4)) continue;
      const pr = line.indexOf('"pair":"'), pk = line.slice(pr + 8, line.indexOf('"', pr + 8));
      const pi = PAIRS.indexOf(pk);
      if (pi < 0) continue; // a pair the engine no longer has (the early takes)
      windows++;
      const x = JSON.parse(line);
      if (!x.first) continue; // no take
      takes++;
      const row = new Float32Array(COLS.length).fill(NaN);
      const put = (c, v) => { row[CI[c]] = nn(v); };
      const week = Math.floor((st - Y0) / WEEK), lv = x.first === 1 ? x.H : x.L, range = x.H - x.L;
      put("pair", pi); put("start", (st - Y0) / MIN); put("week", week); put("holdout", week % 4 === 3 ? 1 : 0); put("weekday", x.weekday);
      put("first", x.first); put("during", DURING[x.during]); put("before", BEFORE[x.before]); put("refDuring", x.refDuring == null ? NaN : DURING[x.refDuring]);
      put("touchMin", x.touchAt ? (x.touchAt - st) / MIN : NaN); put("backMin", x.backAt ? (x.backAt - st) / MIN : NaN);
      put("refRangePct", x.H > 0 ? (100 * range) / x.open : NaN); put("lv", lv); put("sweepExt", x.sweepExt);
      put("depthRange", Number.isFinite(x.sweepExt) && range > 0 ? Math.abs(x.sweepExt - lv) / range : NaN);
      put("favPct", x.favPct); put("advPct", x.advPct);
      put("favRange", range > 0 && x.favPct != null ? ((x.favPct / 100) * lv) / range : NaN); put("advRange", range > 0 && x.advPct != null ? ((x.advPct / 100) * lv) / range : NaN);
      put("favR", x.favR); put("advR", x.advR); put("oppKz", b01(x.oppKz)); put("oppDay", b01(x.oppDay));
      put("takesPD", b01(x.takesPD)); put("takesP4", b01(x.takesP4)); put("takesEq", b01(x.takesEq));
      put("shadowFirst", x.shadowFirst); put("shadow", x.shadow == null ? NaN : DURING[x.shadow]);
      put("c5intMin", x.c5int ? x.c5int.min : NaN); put("c15intMin", x.c15int ? x.c15int.min : NaN);
      for (const k of KINDS) {
        const kk = x.k && x.k[k];
        if (!kk || !kk.T) continue;
        for (const c of TRIG) {
          const T = kk.T[c];
          if (!T) continue;
          const f = (kk.f && kk.f[c]) || {};
          put(`${k}_${c}_T`, (T - st) / MIN); put(`${k}_${c}_choch`, b01(f.choch)); put(`${k}_${c}_ext`, f.ext); put(`${k}_${c}_clearPath`, b01(f.clearPath)); put(`${k}_${c}_zone`, b01(f.zone));
          for (const s of STOPS) for (const t of TGS) {
            const v = kk.res && kk.res[`${c}|close|${s}|${t}`];
            if (!v) continue;
            const nm = `${k}_${c}_${s}_${t.replace(".", "")}`;
            put(nm, v[0]); put(nm + "_fill", v[1]); put(nm + "_exit", v[2]);
          }
          for (const t of TGS) { const v = kk.res && kk.res[`${c}|mid|sweep|${t}`]; if (v) put(`${k}_${c}_mid_sweep_${t.replace(".", "")}`, v[0]); }
        }
      }
      rows.push(row);
    }
  }
  const all = new Float32Array(rows.length * COLS.length);
  rows.forEach((r, i) => all.set(r, i * COLS.length));
  fs.writeFileSync(path.join(OUT, `mapS-${coin}.f32`), Buffer.from(all.buffer, all.byteOffset, all.byteLength));
  fs.writeFileSync(path.join(OUT, `mapS-${coin}.json`), JSON.stringify({ coin, n: rows.length, windows, takes, cols: COLS, pairs: PAIRS, from: Y0, to: Y4, builtAt: new Date().toISOString() }));
  return { windows, takes };
}

if (require.main === module) {
  const coin = process.argv[2], t0 = Date.now();
  run(coin).then((r) => console.log(coin, JSON.stringify(r), Math.round((Date.now() - t0) / 1000) + " s"));
}
module.exports = { run, COLS, PAIRS, Y0, Y4 };

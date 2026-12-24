"use strict";
// The flashlight (web/chart-light.js) under stress, on a training desk: random moments of its school days, every timeframe and width, and on
// each chart one light after the other on everything Nexus drew there. Each light is held against the chart's own scales and against its pixels:
// the thing named stands in full light, the rest is dark, the numbers told are the candle's, no tag lies on anything, the view stays wide.
//   node cockpit/tools/light-stress.js --base http://localhost:1193 --days <that desk's playground folder> [--charts 60] [--seed 1] [--spoil]
//   --spoil  moves each light 30 px aside: every check of the pixels has to fail
//   --moving the real glide on a few charts: the longest time between two frames
// It writes where the page is to that desk, so never on 1111.
const fs = require("node:fs"), path = require("node:path"), { chromium } = require("@playwright/test");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : (process.argv[i + 1] || "--").startsWith("--") ? true : process.argv[i + 1]; };
const base = arg("base", "http://localhost:1193"), home = arg("days", ""), charts = +arg("charts", 60), spoil = !!arg("spoil", false), moving = !!arg("moving", false);
if (/:1111\b/.test(base)) throw new Error("Never on 1111: that is his chart.");
let seed = +arg("seed", 1) * 7919; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pick = (a) => a[Math.floor(rnd() * a.length)];
const days = JSON.parse(fs.readFileSync(path.join(home, "light-days.json"), "utf8")); // [{ id, start }]: the school days (lab/light_days.py)
const TFS = ["5m", "15m", "1h", "4h"], SIZES = [[1440, 900], [1707, 735], [1024, 768], [390, 844]];

// in the page: everything on this chart that can be lit, and one light looked at
async function look([seedIn, spoilt]) {
  const c = ChartView.chart, light = c.light, ov = c.state.overlay, b = c.bars, el = document.getElementById("cvChart"), out = []; let s = seedIn; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }, some = (l) => l[Math.floor(r() * l.length)], seen = b.slice(-120);
  const at = some(seen).time, one = some(seen), sets = [
    [{ on: "candle" }], [{ on: "candle", t: at }], [{ on: "candle", back: 1 }, { on: "candle", back: 2 }, { on: "candle", back: 3 }], [{ on: "candle", t: b.at(-12).time, to: b.at(-5).time }],
    [{ on: "candle", t: at, part: "body" }], [{ on: "candle", t: at, part: "upper wick" }], [{ on: "candle", t: at, part: "low" }], [{ on: "volume", t: at }], [{ on: "ema", which: "both" }], [{ on: "ema", which: "fast" }, { on: "ema", which: "slow" }],
    [{ on: "break" }], [{ on: "swing" }, { on: "leg" }], [{ on: "inner" }], [{ on: "inner" }, { on: "swing" }], [{ on: "equal" }], [{ on: "session" }], [{ on: "session", name: "Asia" }, { on: "session", name: "London" }], [{ on: "sweep", p: (one.high + Math.max(one.open, one.close)) / 2, t: one.time }],
    ov.levels.map((x) => ({ on: "level", name: x.text })).slice(0, 6), [{ on: "table", tf: "4H", col: "Swing" }, { on: "table", tf: "1H" }], [{ on: "price", p: one.close }], [{ on: "box", t: b.at(-30).time, to: b.at(-20).time, hi: one.high, lo: one.low }], [{ on: "candle", t: b.at(-150) ? b.at(-150).time : at }],
  ];
  const span = () => { const v = c.chart.timeScale().getVisibleLogicalRange(); return v.to - v.from; }, first = span(), W = () => el.clientWidth - c.priceScaleWidth(), H = () => c.mainPaneHeight();
  const over = (p, q) => Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) > 0.5 && Math.min(p.y2, q.y2) - Math.max(p.y1, q.y1) > 0.5, rect = (e) => { if (!e || !e.offsetWidth) return null; const p = e.getBoundingClientRect(), q = el.getBoundingClientRect(); return { x1: p.left - q.left, x2: p.right - q.left, y1: p.top - q.top, y2: p.bottom - q.top }; };
  const fault = (on, why) => out.push(`${on}: ${why}`); let lights = 0, tags = 0, bare = 0, missing = 0, named = 0, crossed = 0;
  const words = document.createElement("div"); words.className = "play-say on"; document.getElementById("cvChart").appendChild(words); // words of every length, as the desk says them
  for (const on of sets) {
    if (!on.length) continue; words.textContent = "what this step says ".repeat(1 + Math.floor(r() * 7)); const told = await light.show({ on, clear: words.getBoundingClientRect() }), what = on.map((g) => [g.on, g.part || g.name || g.which || ""].join(" ").trim()).join(" + ");
    if (told.length !== on.length) fault(what, "not every thing was answered"); missing += told.filter((x) => x.missing).length; const stands = told.filter((x) => !x.missing); if (!stands.length) continue; lights += stands.length;
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const cv = document.querySelector(".cv-light"); if (!cv) { fault(what, "no light on the page"); continue; } const g = cv.getContext("2d"), d = cv.width / el.clientWidth, dark = (x, y) => g.getImageData(Math.round(x * d), Math.round(y * d), 1, 1).data[3] / 255, move = spoilt ? 30 : 0, inside = (x, y) => x > 2 && x < W() - 2 && y > 2 && y < H() - 2;
    const T = light.tags, boxes = T.flatMap((x) => [x.at, x.loupe]).filter(Boolean), table = rect(document.getElementById("cvTable")), legend = rect(document.getElementById("cvLegend")), said = rect(words), under = (x, y) => (x > said.x1 && x < said.x2 && y > said.y1 && y < said.y2) || boxes.some((q) => x > q.x1 - 2 && x < q.x2 + 2 && y > q.y1 - 2 && y < q.y2 + 2) || (table && x > table.x1 - 2 && x < table.x2 + 2 && y > table.y1 && y < table.y2);
    // the thing itself, found again by the library's own scales
    on.forEach((q, i) => {
      const f = told[i]; if (f.missing) return; const pts = [], y = (p) => c.series.priceToCoordinate(p), x = (t) => c.chart.timeScale().timeToCoordinate(Math.floor(t / 1000));
      if (q.on === "candle" && !q.part && !q.to) { const k = b.find((z) => z.time === f.t); if (!k || k.high !== f.high || k.low !== f.low || k.open !== f.open || k.close !== f.close) fault(what, "the numbers are not the candle's"); pts.push([x(f.t), y(f.high)], [x(f.t), y(f.low)], [x(f.t), y((f.high + f.low) / 2)]); }
      if (q.part) { const k = b.find((z) => z.time === f.t); pts.push([x(k.time), y(q.part === "low" ? k.low : q.part === "body" ? (k.open + k.close) / 2 : (k.high + Math.max(k.open, k.close)) / 2)]); }
      if (q.on === "level") pts.push([x(b.at(-1).time), y(f.price)]);
      if (q.on === "break" || q.on === "swing" || q.on === "inner") pts.push([x(f.t), y(f.price)]);
      if (q.on === "session") pts.push([x(f.t) + 3, y((f.high + f.low) / 2)]);
      if (q.on === "ema") pts.push([x(b.at(-1).time), y(q.which === "slow" ? f.slow : f.fast)]);
      if (q.on === "volume") { const k = b.find((z) => z.time === f.t); if (k.volume !== f.volume) fault(what, "the volume is not the candle's"); pts.push([x(k.time), H() - 2.5]); }
      if (q.on === "sweep") pts.push([x(f.t), y(f.level)]);
      for (const [px, py] of pts) if (px != null && py != null && inside(px + move, py) && !under(px + move, py) && dark(px + move, py) > 0.06 && !(T[i] || {}).marked) { const e = g.getImageData(Math.round((px + move) * d), Math.round(py * d), 1, 1).data; if (!(e[2] > e[1] + 20)) fault(what, `not in the light at ${Math.round(px)}, ${Math.round(py)}`); } // violet there: the line's own marker
    });
    // the rest is dark: 40 points, those near a lit thing or a tag left out
    const lit = T.map((x) => x.lit).filter(Boolean); let clear = 0; for (let k = 0; k < 40; k++) { const px = r() * W(), py = r() * H(); if (!inside(px, py) || under(px, py) || lit.some((q) => px > q.x1 - 34 && px < q.x2 + 34 && py > q.y1 - 34 && py < q.y2 + 34)) continue; const e = dark(px, py); if (e < 0.3) clear++; } if (clear > 1) fault(what, `${clear} of 40 places beside it are lit too`); // one may be a tag's line
    // the frame of a swing point holds the whole name that stands there, never cuts it
    on.forEach((q, i) => { const f = told[i], z = T.length === on.length && T[i].lit; if (!z || f.missing || !["swing", "inner"].includes(q.on)) return; const px = c.chart.timeScale().timeToCoordinate(Math.floor(f.t / 1000)); for (const n of c.layer.labelLayout) if (/^(HH|LH|HL|LL|High|Low)( |$)/.test(n.text) && n.left <= px && n.right >= px && over(z, { x1: n.left, x2: n.right, y1: n.top, y2: n.bottom }) && (n.left < z.x1 - 1 || n.right > z.x2 + 1)) fault(what, `the frame cuts ${n.text}`); });
    // a leg runs from corner to corner: the empty corners of its box may lie on the words, the line may not
    const crosses = (z, f) => Array.from({ length: 101 }, (_, k) => k / 100).some((k) => { const px = z.x1 + 9 + k * (z.x2 - z.x1 - 18), py = f.from < f.to ? z.y2 - 9 - k * (z.y2 - z.y1 - 18) : z.y1 + 9 + k * (z.y2 - z.y1 - 18); return over({ x1: px - 9, x2: px + 9, y1: py - 9, y2: py + 9 }, said); });
    // the words never cover what they speak of. A volume bar stands at the very foot, a thing taller than most of the chart shows above them
    on.forEach((q, i) => { const z = (T.find((x) => x.lit) || {}).lit && T.length === on.length && T[i].lit; if (z && !["volume", "table", "price"].includes(q.on) && z.y2 - z.y1 < H() * 0.7 && over(z, said) && (q.on !== "leg" || crosses(z, told[i]))) fault(what, "the words lie on it"); });
    // a pointer runs through no name of Nexus, but for the one that stands in its own light
    T.forEach((x) => { if (!x.lead) return; const [p, q] = x.lead; for (const n of c.layer.labelLayout) { const m = { x1: n.left + 1, x2: n.right - 1, y1: n.top + 1, y2: n.bottom - 1 }; if (x.lit && over(m, x.lit)) continue; if (Array.from({ length: 201 }, (_, k) => k / 200).some((k) => { const a = p.x + k * (q.x - p.x), b = p.y + k * (q.y - p.y); return a > m.x1 && a < m.x2 && b > m.y1 && b < m.y2; })) { crossed++; if (spoilt) fault(what, "a pointer through a name"); } } });
    T.forEach((x, i) => {
      for (const q of [x.at, x.loupe]) {
        if (!q) continue; if (q.x1 < 0 || q.y1 < 0 || q.x2 > W() + 0.5 || q.y2 > H() + 0.5) fault(what, "a tag leaves the chart"); for (const z of [table, legend, said]) if (z && over(q, z)) fault(what, "a tag lies on the table, the legend or the words");
        for (const z of lit) if (over(q, z)) fault(what, "a tag lies on a lit thing"); if (c.layer.labelLayout.some((n) => n.right > 0 && n.left < W() && over(q, { x1: n.left, x2: n.right, y1: n.top, y2: n.bottom }))) named++; T.forEach((w, j) => { for (const z of [w.at, w.loupe]) if (z && (j > i || (j === i && z !== q)) && over(q, z)) fault(what, "two tags on each other"); });
      }
      if (x.text) { tags++; if (!x.at) bare++; }
    });
    if (span() > Math.max(first * 2, 190) * 1.03) fault(what, `the view went from ${Math.round(first)} to ${Math.round(span())} candles`); // twice his view or 190 candles at the most
  }
  words.remove(); light.off(); for (let k = 0; k < 20 && document.querySelector(".cv-light"); k++) await new Promise((ok) => setTimeout(ok, 50)); if (document.querySelector(".cv-light")) fault("off", "the dark stays"); return { out, lights, tags, bare, missing, named, crossed };
}
async function glide() {
  const c = ChartView.chart, sets = [[{ on: "candle", back: 1 }], [{ on: "ema" }], [{ on: "leg" }, { on: "swing" }], [{ on: "session" }], [{ on: "candle", back: 40 }]], gaps = []; let was = 0, go = true; const tick = (t) => { if (was) gaps.push(t - was); was = t; if (go) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  for (const on of sets) await c.light.show({ on }); go = false; c.light.off(); gaps.sort((a, b) => a - b); return { frames: gaps.length, middle: gaps[gaps.length >> 1], worst: gaps.at(-1), slow: gaps.filter((x) => x > 34).length };
}
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true }), t0 = Date.now(), all = { charts: 0, lights: 0, tags: 0, bare: 0, missing: 0, named: 0, crossed: 0 }, faults = [], jobs = Array.from({ length: moving ? Math.min(charts, 6) : charts }, (_, i) => ({ day: pick(days), tf: TFS[i % 4], size: SIZES[Math.floor(i / 4) % 4], minute: 5 * Math.floor(rnd() * 288), seed: Math.floor(rnd() * 1e6), i }));
  const one = async () => {
    const ctx = await browser.newContext({ reducedMotion: moving ? "no-preference" : "reduce" }), page = await ctx.newPage(); page.on("pageerror", (e) => { console.log(`An error in the page: ${e.message}`); process.exit(2); });
    for (let j; (j = jobs.shift()); ) {
      const where = `${j.day.id} ${j.tf} minute ${j.minute}, ${j.size[0]} wide, seed ${j.seed}`; await page.setViewportSize({ width: j.size[0], height: j.size[1] });
      await page.goto(`${base}/chart/BLIND/${j.tf}?play=1&b=${j.day.id}&d=${(j.day.start / 60000).toString(36)}&t=${Math.max(60, j.minute)}`);
      try { await page.waitForFunction((tf) => { const c = typeof ChartView !== "undefined" && ChartView.chart, t = document.getElementById("cvTable"); return c && c.light && c.replay.on && c.state.full === `BLIND|${tf}` && c.bars.length > 160 && window.NexusPlay && NexusPlay.loaded && t.getAttribute("aria-busy") === "false"; }, j.tf, { timeout: 20000 }); } catch (e) { faults.push(`${where}: the chart did not come`); continue; }
      if (moving) { const g = await page.evaluate(glide); console.log(`${where}: ${g.frames} frames, ${g.middle.toFixed(1)} ms each, the longest ${g.worst.toFixed(0)} ms, ${g.slow} over 34 ms`); if (g.worst > 120) faults.push(`${where}: a frame took ${g.worst.toFixed(0)} ms`); continue; }
      // only the height of the window changes (his picture, 24 Dec 2026): the light moves with the chart
      await page.evaluate(() => ChartView.chart.light.show({ on: [{ on: "candle", back: 4, tag: "" }, { on: "ema", tag: "" }] })); await page.setViewportSize({ width: j.size[0], height: j.size[1] - 110 }); await page.waitForTimeout(150);
      const off = await page.evaluate(() => { const c = ChartView.chart, b = c.bars.at(-5), l = c.light.tags[0]; return l && l.lit ? Math.max(Math.abs(l.lit.y1 - c.series.priceToCoordinate(b.high)), Math.abs(l.lit.y2 - c.series.priceToCoordinate(b.low))) : 999; });
      if (off > 1.5) faults.push(`${where}: the light stands ${Math.round(off)} px beside its candle after the height changed`); await page.setViewportSize({ width: j.size[0], height: j.size[1] }); await page.waitForTimeout(100);
      const got = await page.evaluate(look, [j.seed, spoil]); all.charts++; for (const k of ["lights", "tags", "bare", "missing", "named", "crossed"]) all[k] += got[k]; faults.push(...got.out.map((x) => `${where}: ${x}`));
    }
    await ctx.close();
  };
  await Promise.all(Array.from({ length: moving ? 1 : 4 }, one)); await browser.close();
  for (const f of faults.slice(0, 25)) console.log(f);
  console.log(`${all.charts} charts, ${all.lights} lights, ${all.tags} tags (${all.bare} found no room, ${all.named} on a name of Nexus, ${all.crossed} pointers through one), ${all.missing} things a chart did not show. ${faults.length} faults. ${Math.round((Date.now() - t0) / 1000)} s`);
  process.exit(spoil ? (faults.length ? 0 : 1) : faults.length ? 1 : 0);
})();

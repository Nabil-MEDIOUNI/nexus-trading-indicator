// The Chart tab's drawings: every Nexus drawing on its candle, and the drawing tools (the trader's 7 favorites, the weak
// magnet, templates, undo and redo, saved on the server per coin), positions and their settings.
const { test, expect, ALGO, installKraken, installSocket } = require("./fixtures");
const { partsOn, chartStart, openChart, at, bar } = require("./chart-helpers");
const path = require("path");

test.beforeEach(chartStart);

test.describe("drawings sit on their candles", () => {
  // The bug of 2026-10-03: the map's EMA / RSI points started 3 candles before the first candle, the library counted them as
  // slots of its time axis, and every drawing sat 3 candles to the left of its candle. The map here does exactly that.
  test("every candle and every Nexus drawing sits on its candle's slot", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.overlay && ChartView.chart.state.overlay.swings.labels.length > 0);
    const r = await page.evaluate(() => {
      const c = ChartView.chart, ts = c.chart.timeScale(), b = c.bars;
      let worst = 0;
      for (const bar of b) worst = Math.max(worst, Math.abs(c.xOf(bar.time) - ts.timeToCoordinate(Math.floor(bar.time / 1000))));
      let label = 0;
      for (const l of c.state.overlay.swings.labels) { const x = ts.timeToCoordinate(Math.floor(l.t / 1000)); if (x != null) label = Math.max(label, Math.abs(c.xOf(l.t) - x)); }
      return { slot0: ts.timeToIndex(Math.floor(b[0].time / 1000), false), worst, label };
    });
    expect(r.slot0).toBe(0); // the axis is the candles
    expect(r.worst).toBeLessThan(0.01);
    expect(r.label).toBeLessThan(0.01);
  });

  test("a level's line never runs through a BOS or a swing's name", async ({ page }) => {
    // 24 Dec 2026: the line of PDL struck through the word BOS, then an LH and an HL by a level lay on their candles
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, p = b.at(-1).close, y = c.series.priceToCoordinate(p), at = (d) => c.series.coordinateToPrice(y + d), t = b.at(-30).time, out = [];
      for (const [above, off] of [[true, -9], [false, 9], [true, -40]]) {
        c.layer.set([{ type: "line", t1: b.at(-60).time, t2: b.at(-1).time, p1: at(off), p2: at(off), color: "#000", width: 1, level: true }, { type: "label", t, p, text: "BOS", color: "#000", above, size: 9 }]);
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const l = c.layer.labelLayout[0], line = c.layer.levelLines[0].y; out.push({ through: line > l.top + 1 && line < l.bottom - 1, above: l.bottom < y, far: Math.round(Math.abs((l.top + l.bottom) / 2 - y)) < 26 });
      }
      return out;
    });
    expect(r).toEqual([{ through: false, above: true, far: true }, { through: false, above: false, far: true }, { through: false, above: true, far: true }]);
  });
  test("a session's dotted line never runs through the word of a break or a swing's name", async ({ page }) => {
    // 26 Dec 2026: a red ChoCH lay across the New York PM high, and the light on that high struck it through
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const own = c.layer.items.find((l) => l.session); if (!own) return "Nexus draws no session here";
      const sky = Math.min(...b.slice(-120).map((q) => c.yOfPrice(q.high))) - 40, price = (y) => c.series.coordinateToPrice(y), out = [];
      for (const word of [{ text: "ChoCH", from: b[n - 12].time, until: b[n - 5].time, offLines: true }, { text: "HH", swing: true }]) for (const off of [-6, -9, -12]) {
        const line = { ...own, t1: b[n - 60].time, t2: b[n - 1].time, p1: price(sky + off), p2: price(sky + off) };
        c.layer.set([line, { type: "label", t: b[n - 8].time, p: price(sky), color: "#000", size: 9, above: true, ...word }]); await two();
        const l = c.layer.labelLayout[0], y = c.yOfPrice(line.p1); out.push({ through: y > l.top + 1 && y < l.bottom - 1, near: Math.min(Math.abs(l.bottom - sky), Math.abs(l.top - sky)) < 26 });
      }
      return out;
    });
    expect(r).toEqual(Array(6).fill({ through: false, near: true }));
  });

  test("a swing's name another line cuts off from its candle points at it, and one beside its candle draws no line", async ({ page }) => {
    // 26 Dec 2026, chart 113 of the liquidity exam: HL stood 2 px under yesterday's low, 13 px from its own candle, and nothing said whose it was
    if (process.env.OLD_CHART) await page.route("**/nexus-chart.js*", (r) => r.fulfill({ path: process.env.OLD_CHART, contentType: "text/javascript" })); // the code of before must fail
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), b = c.state.bars.slice(-60), low = b.reduce((m, q) => (q.low < m.low ? q : m)), y = c.yOfPrice(low.low), out = [];
      const word = { type: "label", t: low.time, p: low.low, text: "HL", color: "#363a45", above: false, size: 9, swing: true };
      const at = (dy, o) => { const p = c.series.coordinateToPrice(y + dy); return { type: "line", t1: b[0].time, t2: b.at(-1).time, p1: p, p2: p, color: "#000", width: 1, ...o }; };
      for (const line of [null, at(9, { level: true }), at(9, { session: true, dash: "dotted" }), at(40, { level: true })]) {
        c.layer.set([]); await two(); c.layer.set(line ? [line, word] : [word]); await two(); const l = c.layer.labelLayout[0];
        out.push(l.points && { x: Math.abs(l.points.x2 - c.xOf(low.time)) < 1, y: Math.abs(l.points.y2 - y) < 1, crosses: l.points.y1 > y + 9 });
      }
      return out;
    });
    const own = { x: true, y: true, crosses: true }; expect(r).toEqual([null, own, own, null]);
  });

  test("a session box's dotted edge and side never run through the word of a break", async ({ page }) => {
    // 26 Dec 2026, chart 89 of the training: a BOS stood on the upper edge of the New York PM box while the session still ran
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const sky = Math.min(...b.slice(-120).map((q) => c.yOfPrice(q.high))) - 60, price = (y) => c.series.coordinateToPrice(y), out = [];
      const word = { type: "label", t: b[n - 8].time, p: price(sky), color: "#000", size: 9, above: true, text: "ChoCH", from: b[n - 12].time, until: b[n - 5].time, offLines: true };
      c.layer.set([word]); await two(); const w = c.layer.labelLayout[0], own = { l: w.left, r: w.right, t: w.top, b: w.bottom }, mid = (own.t + own.b) / 2, in3 = b.filter((q) => c.xOf(q.time) > own.l + 3 && c.xOf(q.time) < own.r - 3);
      const at = async (box, hit) => { c.layer.set([{ type: "box", fill: "rgba(0,0,0,0)", border: "#f80", dash: "dotted", ...box }, { ...word, p: word.p * (1 + out.length * 1e-12) }]); await two(); const l = c.layer.labelLayout.find((q) => q.text === "ChoCH"); out.push(hit(l)); };
      await at({ t1: b[n - 60].time, t2: b[n - 1].time, top: price(mid), bottom: price(sky + 40) }, (l) => mid > l.top + 1 && mid < l.bottom - 1);
      await at({ t1: b[n - 60].time, t2: b[n - 1].time, top: price(sky - 60), bottom: price(mid) }, (l) => mid > l.top + 1 && mid < l.bottom - 1);
      if (in3[0]) { const x = c.xOf(in3[0].time); await at({ t1: in3[0].time, t2: b[n - 1].time, top: price(sky - 60), bottom: price(sky + 40) }, (l) => x > l.left + 1 && x < l.right - 1); } else out.push("no candle under the word");
      return out;
    });
    expect(r).toEqual([false, false, false]);
  });
  test("a break's word steps a few pixels right when only that place is free, never past its line and never on a candle", async ({ page }) => {
    // 26 Dec 2026, chart 91 of the training: a ChoCH stood on the side of the New York PM box, and it only ever stepped to the left, in threes
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const sky = Math.min(...b.slice(-120).map((q) => c.yOfPrice(q.high))) - 60, price = (y) => c.series.coordinateToPrice(y);
      const word = { type: "label", t: b[n - 12].time, p: price(sky), color: "#000", size: 9, above: true, text: "ChoCH", from: b[n - 16].time, until: b[n - 3].time, offLines: true };
      c.layer.set([word]); await two(); const own = { ...c.layer.labelLayout[0] }, at = b.findIndex((q) => c.xOf(q.time) > own.left + 1.5), gap = c.xOf(b[at].time) - own.left;
      const sides = []; for (let i = at; i > at - 32; i -= 2) sides.push(b[i].time); // so close together that the word fits between no two of them
      c.layer.set([...sides.map((t) => ({ type: "box", fill: "rgba(0,0,0,0)", border: "#f80", dash: "dotted", t1: t, t2: b[0].time, top: price(-400), bottom: price(2000) })), { ...word, p: word.p * (1 + 1e-12) }]); await two();
      const l = c.layer.labelLayout.find((q) => q.text === "ChoCH"), end = c.xOf(word.until);
      return { reach: gap <= 9.5, free: sides.every((t) => { const x = c.xOf(t); return x <= l.left - 1.9 || x >= l.right + 1.9; }), inLine: l.right <= end + 2.5, candle: b.some((q) => { const x = c.xOf(q.time); return x > l.left && x < l.right && c.yOfPrice(q.high) < l.bottom && c.yOfPrice(q.low) > l.top; }) };
    });
    expect(r).toEqual({ reach: true, free: true, inLine: true, candle: false });
  });
  test("a break's word keeps two pixels off a level's line and off the dotted lines of a session", async ({ page }) => {
    // 26 Dec 2026: a BOS stood right under yesterday's high, its white edge rubbed on the line. The same night one rubbed on the PM box
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const sky = Math.min(...b.slice(-120).map((q) => c.yOfPrice(q.high))) - 60, price = (y) => c.series.coordinateToPrice(y), out = [];
      const word = { type: "label", t: b[n - 8].time, p: price(sky), color: "#000", size: 9, above: true, text: "BOS", from: b[n - 12].time, until: b[n - 5].time, offLines: true };
      c.layer.set([word]); await two(); const top = c.layer.labelLayout[0].top;
      for (const [k, kind] of [{ level: true }, { dash: "dotted", session: true }].entries()) for (const off of [1, 0, -1]) {
        const y = top + off; c.layer.set([{ type: "line", t1: b[n - 60].time, t2: b[n - 1].time, p1: price(y), p2: price(y), color: "#000", width: 1, ...kind }, { ...word, p: price(sky) + off * 1e-9 + k * 1e-8 }]); await two();
        const l = c.layer.labelLayout.find((q) => q.text === "BOS"); out.push(l.top - y >= 1.9 || y - l.bottom >= 1.9);
      }
      return out;
    });
    expect(r).toEqual([true, true, true, true, true, true]);
  });

  test("a swing's name clears the wicks beside it, and a level at the pane's foot shows no half name", async ({ page }) => {
    // 24 Dec 2026: the next candle's wick ran through the word High, and PDL stood cut in half at the foot
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), out = [], w = c.chart.timeScale().width();
      const inView = b.filter((k) => { const x = c.xOf(k.time); return x > 40 && x < w - 40; }), beside = (k, above) => { const n = b[b.indexOf(k) + 1]; const d = above ? c.yOfPrice(k.high) - c.yOfPrice(n.high) : c.yOfPrice(n.low) - c.yOfPrice(k.low); return d > 6 && d < 25; };
      for (const above of [true, false]) {
        const k = inView.slice(0, -1).find((q) => beside(q, above)); if (!k) { out.push("no such candle"); continue; }
        c.layer.set([{ type: "label", t: k.time, p: above ? k.high : k.low, text: "High", color: "#000", above, size: 9, swing: true }]); await two();
        const l = c.layer.labelLayout[0]; out.push(b.filter((q) => { const x = c.xOf(q.time); return x > l.left && x < l.right && c.yOfPrice(q.high) < l.bottom && c.yOfPrice(q.low) > l.top; }).length);
      }
      const H = c.mainPaneHeight(), level = async (y) => { const p = c.series.coordinateToPrice(y); c.layer.set([{ type: "label", t: b.at(-40).time, p, text: "PDL", color: "#000", side: "right", size: 10 }]); await two(); return c.layer.labelLayout.length; };
      return out.concat(await level(H - 2), await level(H - 30));
    });
    expect(r).toEqual([0, 0, 0, 1]);
  });

  test("the name of equal highs or lows clears the wick that runs past them", async ({ page }) => {
    // 24 Dec 2026: EQH lay on the wick of a candle between the two highs that went over them
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, w = c.chart.timeScale().width(), out = [];
      const two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), inView = b.filter((k) => { const x = c.xOf(k.time); return x > 60 && x < w - 60; });
      const eq = c.layer.items.filter((x) => x.type === "label" && /^EQ[HL]$/.test(x.text)); if (!eq.length) return "no equal highs or lows on this chart";
      for (const above of [true, false]) {
        const one = eq[0], body = (q) => c.yOfPrice(above ? Math.max(q.open, q.close) : Math.min(q.open, q.close)), past = (q, of) => (above ? body(of) - c.yOfPrice(q.high) : c.yOfPrice(q.low) - body(of));
        const k = inView.find((q) => { const i = b.indexOf(q); return past(q, q) > 9 && b.slice(i - 6, i + 7).every((n) => past(n, q) < 35); });
        if (!k) { out.push("no such candle"); continue; }
        c.layer.set([{ ...one, t: k.time, p: above ? Math.max(k.open, k.close) : Math.min(k.open, k.close), text: above ? "EQH" : "EQL", above }]); await two();
        const l = c.layer.labelLayout[0]; out.push(b.filter((q) => { const x = c.xOf(q.time); return x > l.left && x < l.right && c.yOfPrice(q.high) < l.bottom && c.yOfPrice(q.low) > l.top; }).length);
      }
      return out;
    });
    expect(r).toEqual([0, 0]);
  });

  test("a break's word steps out of the two EMAs when a free place is near", async ({ page }) => {
    // 26 Dec 2026: a BOS stood in the two EMAs, green on green and red, with a free place a few pixels on
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const y = Math.min(...b.slice(-120).map((q) => c.yOfPrice(q.high))) - 45, price = (v) => c.series.coordinateToPrice(v);
      const word = { type: "label", t: b[n - 8].time, p: price(y), color: "#000", size: 9, above: true, text: "BOS", from: b[n - 12].time, until: b[n - 5].time, offLines: true };
      const ys = [y - 9, y + 9]; c.layer.set([{ type: "band", up: "rgba(0,0,0,0.1)", down: "rgba(0,0,0,0.1)", points: b.slice(-40).map((q) => ({ t: q.time, a: price(ys[0]), b: price(ys[1]) })) }, word]); await two();
      const l = c.layer.labelLayout.find((q) => q.text === "BOS"); return { off: ys.every((v) => v <= l.top || v >= l.bottom), near: Math.min(Math.abs(l.bottom - y), Math.abs(l.top - y)) < 25 };
    });
    expect(r).toEqual({ off: true, near: true });
  });

  test("equal lows keep their name under them and equal highs over them, beside a level and a break's word", async ({ page }) => {
    // 26 Dec 2026: a CHoCH stood where the name of two equal lows goes and the last 4H low lay two pixels under them. The name went over the
    // candles, where it read as a high
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), last = b.slice(-120), out = [];
      const price = (y) => c.series.coordinateToPrice(y), line = (y, more) => ({ type: "line", t1: b[n - 30].time, t2: b[n - 10].time, p1: price(y), p2: price(y), color: "#000", width: 1, ...more });
      for (const high of [true, false]) for (const level of [true, false]) {
        const way = high ? -1 : 1, y = high ? Math.min(...last.map((q) => c.yOfPrice(q.high))) - 24 : Math.max(...last.map((q) => c.yOfPrice(q.low))) + 24;
        const eq = { type: "label", t: b[n - 20].time, p: price(y), text: high ? "EQH" : "EQL", color: "#000", above: high, size: 9, swing: true, offLines: true };
        const taken = { type: "label", t: b[n - 20].time, p: price(y - way * 1), text: "Low", color: "#000", above: high, size: 9 };
        c.layer.set([line(y, { dash: "dotted" }), ...(level ? [line(y + way * 2, { level: true })] : []), taken, eq]); await two();
        const l = c.layer.labelLayout.find((q) => q.text === eq.text), o = c.layer.labelLayout.find((q) => q.text === "Low");
        out.push([high ? l.bottom <= y : l.top >= y, l.right <= o.left || l.left >= o.right || l.bottom <= o.top || l.top >= o.bottom]);
      }
      return out;
    });
    expect(r).toEqual([[true, true], [true, true], [true, true], [true, true]]);
  });

  test("BOS and CHoCH stand clear of every candle, the one that broke too", async ({ page }) => {
    // 24 Dec 2026: on a short break the word lay on the body of the candle that closed past the line, and could not be read
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, w = c.chart.timeScale().width(), two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const own = c.layer.items.find((x) => x.type === "label" && /^(BOS|ChoCH)$/.test(x.text)); if (!own) return "Nexus draws no break here"; let tried = 0, on = 0;
      for (const up of [true, false]) for (let i = 1; i < b.length - 6; i++) {
        const x = c.xOf(b[i].time); if (x < 60 || x > w - 80) continue; const p = up ? b[i].high : b[i].low;
        const j = b.findIndex((q, k) => k > i + 1 && (up ? q.close > p : q.close < p)); if (j < 0 || j > i + 6) continue;
        const near = b.slice(Math.max(0, i - 6), j + 1); if (near.some((q) => (up ? c.yOfPrice(p) - c.yOfPrice(q.high) : c.yOfPrice(q.low) - c.yOfPrice(p)) > 30)) continue; // a far longer wick: the word stays at its line
        c.layer.set([{ ...own, t: b[Math.floor((i + j) / 2)].time, until: b[j].time, p, above: up }]); await two(); tried++;
        const l = c.layer.labelLayout[0]; if (b.some((q) => { const at = c.xOf(q.time); return at > l.left && at < l.right && c.yOfPrice(q.high) < l.bottom && c.yOfPrice(q.low) > l.top; })) on++;
        if (tried > 40) break;
      }
      return { enough: tried > 10, on };
    });
    expect(r).toEqual({ enough: true, on: 0 });
  });

  test("on wide candles a word stands off their bodies too, and three pixels from another name", async ({ page }) => {
    // 26 Dec 2026: on the daily the S of a BOS lay on a candle's body, for only the candle's middle was looked at. A ChoCH stood one pixel from an EQL
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      await c.camera.to({ from: n - 41, to: n + 21 }, 0); await two(); const half = c.chart.timeScale().options().barSpacing * 0.4, out = { wide: half > 5, tried: 0, body: 0, near: 0 };
      for (const up of [true, false]) for (let i = n - 38; i < n - 4; i++) {
        const p = up ? b[i].high : b[i].low, j = b.findIndex((q, k) => k > i + 1 && (up ? q.close > p : q.close < p)); if (j < 0 || j > i + 6) continue;
        const word = { type: "label", t: b[Math.floor((i + j) / 2)].time, from: b[i].time, until: b[j].time, p, above: up, text: "BOS", color: "#000", size: 9, offLines: true };
        c.layer.set([word]); await two(); let l = c.layer.labelLayout[0]; out.tried++;
        if (b.some((q) => { const x = c.xOf(q.time); return x + half > l.left + 0.5 && x - half < l.right - 0.5 && c.yOfPrice(Math.max(q.open, q.close)) < l.bottom + 1.5 && c.yOfPrice(Math.min(q.open, q.close)) > l.top - 1.5; })) out.body++; // its white edge too
      }
      const y = Math.min(...b.slice(-41).map((q) => c.yOfPrice(q.high))) - 40, price = (v) => c.series.coordinateToPrice(v), far = { type: "label", t: b[n - 20].time, p: price(y), color: "#000", size: 9, above: true, text: "EQL" };
      const word = { type: "label", t: b[n - 20].time, from: b[n - 22].time, until: b[n - 18].time, p: price(y), above: true, text: "BOS", color: "#000", size: 9, offLines: true };
      c.layer.set([{ ...word, p: price(y) }]); await two(); const own = c.layer.labelLayout[0], mid = (own.left + own.right) / 2;
      for (let dx = 12; dx <= 24; dx++) { // another name ever closer to its right
        c.layer.set([{ ...far, exact: true, t: c.timeAt ? c.timeAt(mid + dx) : far.t, p: price(y - 0.5) }, { ...word, p: price(y) + dx * 1e-9 }]); await two();
        const o = c.layer.labelLayout.find((q) => q.text === "EQL"), l = c.layer.labelLayout.find((q) => q.text === "BOS"); if (!o || !l) continue;
        const level = l.top < o.bottom && l.bottom > o.top; if (level && ((o.left >= l.right && o.left - l.right < 2.9) || (l.left >= o.right && l.left - o.right < 2.9))) out.near++;
      }
      return { wide: out.wide, enough: out.tried > 5, body: out.body, near: out.near };
    });
    expect(r).toEqual({ wide: true, enough: true, body: 0, near: 0 });
  });

  test("a break keeps its own word, no name is cut in half, and no pointer runs through a name", async ({ page }) => {
    // 26 Dec 2026, the critic: "LH \u00b7 ChoCH" in grey, an "h" of High at the left edge, a pointer through the next word
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), out = { cut: 0, rail: 0, even: 0 };
      const show = async (from, to) => { await c.camera.to({ from, to }, 0); await two(); }, set = async (l) => { c.layer.set(l); await two(); return c.layer.labelLayout; }, t = (k) => b.at(k).time;
      const hi = Math.max(...b.slice(-120).map((q) => q.high)), sky = hi + (hi - Math.min(...b.slice(-120).map((q) => q.low))) * 0.02;
      const name = (k, p, text, above) => ({ type: "label", t: t(k), p, text, color: "#000", above, size: 10, swing: true }), brk = (i, j, p, text, above) => ({ ...name(i, p, text, above), offLines: true, from: t(i), until: t(j) });
      await show(n - 120, n + 30); out.joined = (await set([name(-60, sky, "LH", true), brk(-60, -56, sky, "ChoCH", true)])).map((q) => q.text).sort().join();
      await show(n - 60.2, n + 60); out.half = (await set([name(-60, sky, "High", true)])).filter((q) => q.left < 0).length; await show(n - 120, n + 30);
      const through = (p, o) => [...Array(101).keys()].some((i) => { const x = p.x1 + (i / 100) * (p.x2 - p.x1), y = p.y1 + (i / 100) * (p.y2 - p.y1); return x > o.left && x < o.right && y > o.top && y < o.bottom; });
      for (let k = 0; k < 24; k++) {
        const q = b.at(-40 - k), h = q.high - q.low, low = Math.min(...b.slice(-120).map((x) => x.low));
        const l = await set([name(-39 - k, q.low - (hi - low) * 0.04, "High", false), brk(-43 - k, -40 - k, q.low + h * 0.3, "ChoCH", false), brk(-42 - k, -39 - k, q.low + h * 0.1, "BOS", false)]);
        for (const w of l) if (w.points && l.some((o) => o !== w && through(w.points, o))) out.cut++;
      }
      // another break's line where the word wants to stand: the word steps off it
      const at = c.series.coordinateToPrice(c.yOfPrice(sky) - 9), line = { type: "line", t1: t(-66), t2: t(-50), p1: at, p2: at, color: "#000", width: 1 };
      const w = (await set([line, brk(-62, -54, sky, "BOS", true)])).find((q) => q.text === "BOS"), y = c.yOfPrice(at); if (y > w.top && y < w.bottom) out.rail++;
      // the dotted line of two exactly equal highs there: the word steps off it too
      await set([]); const v = (await set([{ ...line, dash: "dotted" }, brk(-62, -54, sky, "BOS", true)])).find((q) => q.text === "BOS"); if (y > v.top && y < v.bottom) out.even++;
      return out;
    });
    expect(r).toEqual({ joined: "ChoCH,LH", half: 0, cut: 0, rail: 0, even: 0 });
  });

  test("equal highs whose name stands away point at their own dotted line", async ({ page }) => {
    // 26 Dec 2026, the critic: EQH stood up to 60 px off its line beside a session's line, with nothing pointing home
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.bars, n = b.length, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), real = NexusOverlay.overlay, out = { away: 0, lost: 0 };
      const tall = Math.max(...b.slice(-120).map((q) => q.high)) - Math.min(...b.slice(-120).map((q) => q.low)); await c.camera.to({ from: n - 120, to: n + 30 }, 0);
      for (let k = 20; k < 80; k += 3) {
        const y1 = b.at(-k).high - tall * 0.05;
        NexusOverlay.overlay = (...a) => { const o = real(...a); o.equal = [{ text: "EQH", t1: b.at(-k - 5).time, y1, t2: b.at(-k + 5).time, y2: y1, tLabel: b.at(-k).time }]; return o; };
        c.render(); await two(); const e = c.layer.labelLayout.find((q) => q.text === "EQH"), y = c.yOfPrice(y1);
        if (e && Math.max(e.top - y, y - e.bottom) > 9) { out.away++; if (!e.points) out.lost++; }
      }
      NexusOverlay.overlay = real; return { enough: out.away > 5, lost: out.lost };
    });
    expect(r).toEqual({ enough: true, lost: 0 });
  });

  test("the word of a break steps off a swing line that runs through it", async ({ page }) => {
    // 24 Dec 2026: the swing line down to a Low ran through the word CHoCH on the 4H
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const own = c.layer.items.find((x) => x.type === "label" && /^(BOS|ChoCH)$/.test(x.text)); if (!own) return "Nexus draws no break here";
      const w = c.chart.timeScale().width(); let tried = 0, on = 0;
      for (let i = 1; i < b.length - 12 && tried < 40; i += 3) {
        const x = c.xOf(b[i].time); if (x < 90 || x > w - 120) continue;
        const word = { ...own, t: b[i + 3].time, until: b[i + 6].time, p: b[i].low, above: false };
        c.layer.set([word]); await two(); const l = c.layer.labelLayout[0]; if (!l) continue;
        // a line through the middle of the word, falling as the line to a Low does
        const y = (l.top + l.bottom) / 2, k = b[i - 1].time, m = b[i + 8].time, ax = c.xOf(k), bx = c.xOf(m), mid = (l.left + l.right) / 2;
        const p0 = b[i].low, p1 = b[i].low * 0.99, per = (p1 - p0) / (c.yOfPrice(p1) - c.yOfPrice(p0)), at = (yy) => p0 + (yy - c.yOfPrice(p0)) * per;
        const line = { type: "line", t1: k, p1: at(y - (mid - ax)), t2: m, p2: at(y + (bx - mid)), color: "#000", width: 1 };
        c.layer.set([line, word]); await two(); tried++;
        const n = c.layer.labelLayout[0], y1 = c.yOfPrice(line.p1), y2 = c.yOfPrice(line.p2), yOn = (xx) => y1 + (y2 - y1) * (xx - ax) / (bx - ax);
        if (yOn(n.right) > n.top && yOn(n.left) < n.bottom) on++;
      }
      return { enough: tried > 10, on };
    });
    expect(r.enough).toBe(true); expect(r.on).toBeLessThanOrEqual(2); // no free place beside a crowd of candles: it stays with its line
  });

  test("the word of a break stays on its own side of a level, and never comes after its candle", async ({ page }) => {
    // 26 Dec 2026: on the 4H a CHoCH of 86.77 stood over yesterday's high and read as a break of it, on the 1H a BOS stood right of the newest candle
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), n = b.length, seen = b.slice(-120);
      const top = Math.min(...seen.map((q) => c.yOfPrice(q.high))) - 30, price = (y) => c.series.coordinateToPrice(y), word = { type: "label", t: b[n - 8].time, until: b[n - 5].time, p: price(top), text: "BOS", color: "#000", size: 9, above: true, swing: true, offLines: true };
      const slant = { type: "line", t1: b[n - 60].time, p1: price(top - 11), t2: b[n - 2].time, p2: price(top - 8), color: "#000", width: 1 }, level = { type: "line", level: true, t1: b[n - 80].time, p1: price(top - 18), t2: b[n - 1].time, p2: price(top - 18), color: "#000", width: 1 };
      c.layer.set([level, slant, word]); await two(); const own = c.layer.labelLayout[0], line = c.yOfPrice(level.p1);
      const name = { type: "label", t: b[n - 6].time, p: price(top - 1), text: "HH", color: "#000", size: 9, above: true };
      c.layer.set([name, word]); await two(); const [hh, w] = c.layer.labelLayout;
      return { past: own.bottom <= line + 1, over: w.left < hh.right && w.right > hh.left && w.top < hh.bottom && w.bottom > hh.top, late: w.right > c.xOf(word.until) };
    });
    expect(r).toEqual({ past: false, over: false, late: false });
  });

  test("candles never push the word of a break past another level", async ({ page }) => {
    // 26 Dec 2026: on the 5m the CHoCH of 97.16 stood under P4HL 96.41, 47 px from its own line, and read as a break of P4HL
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), n = b.length, out = [];
      for (const above of [false, true]) {
        const near = b.slice(n - 24, n - 5), edge = above ? Math.min(...near.map((q) => c.yOfPrice(q.high))) : Math.max(...near.map((q) => c.yOfPrice(q.low))), price = (y) => c.series.coordinateToPrice(y), way = above ? -1 : 1;
        const word = { type: "label", t: b[n - 8].time, until: b[n - 5].time, p: price(edge - way * 18), text: "CHoCH", color: "#000", size: 9, above, swing: true, offLines: true }, level = { type: "line", level: true, t1: b[n - 60].time, p1: price(edge + way * 5), t2: b[n - 1].time, p2: price(edge + way * 5), color: "#000", width: 1 };
        c.layer.set([level, word]); await two(); const w = c.layer.labelLayout[0], line = c.yOfPrice(level.p1);
        out.push(above ? w.top > line : w.bottom < line);
      }
      return out;
    });
    expect(r).toEqual([true, true]);
  });

  test("the word of a break takes the free place nearest to its own line", async ({ page }) => {
    // 26 Dec 2026: on the 5m the CHoCH of 97.55 stood 62 px under its line, under the name of a low, with room right beside the line
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, was = c.state.bars, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), n = was.length, H = c.mainPaneHeight(), y = H / 2, price = (y) => c.series.coordinateToPrice(y), out = [];
      // a wall of tall candles over and under the line at its end, and before it candles well clear of the line
      const shape = (above) => was.map((b, i) => (i < n - 12 ? { ...b, high: price(above ? y + 60 : y - 40), low: price(above ? y + 40 : y - 60) } : { ...b, high: price(y - 55), low: price(y + 55) }));
      for (const above of [false, true]) {
        c.state.bars = shape(above); c.layer.set([{ type: "label", t: was[n - 9].time, until: was[n - 5].time, from: was[n - 13].time, p: price(y), text: "CHoCH", color: "#000", size: 9, above, swing: true, offLines: true }]); await two();
        const w = c.layer.labelLayout[0], x = c.xOf(was[n - 12].time); out.push({ off: Math.round(Math.max(w.top - y, y - w.bottom, 0)) <= 6, clear: w.right <= x + 1 });
      }
      c.state.bars = was; return out;
    });
    expect(r).toEqual([{ off: true, clear: true }, { off: true, clear: true }]);
  });

  test("the word of a break never goes behind the candles before it, and points at its line when it had to move", async ({ page }) => {
    // 26 Dec 2026: on the 5m the CHoCH of 100.75 stood 57 px left of its line, on the other side of the rise, for the last 4H's high lay just under it
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, was = c.state.bars, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), n = was.length, y = c.mainPaneHeight() / 2, price = (v) => c.series.coordinateToPrice(v), out = [];
      // the rise stands at the line's left, the level just under the line runs through all of it
      c.state.bars = was.map((b, i) => (i > n - 13 && i < n - 7 ? { ...b, high: price(y - 60), low: price(y + 3), open: price(y - 60), close: price(y + 3) } : i <= n - 13 ? { ...b, high: price(y + 150), low: price(y + 160), open: price(y + 150), close: price(y + 160) } : { ...b, high: price(y - 60), low: price(y - 2), open: price(y - 60), close: price(y - 2) }));
      const label = { type: "label", t: was[n - 6].time, until: was[n - 5].time, from: was[n - 7].time, p: price(y), text: "CHoCH", color: "#000", size: 9, above: false, swing: true, offLines: true };
      for (const level of [true, false]) {
        c.layer.set([...(level ? [{ type: "line", level: true, t1: was[n - 40].time, t2: was[n - 1].time, p1: price(y + 10), p2: price(y + 10), color: "#000", width: 1 }] : []), label]); await two();
        const w = c.layer.labelLayout[0], p = w.points; out.push({ behind: w.right < c.xOf(was[n - 12].time), points: p ? Math.abs(p.y2 - y) < 1 && p.x2 >= c.xOf(was[n - 7].time) - 1 && p.x2 <= c.xOf(was[n - 5].time) + 1 : null });
      }
      c.state.bars = was; return out;
    });
    expect(r).toEqual([{ behind: false, points: true }, { behind: false, points: null }]);
  });

  test("a break's word keeps its place in a play while that place is free and near the best", async ({ page }) => {
    // 26 Dec 2026, the critic: a CHoCH went from under its line to over it, 93 px away, and back within three candles
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, was = c.state.bars, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), n = was.length, y = c.mainPaneHeight() / 2, price = (v) => c.series.coordinateToPrice(v), out = [];
      const label = { type: "label", t: was[n - 9].time, until: was[n - 5].time, from: was[n - 13].time, p: price(y), text: "CHoCH", color: "#000", size: 9, above: false, swing: true, offLines: true };
      // clear all around, then a candle in its own place for one step, then clear again
      for (const full of [false, true, false]) {
        c.state.bars = was.map((b) => ({ ...b, high: price(y + 150), low: price(y + 160), open: price(y + 150), close: price(y + 160) })); if (full) c.state.bars = c.state.bars.map((b, i) => (i > n - 16 && i < n - 5 ? { ...b, high: price(y + 1), low: price(y + 18), open: price(y + 1), close: price(y + 18) } : b));
        c.layer.set([label]); await two(); const w = c.layer.labelLayout[0]; out.push(w.top >= y ? "under" : w.bottom <= y ? "over" : "beside");
      }
      c.state.bars = was; return out;
    });
    expect(r).toEqual(["under", "over", "over"]);
  });

  test("a level's name never stands under the Nexus table", async ({ page }) => {
    // 26 Dec 2026: on a window of 1280 only the P of P4HH was seen, the table lay over the rest
    await openChart(page); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const r = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, two = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), o = c.chart.chartElement().getBoundingClientRect(), t = document.getElementById("cvTable").getBoundingClientRect();
      const y = t.top - o.top + 40, p = c.series.coordinateToPrice(y), out = [];
      for (const dx of [-20, 30]) {
        const x = t.left - o.left + dx, at = c.chart.timeScale().coordinateToLogical(x), last = b.at(-1).time, step = 15 * 60000, end = last + Math.round(at - (b.length - 1)) * step;
        c.layer.set([{ type: "label", t: end, p, text: "P4HH", color: "#000", side: "right", size: 10, pinFrom: b.at(-60).time }]); await two();
        const l = c.layer.labelLayout[0]; out.push(!!l && !(l.left < t.right - o.left && l.right > t.left - o.left && l.top < t.bottom - o.top && l.bottom > t.top - o.top));
      }
      return out;
    });
    expect(r).toEqual([true, true]);
  });

  test("the volume lies behind the candles and Nexus's names", async ({ page }) => {
    // 24 Dec 2026: painted over them it paled the name of a low that stood on a tall bar
    await openChart(page); expect(await page.evaluate(() => ChartView.chart.chart.panes()[0].getSeries()[0].seriesType())).toBe("Histogram");
  });

  test("two swings at the very same price, far apart, both keep their names", async ({ page }) => {
    // 24 Dec 2026: an HL had no name, for an old High out of sight had the same price to the last digit
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const layout = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, p = b.at(-1).close, lab = (text, k) => ({ type: "label", t: b.at(-k).time, p, text, color: "#000", size: 9 });
      c.layer.set([lab("High", 400), lab("HL", 60), lab("EQL", 57), lab("HL", 5)]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return c.layer.labelLayout.map((x) => x.text);
    });
    expect(layout).toEqual(["High", "HL · EQL", "HL"]);
  });
  test("labels at one price are one label, whatever layers they come from", async ({ page }) => {
    // 2026-10-08: "we cannot have overlapping labels or levels": a 4H liquidity level at the previous 4H low gave two
    // labels drawn over each other; now one label names both
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const layout = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, last = b[b.length - 1], p = last.close, t = last.time + 20 * 900000;
      const lab = (text, p, extra) => Object.assign({ type: "label", t, p, text, color: "#000", side: "right", size: 9 }, extra || {});
      c.layer.set([lab("Liq (4H)", p), lab("P4HL", p), lab("Liq (1H)", p * 1.01), lab("P4HL", p * 1.01, { t: t - 900000 }), lab("EQL", p * 0.99)]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return c.layer.labelLayout;
    });
    expect(layout.map((x) => x.text).sort()).toEqual(["EQL", "Liq (1H) · P4HL", "Liq (4H) · P4HL"]);
    for (const a of layout) for (const b of layout) if (a !== b) expect(a.left >= b.right || b.left >= a.right || a.top >= b.bottom || b.top >= a.bottom).toBe(true); // none over another
  });

  test("fair value gaps that overlap keep their names apart, and each higher timeframe has its own colour", async ({ page }) => {
    // 2026-10-04: "fvgs overlap, the labels collide and they all have the same style"
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const layout = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, t1 = b[b.length - 30].time, mid = b[b.length - 1].close;
      const box = (text, lo, hi) => ({ type: "box", extendRight: true, t1, top: hi, bottom: lo, fill: "rgba(0,0,0,0.1)", border: "#000", dash: "dashed", middle: "#000", text, textColor: "#000", textSize: 10, bold: true });
      c.layer.set([box("FVG (1H)", mid * 0.999, mid * 1.001), box("FVG (4H)", mid * 0.9992, mid * 1.0012)]); // nearly the same middle
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return c.layer.textLayout;
    });
    expect(layout.map((x) => x.text).sort()).toEqual(["FVG (1H)", "FVG (4H)"]);
    const [a, b] = layout.sort((x, y) => x.top - y.top);
    expect(b.top).toBeGreaterThanOrEqual(a.bottom); // one under the other, not on top of each other
    // the real gaps: off by default since 2026-12-23, drawn once he switches them on. The 1H and 4H ones on a 15m chart are drawn in
    // their own colours, the chart's own in the trader's black
    expect(await page.evaluate(() => { const s = ChartView.chart.shown(); return [s.fvg, s.liquidity, s.srchannel, s.rsi]; })).toEqual([false, false, false, false]);
    expect(await page.evaluate(() => ChartView.chart.state.baseItems.filter((i) => /FVG|Liq/.test(i.text || "")).length)).toBe(0);
    await page.evaluate(() => Indicators.set("nexus", { fvg: true }));
    await page.waitForFunction(() => ChartView.chart.shown().fvg);
    await page.evaluate(() => ChartView.chart.render());
    const colours = await page.evaluate(() => Object.fromEntries(ChartView.chart.state.baseItems.filter((i) => i.type === "box" && /^FVG/.test(i.text || "")).map((i) => [i.text, i.border])));
    for (const [name, col] of Object.entries(colours)) expect(col, name).toBe({ "FVG (15min)": "rgba(0,0,0,1)", "FVG (1H)": "rgba(41,98,255,0.85)", "FVG (4H)": "rgba(156,39,176,0.85)", "FVG (D)": "rgba(230,81,0,0.85)", "FVG (W)": "rgba(0,121,107,0.85)" }[name]);
    expect(Object.keys(colours).length).toBeGreaterThan(0);
    // the 15m gaps on the 5m chart (2026-10-04: "15min fvg is not appearing on the 5min and 1min")
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    const on5 = await page.evaluate(() => ChartView.chart.state.baseItems.filter((i) => i.type === "box" && i.text === "FVG (15min)").map((i) => i.border));
    expect(on5.length).toBeGreaterThan(0);
    expect(on5[0]).toBe("rgba(216,27,96,0.85)");
  });

  test("the legend shows the candle and hides or shows Nexus and Volume like TradingView's eye", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.overlay);
    await expect(page.locator("#cvLegend .lg-sym")).toContainText("ALGO / U.S. Dollar · 15 · Kraken");
    const nexus = page.locator('#cvLegend .lg-row[data-lg="nexus"]');
    await nexus.hover();
    await nexus.locator('[data-lg-act="eye"]').click();
    await expect(page.locator('#cvLegend .lg-row[data-lg="nexus"]')).toHaveClass(/off/);
    const nexusLabels = () => page.evaluate(() => ChartView.chart.state.baseItems.filter((i) => i.type === "label" && /^(HH|HL|LH|LL|High|Low|ChoCH|BOS|EQH|EQL|P4HH|P4HL|PDH|PDL|PWH|PWL)$/.test(i.text)).length);
    expect(await nexusLabels()).toBe(0); // Liquidity Swings stays: it is its own indicator
    await expect(page.locator("#cvTable")).toBeEmpty();
    await page.locator('#cvLegend .lg-row[data-lg="nexus"] [data-lg-act="eye"]').click();
    await expect(page.locator('#cvLegend .lg-row[data-lg="nexus"]')).not.toHaveClass(/off/);
    expect(await nexusLabels()).toBeGreaterThan(0);
  });
});

test.describe("the drawing tools", () => {
  test("drawings in the RSI pane: a level and a trend line are drawn, kept and moved there, and Reset chart view resets the RSI too", async ({ page }) => {
    // 2026-10-06: "reset chart view should also reset the rsi. also i should be able to draw within the rsi area like in
    // tradingview". A click in the RSI pane was read on the candles' price scale: the drawing landed far off the screen.
    // 2026-11-12: the RSI pane is off by default, the trader switches it on in the Nexus settings
    await page.addInitScript(() => { try { localStorage.setItem("nexusIndicators", JSON.stringify({ added: ["nexus", "volume"], values: { nexus: { rsi: true } }, v: 10 })); } catch (e) { /* storage blocked */ } });
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.rsiTop() != null);
    const g = await page.evaluate(() => { const r = document.getElementById("cvChart").getBoundingClientRect(); return { left: r.left, top: r.top, w: r.width, rsiTop: ChartView.chart.rsiTop() }; });
    const drawn = () => page.evaluate(() => ChartView.tools.list.map((d) => ({ tool: d.tool, pane: d.pane || "main", p: d.points.map((q) => q.p) })));
    const rsiAt = (y) => page.evaluate((y) => ChartView.chart.rsiSeries().coordinateToPrice(y), y);
    const x = g.left + g.w * 0.45, y = g.top + g.rsiTop + 40;
    // a level: where the pointer is in the RSI pane, as an RSI value
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(x, y);
    let L = await drawn();
    expect(L.map((d) => [d.tool, d.pane])).toEqual([["horzray", "rsi"]]);
    expect(Math.abs(L[0].p[0] - (await rsiAt(40)))).toBeLessThan(0.5);
    expect(L[0].p[0]).toBeGreaterThan(0); expect(L[0].p[0]).toBeLessThan(100);
    // a trend line, both points in the pane (for a divergence)
    await page.locator('#dtBar [data-tool="path"]').click();
    await page.mouse.click(x - 150, y + 15); await page.mouse.click(x + 40, y + 35); await page.mouse.click(x + 40, y + 35, { button: "right" });
    L = await drawn();
    expect(L.map((d) => [d.tool, d.pane])).toEqual([["horzray", "rsi"], ["path", "rsi"]]);
    expect(Math.abs(L[1].p[0] - (await rsiAt(55)))).toBeLessThan(0.5);
    expect(Math.abs(L[1].p[1] - (await rsiAt(75)))).toBeLessThan(0.5);
    // the level is grabbed where it is drawn and moves in its pane: 25px up is a higher RSI value
    await page.mouse.move(x + 120, y); await page.mouse.down(); await page.mouse.move(x + 120, y - 25, { steps: 5 }); await page.mouse.up();
    const moved = (await drawn())[0].p[0];
    expect(Math.abs(moved - (await rsiAt(15)))).toBeLessThan(0.5);
    // the same tool in the candles' pane is a price as before; a position has no place in the RSI pane
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(x, g.top + 120);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(x, y + 20);
    L = await drawn();
    expect(L.map((d) => [d.tool, d.pane])).toEqual([["horzray", "rsi"], ["path", "rsi"], ["horzray", "main"]]);
    expect(L[2].p[0]).toBeLessThan(1); // an ALGO price, not an RSI value
    await page.keyboard.press("Escape");
    // kept with the coin, pane and all
    await page.reload(); await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready && ChartView.tools.list.length === 3);
    expect((await drawn()).map((d) => d.pane)).toEqual(["rsi", "rsi", "main"]);
    // Reset chart view: the RSI's own scale goes back to fitting itself too
    await page.evaluate(() => ChartView.chart.rsiSeries().priceScale().applyOptions({ autoScale: false }));
    await page.evaluate(() => ChartView.chart.reset());
    expect(await page.evaluate(() => ChartView.chart.rsiSeries().priceScale().options().autoScale)).toBe(true);
  });

  test("the toolbar holds the trader's 7 favorites, the groups of the canvas tools, the eraser, Keep drawing, the magnet, undo and redo", async ({ page }) => {
    await openChart(page);
    const names = await page.locator("#dtBar button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
    expect(names).toEqual(["Cursor", "Horizontal ray", "Path", "Rectangle", "Fib retracement", "Long position", "Short position", "Trend line", "Ellipse", "Text", "Measure", "Eraser", "Keep drawing", "Weak magnet", "Undo", "Redo"]);
    await expect(page.locator('#dtBar [data-act="magnet"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("every toolbar icon sits in the centre of its button", async ({ page }) => {
    await openChart(page);
    const off = await page.$$eval("#dtBar button", (bs) => bs.map((x) => { const a = x.getBoundingClientRect(), s = x.querySelector("svg").getBoundingClientRect(); return Math.max(Math.abs(a.left + a.width / 2 - (s.left + s.width / 2)), Math.abs(a.top + a.height / 2 - (s.top + s.height / 2))); }));
    expect(Math.max(...off)).toBeLessThan(0.6);
  });

  test("a rectangle with two clicks keeps the trader's defaults, is saved on the server and comes back after a reload", async ({ app, page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -20);
    const a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(a.x + 3, a.y + 3);
    await page.mouse.click(z.x + 3, z.y - 3);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const d = await page.evaluate(() => ChartView.tools.list[0]);
    expect(d.tool).toBe("rect");
    expect(d.style).toMatchObject({ fill: "rgba(247, 82, 95, 0.2)", extendRight: true, bold: true }); // the trader, 2026-11-17: a rectangle extends right by default
    await expect(page.locator('#dtBar [data-tool="cursor"]')).toHaveAttribute("aria-pressed", "true"); // back to the cursor after a drawing
    await expect.poll(async () => (await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.length).toBe(1);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 1);
    expect((await fetch(app.url + "/api/drawings?coin=BTC").then((r) => r.json())).drawings).toEqual([]); // drawings belong to their coin
  });

  test("a right click ends the path like TradingView: the path is kept and the cursor is back", async ({ app, page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -30), b2 = await bar(page, -20);
    const p0 = await at(page, b0.time, b0.high), p1 = await at(page, b1.time, b1.low), p2 = await at(page, b2.time, b2.high);
    await page.locator('#dtBar [data-tool="path"]').click();
    await page.mouse.click(p0.x, p0.y); await page.mouse.click(p1.x, p1.y); await page.mouse.click(p2.x, p2.y);
    await page.mouse.click(p2.x + 40, p2.y + 20, { button: "right" });
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    expect(await page.evaluate(() => ChartView.tools.list[0].points.length)).toBe(3);
    await expect(page.locator('#dtBar [data-tool="cursor"]')).toHaveAttribute("aria-pressed", "true");
    // a right click with a tool picked and nothing drawn yet only drops the tool
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(p1.x, p1.y, { button: "right" });
    await expect(page.locator('#dtBar [data-tool="cursor"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(1);
    // a reload at once (before the delayed save) keeps the drawing: the waiting change is sent when the page closes
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 1);
    expect((await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.length).toBe(1);
  });

  test("an alert has a tag on the chart: dragged to move it, a bin to delete it, each after a yes", async ({ page }) => {
    // 2026-11-12, the trader: "i could not drag the alerts being set on the charts like in tradingview ... change the alert's
    // place or delete it from the chart, and should confirm with a modal"
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m" && window.NexusAlerts && NexusAlerts.loaded);
    const price = await page.evaluate(() => { const b = ChartView.chart.bars; return b[b.length - 20].close; });
    await page.evaluate((p) => NexusAlerts.add({ coin: "ALGO", price: p, name: "" }), price);
    // the alert's row lies on its line: a bell at the right, the box only on a hover, in the middle of the line
    const row = page.locator("#cvAlertTags .cv-alert-row"), tag = row.locator(".cv-alert-tag");
    await expect(row).toHaveCount(1);
    await expect(row.locator(".cv-alert-mark")).toBeVisible();
    await expect(tag).toBeHidden();
    expect(await row.evaluate((el) => getComputedStyle(el).cursor)).toBe("ns-resize"); // not a grabber
    const rb = await row.boundingBox();
    await page.mouse.move(rb.x + 60, rb.y + rb.height / 2); // anywhere on the line
    await expect(tag).toBeVisible();
    await expect(tag.locator(".cv-alert-words")).toContainText("ALGO crossing");
    const tb = await tag.boundingBox();
    expect(Math.abs(tb.x + tb.width / 2 - (rb.x + rb.width / 2))).toBeLessThan(3); // in the middle of the line
    expect(await page.evaluate(() => ChartView.chart.state.alerts.length)).toBe(1);
    // the tag sits on its line
    const onLine = async () => { const b = await row.boundingBox(), box = await page.locator("#cvChart").boundingBox(), y = await page.evaluate(() => ChartView.chart.yOfPrice(NexusAlerts.armed("ALGO")[0].price)); return Math.abs(b.y + b.height / 2 - (box.y + y)); };
    expect(await onLine()).toBeLessThan(2);
    const stored = () => page.evaluate(() => fetch("/api/alerts").then((r) => r.json()).then((j) => j.alerts.filter((a) => !a.firedAt).map((a) => a.price)));
    // dragged from the line itself, far from the box
    const dragBy = async (dy) => { const b = await row.boundingBox(); await page.mouse.move(b.x + 40, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 40, b.y + b.height / 2 + dy / 2, { steps: 4 }); await page.mouse.move(b.x + 40, b.y + b.height / 2 + dy, { steps: 4 }); await page.mouse.up(); };
    // a drag asks first, a no puts it back
    await dragBy(-60);
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Move the alert?");
    await page.locator("#reviewConfirmNo").click();
    expect(await stored()).toEqual([price]);
    expect(await onLine()).toBeLessThan(2);
    // a yes moves it: the saved price is higher (the tag went up), the tag on the new line
    await dragBy(-60);
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Move the alert?");
    await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => (await stored())[0]).toBeGreaterThan(price);
    await expect.poll(onLine).toBeLessThan(2);
    // the bin asks, a no keeps it, a yes deletes it
    const bin = async () => { const b = await row.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await tag.locator(".cv-alert-bin").click(); };
    await bin();
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Delete the alert?");
    await page.locator("#reviewConfirmNo").click();
    await expect(row).toHaveCount(1);
    await bin();
    await page.locator("#reviewConfirmYes").click();
    await expect(row).toHaveCount(0);
    expect(await stored()).toEqual([]);
  });

  test("the chart's menu reads like TradingView's: an icon on every action, a small helper, groups apart, copy price", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 500, box.y + 300, { button: "right" });
    await expect(page.locator("#cvCtx")).toBeVisible();
    const n = await page.locator("#cvCtx button").count();
    expect(await page.locator("#cvCtx button svg.cx-ic").count()).toBe(n); // every action has its icon
    expect(await page.locator("#cvCtx hr").count()).toBeGreaterThanOrEqual(3);
    await expect(page.locator('#cvCtx [data-ctx="reset"] .cx-key')).toHaveText("Alt+R");
    await expect(page.locator('#cvCtx [data-ctx="alert"] .cx-words')).toContainText("Add alert on ALGO at");
    const [words, key] = await page.evaluate(() => { const b = document.querySelector('#cvCtx [data-ctx="reset"]'); return [parseFloat(getComputedStyle(b.querySelector(".cx-words")).fontSize), parseFloat(getComputedStyle(b.querySelector(".cx-key")).fontSize)]; });
    expect(key).toBeLessThan(words); // the helper is the small text
    await page.locator('#cvCtx [data-ctx="copy"]').click();
    expect(await page.evaluate(() => window.__copiedPrice)).toMatch(/^\d+(\.\d+)?$/);
  });

  test("a right click with the cursor opens the quick actions: reset view, remove drawings, hide indicators", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const box = await page.locator("#cvChart").boundingBox();
    await page.locator('#dtBar [data-tool="horzray"]').click();
    await page.mouse.click(box.x + 400, box.y + 200);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await page.mouse.click(box.x + 500, box.y + 300, { button: "right" });
    await expect(page.locator("#cvCtx")).toBeVisible();
    await expect(page.locator('#cvCtx [data-ctx="clear"]')).toHaveText("Remove 1 drawing");
    await page.locator('#cvCtx [data-ctx="clear"]').click();
    await expect(page.locator("#cvCtx")).toBeHidden();
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
    await page.mouse.click(box.x + 500, box.y + 300, { button: "right" });
    await page.locator('#cvCtx [data-ctx="indicators"]').click();
    expect(await page.evaluate(() => Indicators.added().every((k) => ChartView.chart.layers[k] === false))).toBe(true);
    await page.mouse.click(box.x + 500, box.y + 300, { button: "right" });
    await expect(page.locator('#cvCtx [data-ctx="indicators"]')).toHaveText("Show all indicators");
    await page.keyboard.press("Escape");
    await expect(page.locator("#cvCtx")).toBeHidden();
  });

  test("a horizontal ray is one click, and a template restyles the selected rectangle", async ({ page }) => {
    await openChart(page);
    const b = await bar(page, -30), p = await at(page, b.time, (b.high + b.low) / 2);
    await page.locator('#dtBar [data-tool="horzray"]').click();
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1 && ChartView.tools.list[0].tool === "horzray");
    expect(await page.evaluate(() => ChartView.tools.list[0].style.color)).toBe("rgba(247, 82, 95, 1)"); // the trader's default
    // select it, apply the template "Available Liquidity"
    const q = await at(page, b.time + 5 * 900000, (b.high + b.low) / 2);
    await page.mouse.click(q.x, q.y);
    await expect(page.locator("#dtMenu")).toBeVisible();
    await page.locator("#dtTpl").selectOption("Available Liquidity");
    const s = await page.evaluate(() => ChartView.tools.list[0].style);
    expect(s).toMatchObject({ color: "rgba(0, 0, 0, 1)", dash: 2, text: "$", showPrice: true });
  });

  test("the weak magnet snaps to a candle's high when the pointer is close, and not when it is far or the magnet is off", async ({ page }) => {
    await openChart(page);
    const b = await bar(page, -35), top = await at(page, b.time, b.high);
    const place = async (dy) => {
      const before = await page.evaluate(() => ChartView.tools.list.length);
      await page.locator('#dtBar [data-tool="horzray"]').click();
      await page.mouse.click(top.x, top.y + dy);
      await page.waitForFunction((n) => ChartView.tools.list.length === n, before + 1);
      return page.evaluate(() => ChartView.tools.list[ChartView.tools.list.length - 1].points[0].p);
    };
    expect(await place(4)).toBe(b.high); // 4 px away: snapped
    const far = await place(60);
    expect(far).not.toBe(b.high); // 60 px away: left alone
    // Ctrl held: the magnet lets go while it is down, like TradingView (the trader, 2026-10-05), and holds again after
    await page.keyboard.down("Control");
    const held = await place(4);
    await page.keyboard.up("Control");
    expect(held).not.toBe(b.high);
    expect(Math.abs(held - b.high)).toBeLessThan(Math.abs(far - b.high)); // where the pointer was, 4 px from the high
    expect(await place(4)).toBe(b.high); // released: it snaps again
    // and a point dragged with Ctrl held goes where the pointer goes
    const line = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[ChartView.tools.list.length - 1], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[0].t) + 40, y: r.top + c.series.priceToCoordinate(d.points[0].p) }; });
    await page.keyboard.down("Control");
    await page.mouse.move(line.x, line.y); await page.mouse.down(); await page.mouse.move(line.x, line.y + 5, { steps: 3 }); await page.mouse.up();
    await page.keyboard.up("Control");
    const dragged = await page.evaluate(() => ChartView.tools.list[ChartView.tools.list.length - 1].points[0].p);
    expect(dragged).not.toBe(b.high);
    await page.locator('#dtBar [data-act="magnet"]').click();
    const off = await place(4);
    expect(off).not.toBe(b.high); // magnet off
  });

  test("with a tool picked the magnet snaps before the first click, from up to 30 px, to the nearest open, high, low or close", async ({ page }) => {
    await openChart(page);
    // a candle in view, below the legend
    const b = await page.evaluate(() => { const c = ChartView.chart, y = (v) => c.series.priceToCoordinate(v); for (let k = c.bars.length - 10; k > 50; k--) { const x = c.bars[k], xx = c.xOf(x.time); if (xx > 80 && xx < c.chart.timeScale().width() - 80 && y(x.high) > 180) return x; } return null; });
    expect(b).not.toBeNull();
    const hi = await at(page, b.time, b.high);
    await page.locator('#dtBar [data-tool="horzray"]').click();
    await page.mouse.move(hi.x, hi.y + 22); // 22 px under the high: inside the magnet's 30 px
    await page.waitForFunction(() => ChartView.tools.snap);
    const want = await page.evaluate(([bb, py]) => { const c = ChartView.chart, y = (v) => c.series.priceToCoordinate(v); return [bb.open, bb.high, bb.low, bb.close].reduce((a, v) => (Math.abs(y(v) - py) < Math.abs(y(a) - py) ? v : a)); }, [b, (await at(page, b.time, b.high)).y - (await page.locator("#cvChart").boundingBox()).y + 22]);
    expect(await page.evaluate(() => ChartView.tools.snap)).toMatchObject({ t: b.time, p: want });
    await page.mouse.move(hi.x, hi.y - 45); // 45 px above the high, beyond the magnet: no snap
    await page.waitForFunction(() => !ChartView.tools.snap);
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0); // nothing drawn yet
  });

  test("the price axis stays on top: a position drawn under it never takes the pointer, the axis still scales the chart", async ({ page }) => {
    // the trader, 2026-10-11: "the axe that enable me to adjust the height of the chart, has to be top layer, if a position is
    // drawn behind it now, the cursor thinks i'm hovering over the position and i can't adjust the height of the chart"
    await openChart(page);
    const b = await bar(page, -3), p = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click();
    await page.mouse.click(p.x, p.y); // 25 candles long from three before the last: it reaches under the price axis
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const before = await page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points));
    const axis = await page.evaluate(() => {
      const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect();
      const y = c.series.priceToCoordinate((d.points[0].p + d.points[2].p) / 2); // inside the profit zone
      return { x: r.left + c.chart.timeScale().width() + 20, y: r.top + y, ref: d.points[2].p };
    });
    const yOf = (v) => page.evaluate((v) => ChartView.chart.series.priceToCoordinate(v), v);
    const y0 = await yOf(axis.ref);
    await page.mouse.move(axis.x, axis.y);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).not.toMatch(/move|pointer|resize/);
    await page.mouse.down(); await page.mouse.move(axis.x, axis.y + 80, { steps: 8 }); await page.mouse.up();
    expect(Math.abs((await yOf(axis.ref)) - y0)).toBeGreaterThan(5); // the chart's height scale moved
    expect(await page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points))).toBe(before); // the position did not
  });

  test("a long position is one click with entry, stop and target, and Delete and undo work", async ({ page }) => {
    await openChart(page);
    const b = await bar(page, -30), p = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click();
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const d = await page.evaluate(() => ChartView.tools.list[0]);
    expect(d.tool).toBe("long");
    expect(d.points[1].p).toBeLessThan(d.points[0].p); // the stop below the entry
    expect(d.points[2].p).toBeGreaterThan(d.points[0].p); // the target above it
    expect((d.points[2].p - d.points[0].p) / (d.points[0].p - d.points[1].p)).toBeCloseTo(1.5, 6); // 1.5 R:R by default
    // 2026-11-12, the trader: on the Chart page a drawing is deleted without a question (only alerts ask), Undo brings it back
    await page.keyboard.press("Delete");
    await page.waitForFunction(() => ChartView.tools.list.length === 0);
    await expect(page.locator("#reviewConfirm")).toBeHidden();
    await page.keyboard.press("Control+z");
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await page.keyboard.press("Control+y");
    await page.waitForFunction(() => ChartView.tools.list.length === 0);
  });

  test("the arrow keys move the selected drawing: a candle sideways, a step he can see up or down, Shift ten, one undo a press", async ({ page }) => {
    // 2026-10-31, the trader: "i should be able to navigate the position or any other tool like in tradingview when selected
    // with the keyboard". TradingView (read through the MCP): any arrow moves the selected drawing, one bar or one price step
    await openChart(page);
    const b = await bar(page, -30), p = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click();
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const pts = () => page.evaluate(() => ChartView.tools.list[0].points.map((q) => ({ t: q.t, p: q.p })));
    const tf = await page.evaluate(() => ChartView.chart.tfMs());
    const was = await pts();
    const near = (a, b) => a.every((q, i) => q.t === b[i].t && Math.abs(q.p - b[i].p) < 1e-9);
    const by = (dt, dp) => was.map((q) => ({ t: q.t + dt, p: q.p + dp }));
    await page.keyboard.press("ArrowRight");
    expect(near(await pts(), by(tf, 0))).toBe(true); // the whole position one candle on: entry, stop, target and right edge
    await page.keyboard.press("ArrowUp");
    const tick = (await pts())[0].p - was[0].p; // a pixel of the scale or a little more (22 Dec 2026: a tick of 0.01 on BTC moved nothing he could see)
    const px = await page.evaluate(([a, b]) => { const s = ChartView.chart.series; return s.priceToCoordinate(a) - s.priceToCoordinate(b); }, [was[0].p, was[0].p + tick]);
    expect(px).toBeGreaterThan(0.99); expect(px).toBeLessThan(6);
    expect(near(await pts(), by(tf, tick))).toBe(true); // all its prices together
    await page.keyboard.press("Control+ArrowLeft"); // TradingView reads no modifier there: the same one candle
    expect(near(await pts(), by(0, tick))).toBe(true);
    await page.keyboard.press("Shift+ArrowDown"); // Shift: ten
    expect(near(await pts(), by(0, -9 * tick))).toBe(true);
    for (let i = 0; i < 3; i++) await page.keyboard.press("Control+z"); // one undo a press
    expect(near(await pts(), by(tf, 0))).toBe(true);
    await page.keyboard.press("Control+z");
    expect(near(await pts(), was)).toBe(true);
    // locked: the arrows do nothing to it
    await page.evaluate(() => { ChartView.tools.list[0].locked = true; });
    await page.keyboard.press("ArrowRight");
    expect(near(await pts(), was)).toBe(true);
    // nothing selected: the arrows leave the drawings alone
    await page.evaluate(() => { ChartView.tools.list[0].locked = false; });
    await page.keyboard.press("Escape"); await page.mouse.click(p.x - 200, p.y + 150);
    await page.keyboard.press("ArrowRight");
    expect(near(await pts(), was)).toBe(true);
  });

  test("the drawing defaults equal the trader's TradingView tools (read through the MCP on 2026-10-03)", async ({ page }) => {
    await openChart(page);
    const D = await page.evaluate(() => DrawTools.DEFAULTS);
    expect(D.horzray).toMatchObject({ color: "rgba(247, 82, 95, 1)", width: 1, dash: 0, showPrice: true, fontSize: 10 });
    expect(D.path).toMatchObject({ color: "rgba(0, 0, 0, 1)", width: 2, dash: 0 });
    expect(D.rect).toMatchObject({ border: "rgba(0, 0, 0, 0)", width: 1, dash: 2, fill: "rgba(247, 82, 95, 0.2)", extendRight: true, fontSize: 10, bold: true }); // extended right by default (the trader, 2026-11-17)
    expect(D.fib.levels.map((l) => l.coeff)).toEqual([0, 0.5, 1, -0.236, -0.618]);
    expect(D.fib).toMatchObject({ width: 2, extendRight: true, showCoeffs: true, showPrices: false, fontSize: 10, trend: { color: "#808080", width: 2, dash: 2 } });
    expect(D.long).toMatchObject({ profit: "rgba(34, 171, 148, 0.22)", stop: "rgba(247, 82, 95, 0.22)", textColor: "#ffffff" });
  });

  test("a drawing has settings (style, coordinates, visibility), lock, hide, shortcuts and copy and paste like TradingView", async ({ page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -20);
    const a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.keyboard.press("Alt+Shift+R"); // TradingView's rectangle shortcut
    await expect(page.locator('#dtBar [data-tool="rect"]')).toHaveAttribute("aria-pressed", "true");
    await page.mouse.click(a.x + 3, a.y + 3); await page.mouse.click(z.x + 3, z.y - 3);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    // settings: a wider border shows at once; Cancel puts it back; Ok keeps a change
    await page.locator("#dtSet").click();
    await expect(page.locator("#dtDlg")).toBeVisible();
    await page.locator("#dtf-width").selectOption("3");
    expect(await page.evaluate(() => ChartView.tools.list[0].style.width)).toBe(3);
    await page.locator("#dtDlgCancel").click();
    expect(await page.evaluate(() => ChartView.tools.list[0].style.width)).toBe(1);
    await page.locator("#dtSet").click();
    await page.locator('#dtDlg [data-tab="coords"]').click();
    await page.locator("#dtc-0").fill(String(b0.high * 1.01)); await page.locator("#dtc-0").press("Tab");
    await page.locator('#dtDlg [data-tab="vis"]').click();
    await page.locator("#dtv-15m").uncheck();
    await page.locator("#dtDlgOk").click();
    const d = await page.evaluate(() => ChartView.tools.list[0]);
    expect(d.points[0].p).toBeCloseTo(b0.high * 1.01, 8);
    expect(d.vis["15m"]).toBe(false); // switched off on this timeframe: not drawn, not hit
    await page.evaluate(() => { const x = ChartView.tools.list[0]; delete x.vis; });
    // lock: Delete does nothing; unlock, hide, show again from the chart's menu
    await page.mouse.click(a.x + 6, a.y + 6);
    await page.locator("#dtLock").click();
    expect(await page.evaluate(() => ChartView.tools.list[0].locked)).toBe(true);
    await page.keyboard.press("Delete");
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(1);
    await page.locator("#dtLock").click();
    await page.locator("#dtHide").click();
    expect(await page.evaluate(() => ChartView.tools.list[0].hidden)).toBe(true);
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 300, box.y + 300, { button: "right" });
    await page.locator('#cvCtx [data-ctx="unhide"]').click();
    expect(await page.evaluate(() => ChartView.tools.list[0].hidden)).toBeUndefined();
    // copy and paste, and Alt+J picks the horizontal ray
    await page.mouse.click(a.x + 6, a.y + 6);
    await page.keyboard.press("Control+c"); await page.keyboard.press("Control+v");
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(2);
    await page.keyboard.press("Alt+j");
    await expect(page.locator('#dtBar [data-tool="horzray"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("each drawing is its own: a template, a setting, Reset default and undo touch that one only, and the next new one starts from it", async ({ app, page }) => {
    // the trader, 22 Dec 2026: "applying template on a specific rectangle makes all rectangles in the chart have same template"
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox();
    const rect = async (y) => { await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(box.x + 300, box.y + y); await page.mouse.click(box.x + 420, box.y + y + 40); };
    const look = () => page.evaluate(() => ChartView.tools.list.map((d) => JSON.stringify([d.points, d.style, d.template])));
    const ids = () => page.evaluate(() => ChartView.tools.list.map((d) => d.id));
    await rect(90); await rect(170); await rect(250);
    const plain = await look();
    expect(new Set(await ids()).size).toBe(3);
    // in the middle of the box itself: its corners snap to the candles, so it is not always 40 px high
    const pick = async (y) => { const m = await page.evaluate((i) => { const c = ChartView.chart.series, [a, b] = ChartView.tools.list[i].points.map((p) => c.priceToCoordinate(p.p)); return (a + b) / 2; }, (y - 90) / 80); await page.mouse.click(box.x + 360, box.y + m); };
    // a template on the second one: the others keep every value
    await pick(170);
    await page.locator("#dtTpl").selectOption("Demand Zone");
    let now = await look();
    expect([now[0], now[2]]).toEqual([plain[0], plain[2]]);
    expect(JSON.parse(now[1]).slice(1)).toMatchObject([{ fill: "rgba(34, 171, 148, 0.2)" }, "Demand Zone"]);
    // another template on the third, a width on the first
    await pick(250); await page.locator("#dtTpl").selectOption("FVG (1H)");
    await pick(90); await page.locator("#dtWidth").selectOption("4");
    now = await look();
    expect(await page.evaluate(() => ChartView.tools.list.map((d) => [d.template, d.style.width, d.style.text]))).toEqual([[null, 4, ""], ["Demand Zone", 1, ""], ["FVG (1H)", 1, "FVG (1H)"]]);
    // undo takes back one drawing's step, redo gives it again
    await page.keyboard.press("Escape"); await page.evaluate(() => ChartView.tools.undo());
    expect((await look())[0]).toBe(plain[0]); expect((await look()).slice(1)).toEqual(now.slice(1));
    await page.evaluate(() => ChartView.tools.redo());
    expect(await look()).toEqual(now);
    // the next new one starts from the last style, never with another's words
    await rect(330);
    expect(await page.evaluate(() => [ChartView.tools.list[3].style.width, ChartView.tools.list[3].style.text])).toEqual([4, ""]);
    // Reset default: this one alone, and the next new one
    await page.locator("#dtTpl").selectOption("__reset");
    expect((await look()).slice(0, 3)).toEqual(now);
    expect(await page.evaluate(() => ChartView.tools.list[3].style.width)).toBe(1);
    // the settings dialog, on one: Cancel gives it back, Ok keeps it, the others never move
    const all = await look();
    for (const [btn, want] of [["#dtDlgCancel", null], ["#dtDlgOk", 3]]) {
      await pick(170); await page.locator("#dtSet").click();
      await page.locator("#dtf-width").selectOption("3");
      await page.locator(btn).click();
      const l = await look(); expect([l[0], l[2], l[3]]).toEqual([all[0], all[2], all[3]]);
      if (want) expect(JSON.parse(l[1])[1].width).toBe(want); else expect(l[1]).toBe(all[1]);
    }
    // the same after a reload, and on another coin nothing of it
    const last = await look(), names = await ids();
    await expect.poll(async () => JSON.stringify((await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.map((d) => [d.points, d.style, d.template]))).toBe(JSON.stringify(last.map((x) => JSON.parse(x))));
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 4);
    expect(await look()).toEqual(last); expect(await ids()).toEqual(names);
  });

  test("two pages on one coin keep each other's drawings, a delete on one stays a delete, and undo never touches the other's", async ({ app, page, context }) => {
    await openChart(page);
    const other = await context.newPage(); await installKraken(other); await installSocket(other); await chartStart({ page: other }); await openChart(other);
    const rayOn = async (p, y) => { const b = await p.locator("#cvChart").boundingBox(); await p.locator('#dtBar [data-tool="horzray"]').click(); await p.mouse.click(b.x + 400, b.y + y); return p.evaluate(() => ChartView.tools.list[ChartView.tools.list.length - 1].id); };
    const kept = async () => (await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.map((d) => d.id).sort();
    const a = await rayOn(page, 120); await expect.poll(kept).toEqual([a]);
    const b = await rayOn(other, 200); await expect.poll(kept).toEqual([a, b].sort());
    const c = await rayOn(page, 280); await expect.poll(kept).toEqual([a, b, c].sort());
    await page.evaluate(() => ChartView.tools.undo()); await expect.poll(kept).toEqual([a, b].sort());
    await page.evaluate(() => ChartView.tools.undo()); await expect.poll(kept).toEqual([b]);
    await other.close();
  });

  test("a save the server cannot take now is said, tried again and lands, and a coin switch in between mixes nothing", async ({ app, page }) => {
    await openChart(page);
    let down = true;
    await page.route(/\/api\/drawings$/, (r) => (down && r.request().method() === "POST" ? r.abort() : r.continue()));
    const b = await page.locator("#cvChart").boundingBox();
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(b.x + 400, b.y + 150);
    await expect(page.getByText(/Your drawing was not saved/).first()).toBeVisible();
    await page.evaluate(() => ChartView.tools.setCoin("BTC"));
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
    down = false;
    const kept = async (c) => (await (await fetch(`${app.url}/api/drawings?coin=${c}`)).json()).drawings.length;
    await expect.poll(() => kept("ALGO"), { timeout: 10000 }).toBe(1);
    expect(await kept("BTC")).toBe(0);
  });

  test("nothing stays in hand: a half drawn or dragged drawing when the drawings change, an emptied number, a stop past its entry", async ({ page }) => {
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox(), scrolls = () => page.evaluate(() => ChartView.chart.chart.options().handleScroll);
    const free = await scrolls();
    await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(box.x + 300, box.y + 100);
    await page.evaluate(() => ChartView.tools.setList([]));
    expect(await scrolls()).toEqual(free); // the chart was left unable to scroll
    // a second click on the same point is no rectangle
    await page.mouse.click(box.x + 300, box.y + 100); await page.mouse.click(box.x + 300, box.y + 100);
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
    await page.keyboard.press("Escape");
    // a position's stop dragged through its entry stops a tick before it
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(box.x + 400, box.y + 200);
    const pos = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[1].t), y: r.top + c.series.priceToCoordinate(d.points[1].p) }; });
    await page.mouse.move(pos.x, pos.y); await page.mouse.down(); await page.mouse.move(pos.x, pos.y - 150, { steps: 6 });
    // the list changes elsewhere in the middle of the drag: the drag goes on, the change comes in after it
    expect(await page.evaluate(() => ChartView.tools.sync([]))).toBe(false);
    await page.mouse.up();
    const p = await page.evaluate(() => ChartView.tools.list[0].points.map((q) => q.p));
    expect(p[1]).toBeLessThan(p[0]);
    // an emptied price in the settings is not a price of 0
    await page.locator("#dtSet").click(); await page.locator('#dtDlg [data-tab="coords"]').click();
    await page.locator("#dtc-0").fill(""); await page.locator("#dtc-0").dispatchEvent("change");
    await page.locator("#dtDlgOk").click();
    expect(await page.evaluate(() => ChartView.tools.list[0].points.map((q) => q.p))).toEqual(p);
  });

  test("a drawing made on 5m sits on the candle that contains its points on every timeframe, like TradingView", async ({ page }) => {
    await openChart(page);
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    const b0 = await bar(page, -40), b1 = await bar(page, -20);
    const a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    for (const tf of ["15m", "1h", "4h", "1d", "5m"]) {
      await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
      await page.waitForFunction((t) => ChartView.chart.state.ready === "ALGO|" + t, tf);
      const r = await page.evaluate(() => {
        const c = ChartView.chart, ts = c.chart.timeScale(), d = ChartView.tools.list[0], b = c.bars;
        return d.points.map((q) => { let i = 0; for (let k = 0; k < b.length; k++) if (b[k].time <= q.t) i = k; const ms = c.tfMs(); return { x: c.xOf(q.t), want: b[i].time + ms > q.t ? ts.timeToCoordinate(Math.floor(b[i].time / 1000)) : null }; }); // only where the candle that contains the point exists
      });
      for (const q of r) if (q.want != null) expect(Math.abs(q.x - q.want), `${tf}: x ${q.x} want ${q.want}`).toBeLessThan(0.5);
    }
  });

  test("drawings stay with their coin: switching to another coin and back, and a reload, keep every one", async ({ app, page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -25), p0 = await at(page, b0.time, b0.high), p1 = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(p0.x, p0.y); await page.mouse.click(p1.x, p1.y);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p1.x, p1.y);
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(p0.x, p0.y + 20);
    await page.waitForFunction(() => ChartView.tools.list.length === 3);
    await page.locator("#cvSymBtn").click(); await page.keyboard.type("eth"); await page.keyboard.press("Enter");
    await page.waitForFunction(() => ChartView.chart.coin === "ETH");
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0); // ETH has its own
    await page.locator("#cvSymBtn").click(); await page.keyboard.type("algo"); await page.keyboard.press("Enter");
    await page.waitForFunction(() => ChartView.chart.coin === "ALGO" && ChartView.tools.list.length === 3);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 3);
    expect((await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.length).toBe(3);
  });

  test("hovering a drawing shows its anchor points and the move cursor, like TradingView", async ({ page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -20), a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 60, box.y + box.height - 60); // deselect
    await page.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2);
    // a drawing under the pointer shows the pointer (the trader, 2026-10-13: "we need to have a pointer cursor when hovering over
    // drawn tools in the chart"); held and dragged, it shows the grab
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("pointer");
    expect(await page.evaluate(() => ChartView.tools.hovered && ChartView.tools.hovered.tool)).toBe("rect");
    await page.mouse.move(a.x, a.y);
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("nwse-resize"); // a corner: its diagonal
  });

  test("each part of a drawing shows its own cursor: the pointer on its body, the way it moves on its dots, the axes' own", async ({ page }) => {
    // the trader, 2026-10-13: "why now i only see pointer cursor on the drawing tool? has to show the correct cursors on the dots
    // and scale that drags" (every dot was the pointer once)
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox();
    const cur = async (x, y) => { await page.mouse.move(x, y); await page.waitForTimeout(80); return page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]); };
    const deselect = () => page.mouse.click(box.x + 60, box.y + box.height - 80);
    // a rectangle: the pointer on its body, a diagonal on its corners (the top left and bottom right one way, the others the other)
    const b0 = await bar(page, -40), b1 = await bar(page, -20), a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await deselect();
    expect(await cur((a.x + z.x) / 2, (a.y + z.y) / 2)).toBe("pointer");
    expect(await cur(a.x, a.y)).toBe("nwse-resize"); // the top left corner
    expect(await cur(z.x, z.y)).toBe("nwse-resize"); // the bottom right corner
    // a fib: its two ends move freely
    await page.keyboard.press("Control+z"); await page.waitForFunction(() => ChartView.tools.list.length === 0);
    await page.locator('#dtBar [data-tool="fib"]').click(); await page.mouse.click(a.x, z.y); await page.mouse.click(z.x, a.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await deselect();
    expect(await cur(a.x, z.y)).toBe("move");
    expect(await cur(z.x, a.y)).toBe("move");
    // a long: its left dot moves both ways, the stop and target up and down, the right dot the width
    await page.keyboard.press("Control+z"); await page.waitForFunction(() => ChartView.tools.list.length === 0);
    const b2 = await bar(page, -30), e = await at(page, b2.time, b2.close);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(e.x, e.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const dots = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return d.points.map((q, i) => ({ x: r.left + c.xOf(i === 3 ? d.points[3].t : d.points[0].t), y: r.top + c.series.priceToCoordinate(i === 3 ? d.points[0].p : q.p) })); });
    expect([await cur(dots[0].x, dots[0].y), await cur(dots[1].x, dots[1].y), await cur(dots[2].x, dots[2].y), await cur(dots[3].x, dots[3].y)]).toEqual(["move", "ns-resize", "ns-resize", "ew-resize"]);
    expect(await cur((dots[0].x + dots[3].x) / 2, (dots[0].y + dots[2].y) / 2)).toBe("pointer"); // its body
    // locked, the dots keep their cursors as in TradingView (the trader, 2026-10-13: "the position is still only showing the cursor
    // pointer"), and a drag still moves nothing
    await page.evaluate(() => { ChartView.tools.list[0].locked = true; });
    expect([await cur(dots[0].x, dots[0].y), await cur(dots[1].x, dots[1].y), await cur(dots[2].x, dots[2].y), await cur(dots[3].x, dots[3].y)]).toEqual(["move", "ns-resize", "ns-resize", "ew-resize"]);
    const held = await page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points));
    await page.mouse.move(dots[1].x, dots[1].y); await page.mouse.down(); await page.mouse.move(dots[1].x, dots[1].y + 40, { steps: 4 }); await page.mouse.up();
    expect(await page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points))).toBe(held);
    await page.evaluate(() => { ChartView.tools.list[0].locked = false; });
    // the axes keep theirs, also where a drawing lies under them
    const w = await page.evaluate(() => ChartView.chart.chart.timeScale().width());
    expect(await cur(box.x + w + 20, (dots[0].y + dots[2].y) / 2)).toBe("ns-resize");
    expect(await cur(box.x + 200, box.y + box.height - 12)).toMatch(/ew-resize|default/);
  });

  test("every drawing tool under stress: drawn, moved whole, a dot moved alone, undone exactly, locked still, a draft cancelled", async ({ page }) => {
    // the trader, 2026-10-13: "make sure there's no bugs in the chart tools"
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox();
    const pts = () => page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points));
    const px = () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return d.points.map((q) => ({ x: r.left + c.xOf(q.t), y: r.top + c.series.priceToCoordinate(q.p) })); });
    const b0 = await bar(page, -45), b1 = await bar(page, -35), b2 = await bar(page, -25);
    const A = await at(page, b0.time, b0.high), B = await at(page, b1.time, b1.low), C = await at(page, b2.time, b2.high);
    const draw = {
      rect: async () => { await page.mouse.click(A.x, A.y); await page.mouse.click(B.x, B.y); },
      fib: async () => { await page.mouse.click(A.x, B.y); await page.mouse.click(B.x, A.y); },
      horzray: async () => { await page.mouse.click(A.x, A.y); },
      path: async () => { await page.mouse.click(A.x, A.y); await page.mouse.click(B.x, B.y); await page.mouse.click(C.x, C.y); await page.mouse.click(C.x + 40, C.y + 20, { button: "right" }); },
      long: async () => { await page.mouse.click(B.x, B.y); },
      short: async () => { await page.mouse.click(B.x, B.y); },
    };
    for (const [tool, make] of Object.entries(draw)) {
      await page.locator(`#dtBar [data-tool="${tool}"]`).click();
      await make();
      await page.waitForFunction(() => ChartView.tools.list.length === 1, null, { timeout: 5000 });
      const drawn = await pts();
      // the whole drawing moved: every point by the same time and price
      const q = await px(), body = tool === "long" || tool === "short" ? { x: q[0].x + 25, y: (q[0].y + q[2].y) / 2 } : tool === "horzray" ? { x: q[0].x + 60, y: q[0].y } : { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 };
      if (tool === "fib") { body.x = q[0].x + 30; body.y = q[0].y; } // a fib is grabbed by its lines
      await page.mouse.move(body.x, body.y); await page.mouse.down(); await page.mouse.move(body.x - 50, body.y - 30, { steps: 6 }); await page.mouse.up();
      const moved = JSON.parse(await pts()), was = JSON.parse(drawn);
      expect(moved, `${tool} moved`).not.toEqual(was);
      const dt = moved.map((m, i) => m.t - was[i].t), dp = moved.map((m, i) => +(m.p - was[i].p).toPrecision(6));
      expect(new Set(dt).size, `${tool}: every point the same time`).toBe(1);
      expect(new Set(dp).size, `${tool}: every point the same price`).toBe(1);
      // undo: exactly back
      await page.keyboard.press("Control+z");
      await expect.poll(pts, { message: `${tool} undone` }).toBe(drawn);
      // a dot alone (not the position's, tested apart): only that point moves
      if (tool === "rect" || tool === "fib" || tool === "path") {
        const d0 = (await px())[0];
        await page.mouse.click(d0.x + 2, d0.y + 2); // selected
        await page.mouse.move(d0.x, d0.y); await page.mouse.down(); await page.mouse.move(d0.x - 40, d0.y + 30, { steps: 6 }); await page.mouse.up();
        const after = JSON.parse(await pts());
        expect(after[0], `${tool}: its first dot moved`).not.toEqual(was[0]);
        expect(after.slice(1), `${tool}: the others stayed`).toEqual(was.slice(1));
        await page.keyboard.press("Control+z");
        await expect.poll(pts).toBe(drawn);
      }
      // locked: it does not move
      await page.evaluate(() => { ChartView.tools.list[0].locked = true; });
      const l = await px(), grab = tool === "long" || tool === "short" ? { x: l[0].x + 25, y: (l[0].y + l[2].y) / 2 } : body;
      await page.mouse.move(grab.x, grab.y); await page.mouse.down(); await page.mouse.move(grab.x - 50, grab.y - 30, { steps: 6 }); await page.mouse.up();
      expect(await pts(), `${tool} locked`).toBe(drawn);
      await page.evaluate(() => { ChartView.tools.list[0].locked = false; ChartView.tools.setList([]); });
      await page.waitForFunction(() => ChartView.tools.list.length === 0);
    }
    // a draft cancelled by Escape leaves nothing behind
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(A.x, A.y);
    await page.keyboard.press("Escape");
    await page.mouse.click(B.x, B.y);
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
    await page.mouse.click(box.x + 60, box.y + box.height - 80);
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
  });

  test("a fib is grabbed by its lines only; the gaps between its levels stay free for the chart", async ({ page }) => {
    await openChart(page);
    // a fib tall enough that the gap between its 0 and 0.5 levels is wider than a line's grab zone (the chart lost 36px to the row of views)
    const b0 = await bar(page, -90), b1 = await bar(page, -20), a = await at(page, b0.time, b0.low), z = await at(page, b1.time, b1.high);
    await page.locator('#dtBar [data-tool="fib"]').click(); await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 60, box.y + box.height - 60); // deselect
    const ys = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(), pa = d.points[0].p, pb = d.points[1].p; return [0, 0.5].map((k) => r.top + c.series.priceToCoordinate(pb + (pa - pb) * k)); });
    const x = a.x + 8; // near the left end: the trend line and the handles are at level 1 there, far from the gap between 0 and 0.5
    await page.mouse.move(x, (ys[0] + ys[1]) / 2); // between the 0 and 0.5 levels
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("");
    await page.mouse.move(x, ys[1]); // on the 0.5 level
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("pointer");
  });

  test("a position resizes from its right edge, not only its small handle", async ({ page }) => {
    await openChart(page);
    const b = await bar(page, -60), p0 = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p0.x, p0.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const g = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[3].t), y: r.top + c.series.priceToCoordinate((d.points[0].p + d.points[2].p) / 2), t: d.points[3].t }; });
    await page.mouse.move(g.x, g.y); // on the right edge, halfway up the target zone
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("ew-resize");
    await page.mouse.down(); await page.mouse.move(g.x + 120, g.y, { steps: 8 }); await page.mouse.up();
    expect(await page.evaluate(() => ChartView.tools.list[0].points[3].t)).toBeGreaterThan(g.t);
  });

  test("a position at the last candle widens when its right edge is dragged at the entry line (it never snaps back)", async ({ page }) => {
    // 2026-10-04: "the moment I try to adjust it, it shrinks all of a sudden": the edge sits right of the last candle, the magnet
    // took the last candle for any time after it and snapped the edge onto it when the pointer was near the entry (its close)
    await openChart(page);
    await page.evaluate(() => ChartView.chart.chart.timeScale().applyOptions({ rightOffset: 60 })); // room on the right, as in a replay
    await page.waitForTimeout(200);
    const b = await bar(page, -1), p0 = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p0.x, p0.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const g = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[3].t), y: r.top + c.series.priceToCoordinate(d.points[0].p) + 2, t: d.points[3].t }; });
    await page.mouse.move(g.x, g.y);
    await page.mouse.down();
    const widths = [];
    for (let k = 1; k <= 6; k++) { await page.mouse.move(g.x + k * 8, g.y); widths.push(await page.evaluate(() => ChartView.tools.list[0].points[3].t)); }
    await page.mouse.up();
    for (const w of widths) expect(w).toBeGreaterThanOrEqual(g.t); // never narrower than where it started
    expect(widths[widths.length - 1]).toBeGreaterThan(g.t);
  });

  test("a new position is sized for the timeframe it is drawn on: one ATR(14) of risk, 1.5R target", async ({ page }) => {
    // 2026-10-04: "a 1.5 R:R of 4H is way bigger than 1.5 R:R of a 5min": the stop was 1 % of price on every timeframe
    await openChart(page);
    const risks = {};
    for (const tf of ["15m", "4h"]) {
      await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
      await page.waitForFunction((tf) => ChartView.chart.state.ready === "ALGO|" + tf, tf);
      await page.evaluate(() => ChartView.tools.clear());
      const b = await bar(page, -20), p0 = await at(page, b.time, b.close);
      await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p0.x, p0.y);
      await page.waitForFunction(() => ChartView.tools.list.some((d) => d.tool === "long"));
      const got = await page.evaluate((t) => {
        const d = ChartView.tools.list.find((x) => x.tool === "long"), bars = ChartView.chart.bars, i = bars.findIndex((x) => x.time === d.points[0].t);
        const tr = (k) => Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close));
        let atr = 0; for (let k = i - 13; k <= i; k++) atr += tr(k) / 14;
        return { risk: d.points[0].p - d.points[1].p, reward: d.points[2].p - d.points[0].p, atr };
      });
      expect(got.risk, tf).toBeCloseTo(got.atr, 8);
      expect(got.reward / got.risk, tf).toBeCloseTo(1.5, 8);
      risks[tf] = got.risk;
    }
    expect(risks["4h"]).toBeGreaterThan(risks["15m"] * 2);
  });

  test("a position's trade is the same on every timeframe: it opens when price touches the entry (a wick too) and ends at the same stop or target", async ({ page }) => {
    // 2026-10-04: "the fill when price touches the middle entry line even with wick, precise no matter the timeframe": the fill
    // came from the chart's own candles and skipped the one holding the entry, so on 1H it started late or not at all
    await openChart(page);
    const b = await bar(page, -40), p0 = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p0.x, p0.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const trade = () => page.waitForFunction(() => { const d = ChartView.tools.list[0], r = ChartView.tools.tradeOf(d); return r.entered != null && !r.guess ? { entered: r.entered, exit: r.exit && { t: r.exit.t, p: r.exit.p } } : null; }, null, { timeout: 10000 }).then((h) => h.jsonValue());
    // the trade once its minutes are in, never the first guess from the chart's own candles (10 December 2026: on 15m the
    // guess said 23:00, the minutes 22:50)
    const on15 = await trade();
    expect(on15.exit).toBeTruthy();
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h");
    await page.waitForTimeout(500);
    const on1h = await trade();
    expect(on1h.exit.p).toBe(on15.exit.p); // the same level ends it
    const hour = (t) => t - (t % 3600000);
    expect(hour(on1h.exit.t)).toBe(hour(on15.exit.t)); // in the same hour
    expect(hour(on1h.entered)).toBe(hour(on15.entered));
    // the stop and the target move up and down only: the cursor says so
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const s = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[1].t), y: r.top + c.series.priceToCoordinate(d.points[1].p) }; });
    await page.mouse.move(s.x, s.y);
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("ns-resize");
  });

  test("a position opens on the wick that touches its entry inside the entry's own candle, on 1H too", async ({ page }) => {
    // the entry at the high of a 1H candle that later hours never reach again: only the minutes of that hour touch it
    await openChart(page);
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h");
    const set = await page.evaluate(() => {
      const b = ChartView.chart.bars;
      for (let i = b.length - 40; i > 20; i--) {
        const h = b[i], later = b.slice(i + 1, i + 7);
        if (later.length === 6 && later.every((x) => x.high < h.high && x.low < h.high)) {
          const e = h.high, risk = e * 0.004;
          const d = { id: "t-wick", tool: "long", points: [{ t: h.time, p: e }, { t: h.time, p: e - risk }, { t: h.time, p: e + 20 * risk }, { t: h.time + 6 * 3600000, p: e }], style: Object.assign({}, DrawTools.DEFAULTS.long), template: null };
          ChartView.tools.setList([d]);
          return { at: h.time };
        }
      }
      return null;
    });
    expect(set).toBeTruthy();
    const opened = await page.waitForFunction(() => { const r = ChartView.tools.tradeOf(ChartView.tools.list[0]); return r.entered != null ? r.entered : null; }, null, { timeout: 10000 }).then((h) => h.jsonValue());
    // drawn from the entry's own hour, at the minute the wick touched it (exact to the minute on every timeframe)
    expect(opened).toBeGreaterThanOrEqual(set.at);
    expect(opened).toBeLessThan(set.at + 3600000);
    expect(opened % 60000).toBe(0);
  });

  test("levels from 15m up: on 5m the 15m, 1H and 4H S/R channels and liquidity in their colours, named; on 15m the chart's own; S/R off by default", async ({ page }) => {
    // 2026-10-04: "I don't need levels below 15min; the higher levels visible like the FVGs". 2026-11-06: "make a SNR channel
    // disabled by default in charts": off until the trader switches it on
    await openChart(page);
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    expect(await page.evaluate(() => ChartView.chart.shown().srchannel)).toBe(false);
    expect(await page.evaluate(() => ChartView.chart.state.baseItems.filter((i) => i.type === "box" && i.extend).length)).toBe(0);
    await page.evaluate(() => Indicators.set("nexus", { srchannel: true, liquidity: true }));
    const levels = () => page.evaluate(() => {
      const items = ChartView.chart.state.baseItems;
      return {
        sr: items.filter((i) => i.type === "box" && i.extend).map((i) => i.text || "own"),
        liq: items.filter((i) => i.type === "label" && /^Liq \(/.test(i.text || "")).map((i) => i.text),
        srOn: ChartView.chart.shown().srchannel,
      };
    });
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    let l = await levels();
    expect(l.srOn).toBe(true);
    expect(l.sr).not.toContain("own"); // nothing of the 5m chart's own
    expect(l.sr.some((t) => /^S\/R \((15min|1H|4H)\)$/.test(t))).toBe(true);
    expect(l.liq.length).toBeGreaterThan(0);
    expect(new Set(l.liq.map((t) => t.replace(/^Liq \((.+)\)$/, "$1")))).toEqual(new Set(["15min", "1H", "4H"].filter((n) => l.liq.includes(`Liq (${n})`))));
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    l = await levels();
    expect(l.sr).toContain("own"); // the 15m chart's own channels
    expect(l.sr.some((t) => t === "S/R (15min)")).toBe(false); // no 15m ones drawn twice
  });

  test("on a lower chart no higher timeframe's liquidity is drawn once price traded beyond it, and no gap price came back into", async ({ page, socket }) => {
    // the trader on the BTC buy of 30 Sep: "why liq (4h) is shown in smaller timeframes here when it was already swept, where
    // candles touched it? ... such misleading info will lead to false trades". The 4H line ran on because no 4H candle closed
    // under it (the pine's rule on its own chart); every candle under the 4H had traded through it two days before.
    await partsOn(page);
    await openChart(page);
    const bad = async () => page.evaluate(() => {
      const c = ChartView.chart, st = c.state, b = st.bars, ctx = st.ctx || {}, last = b[b.length - 1], out = [];
      const SPAN = { "15min": [15, "m15"], "1H": [60, "h1"], "4H": [240, "h4"], D: [1440, "d"], W: [10080, "w"] };
      for (const x of st.liqHtf || []) {
        const [mins, key] = SPAN[x.name.replace(/^Liq \((.+)\)$/, "$1")], span = mins * 60000;
        const pivot = (ctx[key] || []).find((k) => k.time === x.since);
        if (!pivot) { out.push(`${x.name} ${x.price}: no candle at its swing`); continue; }
        const high = pivot.high === x.price, beyond = (k) => (high ? k.high > x.price : k.low < x.price);
        const hit = [...(ctx[key] || []), ...b].find((k) => k.time >= x.since + span && beyond(k));
        if (hit) out.push(`${x.name} ${x.price}: traded beyond at ${new Date(hit.time).toISOString()}`);
      }
      for (const g of st.fvgs || []) {
        if (g.forming || !/\((15min|1H|4H|D|W)\)$/.test(g.name) || g.name === `FVG (${{ "5m": "5min", "15m": "15min" }[st.tf]})`) continue;
        const bull = g.top < last.close, hit = b.find((k) => k.time >= g.knownAt && (bull ? k.low <= g.top : k.high >= g.bottom));
        if (hit) out.push(`${g.name} ${g.bottom} to ${g.top}: came back into at ${new Date(hit.time).toISOString()}`);
      }
      return { out, liq: (st.liqHtf || []).length, gaps: (st.fvgs || []).length };
    });
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    let r = await bad();
    expect(r.out).toEqual([]);
    expect(r.liq).toBeGreaterThan(0); // something was drawn and checked
    // the live 5m candle wicks under the nearest higher timeframe level below price and closes back above it: the liquidity is
    // taken, the higher timeframe's own candle has not closed under it
    const { lvl, last } = await page.evaluate(() => {
      const st = ChartView.chart.state, last = st.bars[st.bars.length - 1];
      const below = (st.liqHtf || []).filter((x) => x.price < last.close).sort((a, b) => b.price - a.price)[0];
      return { lvl: below, last };
    });
    expect(lvl, "a higher timeframe level below price to sweep").toBeTruthy();
    socket.ohlc("ALGO/USD", 5, { time: last.time, open: last.open, high: Math.max(last.high, last.close), low: lvl.price * 0.999, close: last.close });
    await expect.poll(async () => (await page.evaluate(() => ChartView.chart.state.bars[ChartView.chart.state.bars.length - 1].low))).toBeLessThan(lvl.price);
    // the layers are drawn again at most twice a second from the live candle
    await expect.poll(async () => (await bad()).out, { timeout: 5000 }).toEqual([]);
    expect(await page.evaluate((p) => (ChartView.chart.state.liqHtf || []).some((x) => x.price === p), lvl.price)).toBe(false);
  });

  test("a fib retracement has the trader's levels", async ({ page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -15);
    const a = await at(page, b0.time, b0.low), z = await at(page, b1.time, b1.high);
    await page.locator('#dtBar [data-tool="fib"]').click();
    await page.mouse.click(a.x, a.y);
    await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const lv = await page.evaluate(() => ChartView.tools.list[0].style.levels.map((l) => l.coeff));
    expect(lv).toEqual([0, 0.5, 1, -0.236, -0.618]);
  });
});

// Round 6 (2026-11-09): on a phone the indicator and drawing settings were 358px wide with the modules in a 200px column,
// the settings cut off at the right edge. Now each is a sheet as wide as the screen, the modules one row that scrolls sideways.
test("a phone: the indicator and drawing settings are sheets as wide as the screen, nothing cut, every control 44px", async ({ page }) => {
  await openChart(page);
  const b0 = await bar(page, -40), b1 = await bar(page, -20);
  const a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
  await page.keyboard.press("Alt+Shift+R");
  await page.mouse.click(a.x + 3, a.y + 3); await page.mouse.click(z.x + 3, z.y - 3);
  await page.waitForFunction(() => ChartView.tools.list.length === 1);
  await page.setViewportSize({ width: 390, height: 844 });
  const fit = (sel) => page.evaluate((s) => {
    const d = document.querySelector(s), r = d.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    const cut = [...d.querySelectorAll(".ind-page *, .ind-body:not(.paged) *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > r.right + 1).map((e) => e.id || e.className);
    const small = [...d.querySelectorAll("button, select, input:not([type=checkbox])")].filter((e) => e.getClientRects().length).filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent.trim());
    return { left: Math.round(r.left), right: Math.round(vw - r.right), cut, small };
  }, sel);
  await page.evaluate(() => document.querySelector('#cvLegend .lg-row[data-lg="nexus"] [data-lg-act="gear"]').click());
  await expect(page.locator("#indDlg")).toBeVisible();
  await page.evaluate(() => Promise.all(document.querySelector("#indDlg").getAnimations().map((a) => a.finished))); // it opens a little smaller and grows: measured once it stands
  expect(await fit("#indDlg")).toEqual({ left: 0, right: 0, cut: [], small: [] });
  const nav = page.locator("#indDlgBody .ind-nav");
  const tops = await nav.locator("button").evaluateAll((bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size);
  expect(tops).toBe(1); // one row
  expect(await nav.evaluate((n) => n.classList.contains("x-fade") && n.scrollWidth > n.clientWidth)).toBe(true); // it scrolls sideways and fades
  await nav.locator('[data-page="Liquidity Swings"]').click();
  await expect(nav.locator('[aria-current="true"]')).toHaveText(/Liquidity Swings/);
  expect(await nav.evaluate((n) => { const c = n.querySelector('[aria-current="true"]').getBoundingClientRect(), r = n.getBoundingClientRect(); return c.left >= r.left - 1 && c.right <= r.right + 1; })).toBe(true); // the open module in view
  await page.locator("#indDlgCancel").click();
  await page.evaluate(() => ChartView.tools.openSettings(ChartView.tools.list[0]));
  await expect(page.locator("#dtDlg")).toBeVisible();
  for (const tab of ["style", "coords", "vis"]) {
    await page.locator(`#dtDlg [data-tab="${tab}"]`).click();
    expect(await fit("#dtDlg"), tab).toEqual({ left: 0, right: 0, cut: [], small: [] });
  }
  await page.locator("#dtDlgCancel").click();
});

test("no candle and no name of Nexus comes up to the words at the chart's top left, however the chart is scrolled", async ({ page }) => {
  await openChart(page);
  for (const by of [0, 40, 40, 40, 40]) {
    const got = await page.evaluate(async (n) => {
      const c = ChartView.chart, ts = c.chart.timeScale(), r = ts.getVisibleLogicalRange(); ts.setVisibleLogicalRange({ from: r.from - n, to: r.to - n });
      for (let k = 0; k < 4; k++) await new Promise(requestAnimationFrame);
      const host = document.getElementById("cvChart").getBoundingClientRect(), words = document.getElementById("cvLegend").getBoundingClientRect().bottom - host.top, w = ts.width();
      const tops = c.bars.map((b) => [c.xOf(b.time), c.yOfPrice(b.high)]).filter(([x]) => x != null && x >= 0 && x <= w).map(([, y]) => y);
      return { words, top: Math.min(...tops), n: tops.length };
    }, by);
    expect(got.n).toBeGreaterThan(20); expect(got.top - got.words).toBeGreaterThanOrEqual(16); // the name over the highest candle has its room
  }
});

// Every tool of the chart mixed at random (the trader, 22 Dec 2026: "each drawing no matter what chart have a super unique id
// to it, we can't have drawings interfere each other anywhere ... stress everything within chart features"). A seeded run draws
// with the mouse, changes one drawing (template, colour, width, text, settings, lock, hide, move, delete, copy), undoes and
// redoes, switches coin and timeframe, steps the replay both ways and changes the indicators. After every action only the
// drawing it was meant for may differ, on this coin and on every other, and at the end the server holds what the chart shows.
const { test, expect, ASOF } = require("./fixtures");
const { chartStart } = require("./chart-helpers");
const { fakeCoins, show, errorsOf } = require("./fake-coins");

test.beforeEach(chartStart);

const COINS = ["PEPE", "GOLD", "ALGO"], TFS = ["5m", "15m", "1h", "4h"], TOOLS = ["rect", "rect", "horzray", "path", "fib", "long", "short", "measure", "trend", "ellipse", "number", "select"];
const PARTS = ["swings", "breaks", "ema", "sessions", "levels", "equal", "table", "fvg", "liquidity", "srchannel", "rsi"];

for (const seed of [22, 1111, 7]) {
  test(`90 mixed actions, seed ${seed}: only the drawing in hand changes, no id twice, undo and redo exact, all of it kept`, async ({ page, app }) => {
    test.setTimeout(150000);
    let a = seed; const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = (l) => l[Math.floor(rnd() * l.length)], errors = errorsOf(page);
    await fakeCoins(page);
    await page.goto(`/chart?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full);
    const box = await page.locator("#cvChart").boundingBox();
    const at = () => [box.x + 120 + Math.floor(rnd() * (box.width - 420)), box.y + 110 + Math.floor(rnd() * (box.height - 260))];
    const read = () => page.evaluate(() => ({ list: ChartView.tools.list.map((d) => [d.id, JSON.stringify(d)]), sel: ChartView.tools.selected && ChartView.tools.selected.id }));
    const model = Object.fromEntries(COINS.map((c) => [c, []])); let coin = "ALGO"; const log = [];
    const diff = (x, y) => { const X = new Map(x), Y = new Map(y); return [...new Set([...X.keys(), ...Y.keys()])].filter((id) => X.get(id) !== Y.get(id)); };
    for (let i = 0; i < 90; i++) {
      const r = rnd(), was = await read(); let may = [], what = "";
      if (r < 0.3) {
        if (!(await page.evaluate(() => ChartView.chart.bars.length))) continue; // the saved candles of ALGO hold no 5m that far back: no candle, no drawing
        const tool = pick(TOOLS); what = `draw ${tool}`;
        await page.evaluate((t) => ChartView.tools.select(t), tool); // the tools of a group share a button, the rail itself is chart-canvas.spec.js
        const n = { horzray: 1, number: 1, long: 1, short: 1, path: 3 }[tool] || 2;
        const hits = [];
        for (let k = 0; k < n; k++) { let p = at();
          while (await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor === "row-resize", p)) p = at(); // the line between two panes moves the panes, nothing is drawn on it
          hits.push(await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y), R = document.getElementById("cvChart").getBoundingClientRect(); return [x - R.x, y - R.y, e.tagName, e.id || e.className, ChartView.chart.timeOf(x - R.x), ChartView.chart.bars.length, ChartView.tools.tool].join(" "); }, p)); await page.mouse.click(...p); }
        if (tool === "path") await page.keyboard.press("Enter");
        const now = await read(); may = now.list.map((d) => d[0]).filter((id) => !was.list.some((d) => d[0] === id));
        expect(may.length, `${log.join(", ")}, ${what} (${hits.join(" | ")}): one more`).toBe(1);
      } else if (r < 0.62 && was.list.length) {
        // the pointer takes the drawing under it: whichever it is, only that one may change
        const p = await page.evaluate((k) => { const c = ChartView.chart, l = ChartView.tools.list.filter((d) => !d.hidden && d.pane !== "rsi"), d = l[k % (l.length || 1)]; if (!d) return null; const q = d.points[0], R = document.getElementById("cvChart").getBoundingClientRect(); return [R.left + c.xAt(q.t), R.top + c.series.priceToCoordinate(q.p)]; }, Math.floor(rnd() * 99));
        if (!p || !(p[0] > box.x + 5 && p[0] < box.x + box.width - 90 && p[1] > box.y + 90 && p[1] < box.y + box.height - 40)) continue;
        await page.mouse.click(p[0] + 1, p[1] + 1);
        const { sel } = await read(); if (!sel) continue;
        may = [sel]; const op = pick(["template", "color", "width", "text", "settings", "cancel", "lock", "hide", "delete", "arrow", "copy", "drag"]); what = op;
        const has = (s) => page.locator(s).count(), set = (s, v) => page.locator(s).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, v);
        if (op === "template") { const o = await page.locator("#dtTpl option").evaluateAll((l) => l.map((x) => x.value || (x.textContent !== "Template" ? x.textContent : "")).filter((v) => v && !/^__(save|delete|restore)$/.test(v))); await set("#dtTpl", pick(o)); } // the looks, never the dialogs
        else if (op === "color" && (await has("#dtColor"))) await set("#dtColor", pick(["#112233", "#aa5500", "#00aa88"]));
        else if (op === "width" && (await has("#dtWidth"))) await set("#dtWidth", String(1 + Math.floor(rnd() * 4)));
        else if (op === "text" && (await has("#dtText"))) await set("#dtText", `note ${i}`);
        else if (op === "settings" || op === "cancel") {
          await page.locator("#dtSet").click();
          const f = page.locator("#dtDlgBody input[type=checkbox], #dtDlgBody select").first(); if (await f.count()) await f.evaluate((e) => { if (e.type === "checkbox") e.checked = !e.checked; else e.value = e.options[e.options.length - 1].value; e.dispatchEvent(new Event("change", { bubbles: true })); });
          await page.locator(op === "cancel" ? "#dtDlgCancel" : "#dtDlgOk").click(); if (op === "cancel") may = [];
        } else if (op === "lock") await page.locator("#dtLock").evaluate((e) => e.click());
        else if (op === "hide") await page.locator("#dtHide").evaluate((e) => e.click());
        else if (op === "delete") await page.keyboard.press("Delete");
        else if (op === "arrow") await page.keyboard.press(pick(["ArrowLeft", "Shift+ArrowUp", "ArrowDown"]));
        else if (op === "copy") { await page.keyboard.press("Control+c"); await page.keyboard.press("Control+v"); const now = await read(); may = now.list.map((d) => d[0]).filter((id) => !was.list.some((d) => d[0] === id)); expect(may.length).toBe(1); }
        else if (op === "drag") { await page.mouse.move(p[0] + 1, p[1] + 1); await page.mouse.down(); await page.mouse.move(p[0] + 40, p[1] + 25, { steps: 3 }); await page.mouse.up(); }
      } else if (r < 0.72) {
        // undo then redo is where it was, to the letter
        what = "undo and redo"; await page.evaluate(() => { const T = ChartView.tools, n = JSON.stringify(T.list.map((d) => d.id)); T.undo(); window.__undid = n !== JSON.stringify(T.list.map((d) => d.id)); T.redo(); });
      } else if (r < 0.8) { what = "tf"; await show(page, coin, pick(TFS)); }
      else if (r < 0.88) { what = "coin"; model[coin] = was.list; coin = pick(COINS); await show(page, coin, pick(TFS)); await expect.poll(async () => diff((await read()).list, model[coin]), { message: `${log.join(", ")}: back on ${coin}` }).toEqual([]); log.push(coin); continue; }
      else if (r < 0.95) { what = "replay"; await page.evaluate((k) => { const c = ChartView.chart; if (!c.replay.on && c.bars.length > 60) c.replay.startAt(c.bars[c.bars.length - 40].time); c.replay.step(k); c.replay.back(1); if (k === 3) c.replay.stop(); }, 1 + Math.floor(rnd() * 3)); }
      else { what = "indicator"; await page.evaluate((k) => { const v = Indicators.values("nexus"); Indicators.set("nexus", { [k]: v[k] === false, swingLen: 5 + Math.floor(Math.random() * 20) }); }, pick(PARTS)); }
      log.push(what); if (log.length > 12) log.shift();
      const now = await read(), changed = diff(was.list, now.list);
      expect(changed.filter((id) => !may.includes(id)), `${log.join(", ")}: another drawing changed`).toEqual([]);
      const ids = now.list.map((d) => d[0]); expect(new Set(ids).size, "no id twice").toBe(ids.length);
      for (const c of COINS) if (c !== coin) expect(model[c].filter((d) => ids.includes(d[0])), `an id of ${c} on ${coin}`).toEqual([]);
    }
    model[coin] = (await read()).list;
    for (const c of COINS) await expect.poll(async () => diff((await (await fetch(`${app.url}/api/drawings?coin=${c}`)).json()).drawings.map((d) => [d.id, JSON.stringify(d)]), model[c]), { message: `${c} on the server` }).toEqual([]);
    // every step undone: the drawings of this coin go back one by one, and the other coins never move
    await page.evaluate(() => { for (let k = 0; k < 120; k++) ChartView.tools.undo(); for (let k = 0; k < 120; k++) ChartView.tools.redo(); });
    expect(diff((await read()).list, model[coin])).toEqual([]);
    expect(errors, errors.join("\n")).toEqual([]);
  });
}

// The shapes of the chart's canvas tools (web/draw-shapes.js): a stroke thinned, a straight line, the names of selections and
// numbers, the keys, and what an eraser crosses. Drawn on a chart in e2e/chart-canvas.spec.js.
// Run: node --test cockpit/tests/draw-shapes.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const S = require("../web/draw-shapes.js");

const key = (words) => { const p = words.split("+"), k = p.pop(); return { code: `Key${k}`, key: k, altKey: p.includes("Alt"), shiftKey: p.includes("Shift"), ctrlKey: false, metaKey: false }; };

test("a stroke of thousands of points is thinned under its most, keeps both ends and leaves the hand by a pixel or two", () => {
  const P = Array.from({ length: 6000 }, (_, i) => ({ x: i / 8, y: 200 + 80 * Math.sin(i / 90) })), Q = S.thin(P, 200).map((i) => P[i]); // it names the points it keeps
  assert.ok(Q.length > 10 && Q.length <= 200, String(Q.length));
  assert.deepStrictEqual([Q[0], Q.at(-1)], [P[0], P.at(-1)]);
  const off = Math.max(...P.map((p) => Math.min(...Q.slice(1).map((q, i) => S.dist(p, Q[i], q)))));
  assert.ok(off < 2.5, String(off));
  const wild = Array.from({ length: 5000 }, (_, i) => ({ x: (i * 37) % 900, y: (i * 91) % 500 }));
  assert.ok(S.thin(wild, 200).length <= 200);
  assert.strictEqual(S.thin([{ x: 1, y: 1 }], 200).length, 1);
});

test("Shift: a line at steps of 45 degrees, a circle", () => {
  const a = { x: 100, y: 100 }, flat = S.straight("trend", a, { x: 200, y: 112 }), up = S.straight("trend", a, { x: 190, y: 20 }), round = S.straight("ellipse", a, { x: 180, y: 130 });
  assert.ok(Math.abs(flat.y - 100) < 1e-6);
  assert.ok(Math.abs(Math.abs(up.x - 100) - Math.abs(up.y - 100)) < 1e-6);
  assert.ok(Math.abs(Math.abs(round.x - 100) - Math.abs(round.y - 100)) < 1e-6);
});

test("a run of candles takes the next letter on and never one given before, a number the next number", () => {
  const next = (used, most) => S.nextLetter(used, most).letter, all = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
  assert.strictEqual(next([], 0), "A");
  assert.strictEqual(next(["A", "C", "sweep"], 0), "D"); // the next letter on, never one a removed run may have had
  assert.strictEqual(next(["A"], 3), "D"); // A, B and C were given before, B and C are removed
  assert.strictEqual(next(all, 26), "AA");
  assert.strictEqual(next(all, 52), "BA");
  assert.strictEqual(S.nextNumber([]), "1");
  assert.strictEqual(S.nextNumber(["1", "3", "entry"]), "4");
});

test("every tool has a key of its own, a name, and its icon in the page", () => {
  const keys = Object.entries(S.KEYS), html = fs.readFileSync(path.join(__dirname, "..", "web", "index.html"), "utf8");
  assert.strictEqual(new Set(keys.map(([, k]) => k)).size, keys.length);
  for (const [t, k] of keys) assert.strictEqual(S.toolOf(key(k)), t, k);
  assert.ok(!S.toolOf({ ...key("Alt+T"), ctrlKey: true }));
  for (const list of Object.values(S.GROUPS)) for (const t of list) { assert.ok(S.KEYS[t], t); assert.ok(html.includes(`id="i-${S.iconOf(t)}"`), t); }
});

test("a ruler's label is on the chart only while its ruler is, and moves off the Nexus table", () => {
  const at = (x1, x2, over) => S.rulerLabel({ x1, x2, y1: 100, y2: 200 }, 120, 30, true, { width: 800, height: 400 }, over);
  assert.strictEqual(at(-300, -40), null); // scrolled off at the left
  assert.strictEqual(at(860, 990), null); // and at the right
  assert.ok(at(200, 320));
  assert.ok(at(-60, 40)); // a part of it still shows
  const table = { left: 600, right: 790, top: 0, bottom: 150 }, b = at(620, 700, table);
  assert.ok(!S.meets(b, table), JSON.stringify(b));
});

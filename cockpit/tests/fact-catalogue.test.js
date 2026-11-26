// tools/fact-catalogue.js says what the engine can say. This holds it to tools/rule-kit.js both ways, on the made up
// history: a fact of the catalogue is given by the kit with the shape, the names and the size the catalogue states, and a
// fact the kit gives is in the catalogue. A missing fact that turns up in the kit must leave the missing list.
// Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const H = require("./fixtures/known-history.js");
const T = require("../tools/history-candles.js");
const K = require("../tools/rule-kit.js");
const C = require("../tools/fact-catalogue.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-facts-"));
const built = H.build(dir), db = new DatabaseSync(built.file, { readOnly: true });
test.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const load = (tf, back) => T.load(db, "BTC", tf, built.to - back, built.to);
const whole = { b5: load("5m", 50 * H.DAY), b15: load("15m", 70 * H.DAY), b1h: load("1h", 140 * H.DAY), htf: { "4h": load("4h", 430 * H.DAY), "1d": load("1d", 610 * H.DAY), "1w": load("1w", 690 * H.DAY) } };
// every half hour of the span: enough closes for every list to fill and every name to turn up
const moments = [];
for (let t = built.from + H.DAY; t <= built.to; t += 30 * H.MIN) moments.push(t);
const reads = moments.map((t) => K.at(whole, t));

const top = C.FACTS.filter((f) => !f.each), each = C.FACTS.filter((f) => f.each);
// is the value what the catalogue says it gives. A moment is never after the close it is read at
function holds(value, gives, t, values) {
  if (gives === "price") return Number.isFinite(value) && value > 0;
  if (gives === "moment") return Number.isFinite(value) && value <= t;
  if (gives === "percent") return Number.isFinite(value) && value >= 0; // a size: a leg's or a gap's, never below zero
  if (gives === "direction") return value === 1 || value === -1 || value === 0;
  return typeof value === "string" && Array.isArray(values) && values.includes(value);
}

test("the kit gives every fact of the catalogue, and nothing the catalogue does not name", () => {
  for (const f of reads) {
    assert.deepStrictEqual(Object.keys(f).sort(), [...top.map((x) => x.name), "tf"].sort());
    assert.deepStrictEqual(Object.keys(f.tf).sort(), [...C.TIMEFRAMES].sort());
    for (const tf of C.TIMEFRAMES) assert.deepStrictEqual(Object.keys(f.tf[tf]).sort(), each.map((x) => x.name).sort(), tf);
  }
});

test("each fact has the shape, the names and the size the catalogue states", () => {
  const longest = {}, names = {}, rowsSeen = {}, topSeen = {};
  reads.forEach((f, i) => {
    const t = moments[i];
    assert.strictEqual(f.t, t, "the close it was asked at");
    for (const x of top.filter((y) => y.name !== "t")) {
      const v = f[x.name];
      if (v === null) { assert.ok(x.orNull, `${x.name} is null and the catalogue does not allow it`); continue; }
      if (x.fields) {
        assert.deepStrictEqual(Object.keys(v).sort(), Object.keys(x.fields).sort(), x.name);
        for (const [k, gives] of Object.entries(x.fields)) assert.ok(holds(v[k], gives, t), `${x.name}.${k}: ${v[k]}`);
        topSeen[x.name] = true;
        continue;
      }
      assert.ok(holds(v, x.gives, t, x.values), `${x.name}: ${v}`);
      if (x.values) (names[x.name] = names[x.name] || new Set()).add(v);
    }
    for (const tf of C.TIMEFRAMES) {
      for (const x of each) {
        const v = f.tf[tf][x.name];
        if (x.only && !x.only.includes(tf)) { assert.deepStrictEqual(v, [], `${tf} ${x.name}: given on ${x.only.join(" and ")} only`); continue; }
        if (v === null) { assert.ok(x.orNull, `${tf} ${x.name} is null and the catalogue does not allow it`); continue; }
        if (!x.fields) { assert.ok(holds(v, x.gives, t), `${tf} ${x.name}: ${v}`); rowsSeen[x.name] = true; rowsSeen[`${tf} ${x.name}`] = true; continue; }
        const rows = x.list ? v : [v];
        if (x.list) {
          assert.ok(Array.isArray(v) && v.length <= x.list, `${tf} ${x.name} holds ${v.length}, the catalogue says ${x.list} at most`);
          longest[x.name] = Math.max(longest[x.name] || 0, v.length);
        }
        for (const row of rows) {
          assert.deepStrictEqual(Object.keys(row).sort(), Object.keys(x.fields).sort(), `${tf} ${x.name}`);
          for (const [k, gives] of Object.entries(x.fields)) {
            const allowed = (x.values || {})[k];
            assert.ok(holds(row[k], gives, t, allowed), `${tf} ${x.name}.${k}: ${row[k]}`);
            if (allowed) (names[`${x.name}.${k}`] = names[`${x.name}.${k}`] || new Set()).add(row[k]);
          }
          if (x.within) assert.ok(row.at > t - x.within, `${tf} ${x.name}: ${row.at} is older than the catalogue says it keeps`);
          rowsSeen[x.name] = true;
          rowsSeen[`${tf} ${x.name}`] = true;
        }
      }
    }
  });
  // the history shows every fact with a value, fills every list to the size stated, and shows every name stated: so a
  // smaller list, a longer memory or a new name in the kit fails here
  // on every timeframe the catalogue says it is given for: a fact that is always empty on a timeframe is not given there
  // (a fact that may be null, such as a daily break in a slow history, has to be seen once, not on every timeframe)
  const said = each.filter((x) => !x.seenIn).flatMap((x) => [x.name, ...(x.orNull ? [] : (x.only || C.TIMEFRAMES).map((tf) => `${tf} ${x.name}`))]);
  const elsewhere = each.filter((x) => x.seenIn).map((x) => x.name); // shown with a value by its own test
  const seen = Object.keys(rowsSeen).filter((k) => !elsewhere.some((n) => k === n || k.endsWith(` ${n}`))).filter((k) => said.includes(k) || !each.some((x) => x.orNull && k.endsWith(` ${x.name}`)));
  assert.deepStrictEqual(seen.sort(), said.sort(), "every fact was seen with a value, on each of its timeframes");
  // a list cut to its size fills to it. A list bounded by what it holds (upTo) never passes it, and is seen with two rows
  for (const x of each.filter((y) => y.list && !y.seenIn)) {
    if (x.upTo) assert.ok(longest[x.name] >= 2 && longest[x.name] <= x.list, `${x.name}: the longest list seen, ${longest[x.name]}`);
    else assert.strictEqual(longest[x.name], x.list, `${x.name}: the longest list seen`);
  }
  for (const x of top.filter((y) => y.fields)) assert.ok(topSeen[x.name], `${x.name} was seen with a value`);
  for (const x of C.FACTS.filter((y) => !y.seenIn)) {
    if (x.gives === "word") assert.deepStrictEqual([...names[x.name]].sort(), [...x.values].sort(), x.name);
    for (const [k, allowed] of Object.entries(x.fields ? x.values || {} : {})) assert.deepStrictEqual([...names[`${x.name}.${k}`]].sort(), [...allowed].sort(), `${x.name}.${k}`);
  }
});

test("the gaps come in the order the catalogue states: the nearer edge to that timeframe's last close first", () => {
  let checked = 0;
  reads.forEach((f, i) => {
    const t = moments[i];
    for (const [tf, bars, ms] of [["15m", whole.b15, 15 * H.MIN], ["4h", whole.htf["4h"], 240 * H.MIN]]) {
      const gaps = f.tf[tf].gaps;
      if (gaps.length < 2) continue;
      const last = bars.filter((b) => b.time + ms <= t).pop().close, far = gaps.map((g) => Math.min(Math.abs(last - g.lo), Math.abs(last - g.hi)));
      for (let k = 1; k < far.length; k++) assert.ok(far[k - 1] <= far[k], `${tf} at ${t}: ${far.join(", ")}`);
      checked++;
    }
  });
  assert.ok(checked > 50, `${checked} lists of two gaps or more were checked`);
});

test("the windows of the catalogue are the kit's own", () => {
  const got = new Set();
  for (let t = built.from; t < built.from + 2 * H.DAY; t += 5 * H.MIN) got.add(K.kzOf(t));
  assert.deepStrictEqual([...got].sort(), [...C.WINDOWS].sort());
});

test("a missing fact is nowhere in what the kit gives, and every entry says what it is", () => {
  const keys = new Set();
  const walk = (v) => { if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) keys.add(k); walk(x); } };
  reads.slice(0, 40).forEach(walk);
  for (const m of C.MISSING) {
    assert.ok(!keys.has(m.name), `${m.name} is given by the kit now: take it off the missing list`);
    assert.ok(m.says && m.needs);
  }
  for (const n of C.NOT_A_FACT) assert.ok(n.says && n.why);
  const all = [...C.FACTS, ...C.MISSING, ...C.NOT_A_FACT].map((x) => x.name);
  assert.strictEqual(new Set(all).size, all.length, "one name for one thing");
});

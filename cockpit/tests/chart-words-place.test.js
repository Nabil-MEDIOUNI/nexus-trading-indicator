"use strict";
// Every kind of thing Nexus draws on a chart, and what the names and words beside it do about it. Four times in one night a word stood on a
// line nobody had told the placing of (a session's line, its box, a level under the table: 26 Dec 2026). A new kind of thing fails here
// until it is written down, and measured, how the words keep off it.
const { test } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const KNOWN = {
  "box dotted": "a session: its edges are `dotted`, its sides are `sides`",
  "line dotted session": "a session's high or low: `dotted`",
  "line dotted": "equal highs or lows: short, from turn to turn, their own name in the middle",
  "line": "a swing's leg (`slants`) or a break's own line, which its word stands beside",
  "line dashed": "a swing's leg of the chart's own timeframe: `slants`",
  "line level": "a level: `levels`",
  "label swing": "a swing's name: placed first come, first served",
  "label swing offLines": "a break's or an equal pair's word: the one that moves",
  "label right": "a level's name at the right edge",
  "band": "the EMA band: `emas`",
};
const source = fs.readFileSync(path.join(__dirname, "../web/nexus-chart.js"), "utf8");
function kinds(text) {
  const a = text.indexOf("ov.sessions.boxes"), b = text.indexOf("});", text.indexOf('type: "band"', a)); assert.ok(a > 0 && b > a, "the overlay's drawing was not found");
  return text.slice(a, b + 3).split(/items\.(?:push|unshift)\(/).slice(1).map((x) => {
    const end = x.indexOf("});"), one = end < 0 ? x : x.slice(0, end + 1), type = /type: "(\w+)"/.exec(one);
    return [type ? type[1] : "?", (/dash: "(\w+)"/.exec(one) || [])[1], (/side: "(\w+)"/.exec(one) || [])[1], ...["session", "level", "swing", "offLines"].filter((k) => one.includes(`${k}: true`))].filter(Boolean).join(" ");
  });
}
test("the words know every kind of thing Nexus draws", () => {
  const got = kinds(source); assert.ok(got.length >= 10, got.join(", "));
  assert.deepEqual([...new Set(got)].filter((k) => !KNOWN[k]), []); assert.deepEqual(Object.keys(KNOWN).filter((k) => !got.includes(k)), []);
});
test("a new kind of line or box is noticed", () => {
  for (const more of ['items.push({ type: "line", t1: 1, dash: "dashdot" });', 'items.push({ type: "box", t1: 1 });']) {
    assert.ok(kinds(source.replace("ov.sessions.boxes", `ov.sessions.boxes; ${more}`)).some((k) => !KNOWN[k]), more);
  }
});

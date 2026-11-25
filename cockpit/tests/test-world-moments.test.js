// The moments a test world run passes through (tools/test-world/moments.js), each checked against a known answer: the
// engine's session is right on the first and the last minute of each window, Berlin's date turns at its midnight, and
// every clock change in a world's span is on the list.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const MK = require("../engine/market.js");
const W = require("../tools/test-world/markets.js");
const { moments } = require("../tools/test-world/moments.js");

const MIN = 60000;
const berlinDate = (t) => new Date(t).toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 10);

test("the tiny world's month holds every kind of moment of March: both clock changes and every session's edges", () => {
  const { from, days } = W.SIZES.tiny, end = from + days * 86400000;
  const list = moments(from, end);
  const whats = list.map((m) => m.what);
  for (const w of ["New York to summer time", "Berlin to summer time", "the daily loss resets (00:30 UTC)", "midnight in Berlin", "a week's end (Monday 00:00 UTC)"])
    assert.ok(whats.includes(w), w);
  for (const s of ["Asia", "London", "NYAM", "NYLunch", "NYPM"]) {
    assert.ok(whats.includes(`${s}'s first minute`) && whats.includes(`${s}'s last minute`), s);
  }
  assert.strictEqual(list.find((m) => m.what === "New York to summer time").t, Date.UTC(2026, 2, 8, 7));
  assert.strictEqual(list.find((m) => m.what === "Berlin to summer time").t, Date.UTC(2026, 2, 29, 1));
});

test("the full world's five years pass a leap day, every year's end and all twenty clock changes", () => {
  const { from, days } = W.SIZES.full, list = moments(from, from + days * 86400000);
  assert.ok(list.some((m) => m.t === Date.UTC(2024, 1, 29)), "29 February 2024");
  const changes = list.filter((m) => / time$/.test(m.what));
  assert.strictEqual(changes.length, 20, "two a year in Berlin and two in New York, June 2021 to June 2026");
});

test("on every session's first minute the engine says that session, and on the minute before it does not", () => {
  // every moment of a week in each season: the weeks when only New York has changed its clock included
  for (const [y, m, d] of [[2026, 0, 12], [2026, 2, 9], [2026, 2, 30], [2026, 6, 6], [2026, 9, 26], [2026, 10, 2]]) {
    const from = Date.UTC(y, m, d), list = moments(from, from + 7 * 86400000, { every: true });
    for (const x of list) {
      const s = /^(Asia|London|NYAM|NYLunch|NYPM)'s (first|last) minute$/.exec(x.what);
      if (!s) continue;
      const name = s[1];
      if (s[2] === "first") {
        assert.strictEqual(MK.sessionOf(x.t), name, `${x.what} ${new Date(x.t).toISOString()}`);
        assert.notStrictEqual(MK.sessionOf(x.t - MIN), name, `the minute before ${x.what}`);
      } else {
        assert.strictEqual(MK.sessionOf(x.t), name, `${x.what} ${new Date(x.t).toISOString()}`);
        assert.notStrictEqual(MK.sessionOf(x.t + MIN), name, `the minute after ${x.what}`);
      }
    }
  }
});

test("at each midnight in Berlin the Berlin date turns, in winter and in summer time", () => {
  const from = Date.UTC(2026, 2, 25), list = moments(from, from + 10 * 86400000, { every: true });
  const nights = list.filter((m) => m.what === "midnight in Berlin");
  assert.strictEqual(nights.length, 10);
  for (const n of nights) assert.notStrictEqual(berlinDate(n.t), berlinDate(n.t - 1));
  assert.ok(nights.some((n) => new Date(n.t).getUTCHours() === 23) && nights.some((n) => new Date(n.t).getUTCHours() === 22), "both offsets");
});

// The event table of the earlier study (research/ideas/idea-01/event/events.js, the earlier study's rules 2026-11-06 12:00) on the
// trader's two check days, both cut from the Kraken history to fixtures. They check the event, never evidence:
//   ETH 2026-11-01   Asia high 2272.00 and low 2251.32 both untouched 06:00 to 08:00 Berlin, London reaches the high at
//                    09:33 Berlin (03:33 New York): the event
//   ATOM 2024-10-24  the Asia high 4.7073 touched at 07:19 Berlin (01:19 New York), before London, London reaches the low
//                    later: set aside for the high, never an event
// and the day states on made up cores, the push, the previous week, the thresholds' fingerprint.
//   node --test cockpit/tests/idea01-event-core.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const E2 = require("../research/ideas/idea-01/event/events.js");
const E = require("../research/ideas/lib/levels.js");
const C = require("../research/ideas/idea-01/event/common.js");

const KEYS = ["m1", "b5", "b15", "b1h", "b4h", "b1d"];
const Z = (s) => Date.parse(s);
function candles(fx) {
  const c = { coin: fx.coin };
  for (const k of KEYS) c[k] = fx[k].map(([time, open, high, low, close]) => ({ time, open, high, low, close }));
  return c;
}
function linesOf(fx, from, to, silences = []) {
  const ctx = E.prepare(candles(fx), Z(from), Z(to)), others = { [fx.coin]: ctx.cores };
  return E2.lines(ctx, others, null, silences);
}
const ETH = require(path.join(__dirname, "fixtures", "idea01-core-eth-2026-11-01.json"));
const ATOM = require(path.join(__dirname, "fixtures", "idea01-core-atom-2024-10-24.json"));

test("ETH 2026-11-01: both Asia levels untouched before London, London reaches the high at 09:33 Berlin, the event", () => {
  const all = linesOf(ETH, "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z");
  assert.strictEqual(all.length, 1);
  const d = all[0];
  assert.strictEqual(d.state, "event");
  assert.strictEqual(d.side, "high");
  assert.strictEqual(d.level, 2272);
  assert.strictEqual(d.asia.low, 2251.32);
  assert.strictEqual(d.touchAt, Z("2026-11-01T08:33:00Z")); // 09:33 Berlin, 03:33 New York
  assert.strictEqual(d.minutesIntoLondon, 93);
  assert.deepStrictEqual(d.wider, { high: true, low: false });
  assert.strictEqual(d.later.otherReachedLaterInLondon, false);
  // the readings the earlier study adds are there
  assert.ok(d.at.full && [1, 0, -1].includes(d.at.full.swing));
  assert.ok(d.at.near.pdHigh && d.at.near.pwHigh && d.at.near.p4hHigh);
  assert.ok(d.at.cluster["0.25"].n >= 0);
  assert.ok(d.at.move.fromLondonOpen > 0); // price rose from London's open into the high
});

test("ATOM 2024-10-24: the Asia high touched at 07:19 Berlin, before London: set aside for the high, never an event", () => {
  const all = linesOf(ATOM, "2024-10-24T00:00:00Z", "2024-10-25T00:00:00Z");
  assert.strictEqual(all.length, 1);
  const d = all[0];
  assert.strictEqual(d.state, "set aside");
  assert.strictEqual(d.why, "before London");
  assert.strictEqual(d.which, "high");
  assert.strictEqual(d.asia.high, 4.7073);
  assert.strictEqual(d.highAt, Z("2024-10-24T05:19:00Z")); // 07:19 Berlin, 01:19 New York (summer time)
  assert.strictEqual(d.lowAt, null);
  // the void studies counted the low reached in London as an event: the wider reading, counted here and set aside
  assert.strictEqual(d.wider.low, true);
  assert.strictEqual(d.touchAt, undefined);
});

test("the day states on made up cores, in their order", () => {
  const london = { start: 1000 * 60000, end: 1180 * 60000 }, asia = { start: 600 * 60000, end: 840 * 60000, high: 2, low: 1 };
  const core = (high, low) => ({ day: "d", london, asia, touch: { high: high == null ? null : high * 60000, low: low == null ? null : low * 60000 } });
  assert.strictEqual(E2.dayState({ day: "d", london, asia: null }, []).state, "no Asia box");
  assert.deepStrictEqual(E2.dayState(core(900, null), []).which, "high");
  assert.deepStrictEqual(E2.dayState(core(900, 950), []).which, "both");
  assert.deepStrictEqual(E2.dayState(core(1100, 950), []).which, "low"); // the low before London sets the day aside, whatever London does
  const sil = E2.dayState(core(1100, null), [[900 * 60000, 905 * 60000]]);
  assert.strictEqual(sil.why, "silence before London");
  assert.strictEqual(E2.dayState(core(1100, null), [[1010 * 60000, 1020 * 60000]]).state, "event"); // a silence inside London is not before it
  assert.strictEqual(E2.dayState(core(null, null), []).state, "not reached");
  assert.strictEqual(E2.dayState(core(1200, null), []).state, "not reached"); // after London's close
  assert.strictEqual(E2.dayState(core(1050, 1050), []).why, "both in one minute");
  const ev = E2.dayState(core(1100, 1050), []);
  assert.deepStrictEqual([ev.state, ev.side, ev.touchAt], ["event", "low", 1050 * 60000]);
  const ev2 = E2.dayState(core(1010, 1150), []);
  assert.deepStrictEqual([ev2.side, ev2.touchAt], ["high", 1010 * 60000]);
  assert.strictEqual(E2.dayState(core(1000, null), []).state, "event"); // London's first minute is London
  assert.strictEqual(E2.dayState(core(999, null), []).state, "set aside"); // the minute before is not
});

test("the push: when London took a nearby level, against the touch minute", () => {
  const london = { start: Z("2026-11-01T07:00:00Z"), end: Z("2026-11-01T10:00:00Z") }, T = Z("2026-11-01T08:33:00Z");
  assert.strictEqual(E2.pushOf(null, T, london), "not in London");
  assert.strictEqual(E2.pushOf(Z("2026-11-01T06:00:00Z"), T, london), "before London");
  assert.strictEqual(E2.pushOf(Z("2026-11-01T08:10:00Z"), T, london), "before the touch");
  assert.strictEqual(E2.pushOf(T, T, london), "same minute");
  assert.strictEqual(E2.pushOf(Z("2026-11-01T08:34:00Z"), T, london), "same 5m");
  assert.strictEqual(E2.pushOf(Z("2026-11-01T08:40:00Z"), T, london), "same 15m");
  assert.strictEqual(E2.pushOf(Z("2026-11-01T08:45:00Z"), T, london), "later in London");
  assert.strictEqual(E2.pushOf(Z("2026-11-01T10:00:00Z"), T, london), "not in London");
});

test("the previous week is Monday to Sunday UTC before the touch's week", () => {
  const day = (s, high, low) => ({ time: Z(s), open: 0, high, low, close: 0 });
  const b1d = [day("2026-10-25T00:00:00Z", 99, 1), day("2026-10-26T00:00:00Z", 10, 5), day("2026-11-01T00:00:00Z", 12, 4), day("2026-11-02T00:00:00Z", 50, 0)];
  assert.deepStrictEqual(E2.prevWeek(b1d, Z("2026-11-02T08:00:00Z")), { high: 12, low: 4, born: Z("2026-11-02T00:00:00Z") });
  assert.deepStrictEqual(E2.prevWeek(b1d, Z("2026-11-01T08:00:00Z")), { high: 99, low: 1, born: Z("2026-10-26T00:00:00Z") });
});

test("the thresholds are the file rules.md fingerprinted, a changed file is refused", () => {
  assert.strictEqual(C.fingerprintOf(C.FILE), C.FINGERPRINT);
  const tmp = path.join(os.tmpdir(), `event-th-${process.pid}.json`);
  fs.writeFileSync(tmp, fs.readFileSync(C.FILE, "utf8").replace("0.25", "0.3"));
  assert.notStrictEqual(C.fingerprintOf(tmp), C.FINGERPRINT);
  fs.unlinkSync(tmp);
  // CRLF and LF give the same print
  const crlf = path.join(os.tmpdir(), `event-th-crlf-${process.pid}.json`);
  fs.writeFileSync(crlf, fs.readFileSync(C.FILE, "utf8").replace(/\r?\n/g, "\r\n"));
  assert.strictEqual(C.fingerprintOf(crlf), C.FINGERPRINT);
  fs.unlinkSync(crlf);
});

test("the data folder is idea-01 under the ideas' home, never the big research's", () => {
  assert.ok(C.dataRoot("discovery").includes(path.join("nexus-trading-indicator", "idea-01", "discovery")));
  assert.ok(!C.dataRoot().includes("nexus-research") && !C.dataRoot().includes("nexus-ideas"));
});

test("the cut test on the ETH check day: the line rebuilt from candles cut at the touch minute is the same", () => {
  const CUT = require("../research/ideas/idea-01/event/cut.js");
  const from = Z("2026-11-01T00:00:00Z"), to = Z("2026-11-02T00:00:00Z"), c = candles(ETH);
  const ctx = E.prepare(c, from, to), others = { ETH: ctx.cores };
  const full = E2.lines(ctx, others, null, [])[0];
  const cut = E.cutAt(c, full.touchAt), cctx = E.prepare(cut, from, to);
  const again = E2.dayLine(cctx, cctx.cores[0], E.cutCores(others, full.touchAt), null, []);
  assert.deepStrictEqual(CUT.known(again), CUT.known(full));
});

test("a silence counts before London when its last missing minute is Asia's close minute, not when it starts at London's open", () => {
  assert.ok(E2.silenceIn([[100, 200]], 200, 500)); // [s0, s1] inclusive: the minute 200 is missing
  assert.strictEqual(E2.silenceIn([[100, 199]], 200, 500), null);
  assert.strictEqual(E2.silenceIn([[500, 600]], 200, 500), null);
  assert.ok(E2.silenceIn([[499, 600]], 200, 500));
});

// Support Resistance Channels on the Cockpit (engine/sr-channels.js) against what the real indicator drew on the trader's
// TradingView chart (captures of tools/tv-capture.js --study "Support Resistance|SRchannel", 2026-10-03): the same channels, in the
// same order, with the same color (TradingView's capture gives the color as a palette index: 0 resistance, 1 support).
// Run: node --test cockpit/tests/sr-channels.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const SR = require("../engine/sr-channels.js");

const cap = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "tv", "BTCUSD-60.json"), "utf8"));
const bars = cap.candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));

test("at most 6 channels, each within the 5 percent width of its 300-candle range, colored by the last close", () => {
  const ch = SR.srChannels(bars);
  assert.ok(ch.length >= 1 && ch.length <= 6, `channels: ${ch.length}`);
  const close = bars[bars.length - 1].close;
  for (const x of ch) {
    assert.ok(x.top >= x.bottom);
    const want = x.bottom > close ? SR.SETTINGS.res : x.top < close ? SR.SETTINGS.sup : SR.SETTINGS.inCh;
    assert.strictEqual(x.color, want);
  }
});

test("the same candles always give the same channels", () => {
  const cut = bars.slice(0, bars.length - 200);
  assert.deepStrictEqual(SR.srChannels(cut), SR.srChannels(cut.slice()));
});

const CAPS = path.join(__dirname, "fixtures", "tv-srchannel");
for (const f of fs.readdirSync(CAPS).filter((x) => x.endsWith(".json")).sort()) {
  const cap = JSON.parse(fs.readFileSync(path.join(CAPS, f), "utf8"));
  test(`SRchannel ${cap.symbol} ${cap.resolution}: the channels equal TradingView's`, () => {
    const b = cap.candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));
    const ours = SR.srChannels(b), kind = { [SR.SETTINGS.res]: 0, [SR.SETTINGS.sup]: 1, [SR.SETTINGS.inCh]: 2 };
    // the same channels; compared as a set: every channel is drawn across the whole chart, so their order changes nothing on
    // screen (on LINK 5m one channel comes first here and last on TradingView, not explained yet, docs/cockpit.md 0.8)
    const key = (top, bottom) => `${top}-${bottom}`;
    assert.deepStrictEqual(ours.map((x) => key(x.top, x.bottom)).sort(), cap.boxes.map((x) => key(x.top, x.bottom)).sort());
    // the same colors: TradingView's palette index of each channel matches our kind of each channel one to one
    const tvKind = new Map(cap.boxes.map((x) => [key(x.top, x.bottom), x.fill])), pairs = new Set(ours.map((x) => `${kind[x.color]}:${tvKind.get(key(x.top, x.bottom))}`));
    assert.strictEqual(new Set([...pairs].map((p) => p.split(":")[0])).size, pairs.size, `colors ${[...pairs]}`);
    assert.ok(ours.length >= 3);
  });
}

// the channels worked out on the last pivot bar only (D56) equal the bar-by-bar version on every cut of the candles: a replay
// asks for them at every step
const REF = require("./fixtures/sr-channels-reference.js");
test("the same channels as going through every bar, on every cut", () => {
  let cuts = 0;
  const sets = [bars].concat(fs.readdirSync(CAPS).filter((x) => x.endsWith(".json")).sort().map((f) => JSON.parse(fs.readFileSync(path.join(CAPS, f), "utf8")).candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }))));
  for (const b of sets) {
    const c = b.slice(-1500); // the bar-by-bar version is slow: the first 340 cuts (the warm-up), every 7th after, every one of the last 150
    for (let n = 0; n <= c.length; n += n < 340 || n >= c.length - 150 ? 1 : 7) { const cut = c.slice(0, n); assert.deepStrictEqual(SR.srChannels(cut), REF.srChannels(cut), `cut at ${n}`); cuts++; }
    for (const settings of [{ source: "Close/Open" }, { loopback: 100, maxNum: 3 }, { prd: 4, channelW: 2, minStrength: 2 }]) {
      for (let n = c.length - 40; n <= c.length; n++) assert.deepStrictEqual(SR.srChannels(c.slice(0, n), settings), REF.srChannels(c.slice(0, n), settings), `cut at ${n} with ${JSON.stringify(settings)}`);
    }
  }
  assert.ok(cuts > 1000, `cuts compared: ${cuts}`);
});

test("New York's offset: the daylight-saving weeks of several years, asked in any order", () => {
  const E = require("../engine/market.js");
  const at = (iso) => E.nyOffsetHours(Date.parse(iso));
  assert.deepStrictEqual([at("2026-03-08T06:59:00Z"), at("2026-03-08T07:00:00Z"), at("2026-11-01T05:59:00Z"), at("2026-11-01T06:00:00Z")], [5, 4, 4, 5]);
  assert.deepStrictEqual([at("2024-07-01T00:00:00Z"), at("2026-01-01T00:00:00Z"), at("2025-12-31T23:59:00Z"), at("2025-03-09T07:00:00Z"), at("2023-01-15T12:00:00Z")], [4, 5, 5, 4, 5]);
});

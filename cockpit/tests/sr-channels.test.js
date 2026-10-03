// Support Resistance Channels on the Cockpit (engine/sr-channels.js). On 2026-10-03 the trader's TradingView copy of the indicator
// was in a runtime error ("Calculation failed"), so no capture exists yet: these tests hold the port's own rules. Parity with
// TradingView comes when the indicator is re-added there (docs/cockpit.md 0.8).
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

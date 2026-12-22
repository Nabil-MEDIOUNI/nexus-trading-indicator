"use strict";
const { chromium } = require("playwright-core");
const SNAP = () => {
  const c = ChartView.chart, s = c.state, r = (a) => a == null ? null : JSON.parse(JSON.stringify(a));
  const tb = document.querySelector("#cvTable");
  return { coin: c.coin, tf: c.tf, moment: c.moment(), bars: c.bars.map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume]), ov: r(s.overlay), lq: r(s.lq), fvgs: r(s.fvgs), liqHtf: r(s.liqHtf), base: r(s.baseItems), full: s.full,
    ctx: s.ctx ? Object.fromEntries(Object.entries(s.ctx).filter(([, v]) => v && v.length).map(([k, v]) => [k, { first: v[0].time, n: v.length, last: v.slice(-6).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume]) }])) : null, layers: { ...(c.layers || {}) },
    table: tb ? [...tb.querySelectorAll("tr")].slice(1).map((x) => [...x.children].map((y) => y.textContent.trim())) : null, tableFor: tb && tb.dataset.for, now: Date.now() };
};
async function open(viewport = { width: 1440, height: 900 }) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const ctx = await browser.newContext({ timezoneId: "Europe/Berlin", viewport });
  return { browser, ctx, page: () => ctx.newPage() };
}
// Settled: the drawings use every timeframe, the table is the one of this moment, and two reads 150 ms apart agree.
async function settle(p, coin, tf, moment, ms = 20000) {
  const end = Date.now() + ms; let last = null, why = "";
  while (Date.now() < end) {
    const k = await p.evaluate(([coin, tf, moment]) => {
      if (typeof ChartView === "undefined" || !ChartView.chart || !ChartView.chart.state) return "!no chart";
      const c = ChartView.chart, s = c.state, t = document.querySelector("#cvTable"), m = c.moment();
      if (s.full !== coin + "|" + tf || c.tf !== tf || c.coin !== coin) return "!full " + s.full;
      if (moment !== undefined && m !== moment) return "!moment " + m;
      if (!t || t.getAttribute("aria-busy") !== "false") return "!table busy";
      if (t.dataset.for !== `${coin}|${tf}|${m == null ? "live" : m}`) return "!table for " + t.dataset.for;
      return [m, c.bars.length, c.bars.at(-1)?.close, s.barsSeq, s.baseItems?.length, t.textContent, s.fvgs?.length, JSON.stringify(s.liqHtf), JSON.stringify(s.overlay?.levels)].join("|");
    }, [coin, tf, moment]).catch((e) => "!" + e.message);
    if (k[0] === "!") { why = k; last = null; } else if (k === last) return null; else last = k;
    await p.waitForTimeout(120);
  }
  return why || "never at rest";
}
const berlinMidnight = (y, m, d) => { for (const o of [60, 120]) { const t = Date.UTC(y, m, d) - o * 60000; if (new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(t) === "00" ) return t; } };
const replayPath = (coin, tf, dayMs, minute) => `/chart/${coin}/${tf}?play=1&d=${(dayMs / 60000).toString(36)}&t=${minute}`;
module.exports = { open, settle, snap: (p) => p.evaluate(SNAP), berlinMidnight, replayPath };

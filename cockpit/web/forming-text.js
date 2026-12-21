// What the alert says for a one-order card (autolab/questioner/forming.md, change 3): a plan of tools/condition-live.js
// is one limit order he sets himself on Kraken. When it forms, the alert names the side, the level, the stop, the target,
// the R to the target, the Berlin minute it formed and the latest it stands. When the price comes near (the trader's near
// setting), a second alert says how far it is. A plan read again on a new day says where it moved from. Word for word
// the same as the server's (server/notify.py, forming_title and forming_detail): tests/forming-text.test.js and
// tests/test_forming_text.py hold both to one list of exact strings.
//   NexusFormingText.oneOrder(row)               true for a row whose plan is a limit or a stop order with its three levels
//   NexusFormingText.title(row, step)            step "next" (it formed) or "near"
//   NexusFormingText.detail(row, step, family)
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusFormingText = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const ok = (x) => typeof x === "number" && Number.isFinite(x);
  const px = (p) => String(+(+p).toPrecision(6));
  const round = (x, n) => Math.floor(x * 10 ** n + 0.5) / 10 ** n;
  const parts = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return { hm: `${p.hour}:${p.minute}`, date: `${p.day} ${p.month}`, ymd: `${p.year} ${p.month} ${p.day}` };
  };
  function oneOrder(f) {
    const p = (f && f.plan) || {};
    return (p.key === "limit" || p.key === "stop") && ok(p.entry) && ok(p.stop) && ok(p.target) && p.entry !== p.stop;
  }
  const who = (f) => `${f.coin} ${f.side === 1 ? "long" : "short"}`;
  // a limit, or a stop entry (a buy stop above the price, a sell stop below it: setups/near7)
  const order = (f) => `${f.side === 1 ? "buy" : "sell"} ${f.plan.key === "stop" ? "stop" : "limit"}`;
  function title(f, step) {
    const p = f.plan;
    return step === "near" ? `${who(f)}: price near the ${order(f)} at ${px(p.entry)}` : `${who(f)}: set a ${order(f)} at ${px(p.entry)}`;
  }
  function detail(f, step, family) {
    const p = f.plan, out = [];
    if (step === "near" && ok(p.nearPrice) && ok(p.nearMin)) {
      const m = Math.max(1, Math.round(p.nearMin));
      out.push(`Price ${px(p.nearPrice)} is about ${m} ${m === 1 ? "minute" : "minutes"} away${ok(p.nearAtr) ? `, ${round(p.nearAtr, 1)} ATR of the 5m` : ""}.`);
    }
    if (ok(p.movedFrom)) out.push(`Plan moved from ${px(p.movedFrom)} to ${px(p.entry)}.`);
    const r = round(Math.abs(p.target - p.entry) / Math.abs(p.entry - p.stop), 2);
    out.push(`Stop ${px(p.stop)}, target ${px(p.target)}, ${r}R to target.`);
    if (ok(p.formedAt)) {
      const a = parts(p.formedAt), z = ok(p.endsBy) ? parts(p.endsBy) : null;
      out.push(`Plan formed at ${a.hm} Berlin${z ? `, stands until ${z.hm}${z.ymd === a.ymd ? "" : ` on ${z.date}`} at the latest` : ""}.`);
    }
    if (family) out.push(family);
    return out.join(" ");
  }
  return { oneOrder, title, detail };
});

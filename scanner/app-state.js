// The page state that lives in the address bar: one schema, one reader, one writer. Pure, no DOM.
// The address bar is the single source of truth for what you see (tab, list, filters, sort, open trade, chart timeframe), so a refresh,
// a shared link and the browser Back and Forward buttons all come back to the same screen. Anything invalid falls back to its default.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusState = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const TABS = ["live", "backtest"], VIEWS = ["live", "journaled"], OUTCOMES = ["win", "loss", "breakeven"], TFS = ["5m", "15m", "1h", "4h", "1d"];
  const DEFAULTS = Object.freeze({ tab: "live", view: "live", q: "", outcome: "", coin: "", trade: "", tf: "15m", sl: "time.-1", sj: "time.-1" });
  const KEYS = ["tab", "view", "q", "outcome", "coin", "trade", "tf", "sl", "sj"]; // the order they are written in

  const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);

  // A sort is "column.direction", for example time.-1. sortIds (optional) lists the columns that exist.
  function sortOf(v, sortIds, fallback) {
    const m = /^([a-z]{1,12})\.(-?1)$/.exec(String(v || ""));
    if (!m || (sortIds && !sortIds.includes(m[1]))) return fallback;
    return m[1] + "." + m[2];
  }
  const parseSort = (s) => { const [id, dir] = s.split("."); return { id, dir: +dir }; };
  const formatSort = (o) => `${o.id}.${o.dir === -1 ? -1 : 1}`;

  // ctx: { coins: [watchlist], sortIds: [sortable column ids] }
  function parseHash(hash, ctx) {
    ctx = ctx || {};
    const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
    const pick = (k, allowed, d) => (allowed.includes(p.get(k)) ? p.get(k) : d);
    const coin = clean(p.get("coin"), 12).toUpperCase();
    return {
      tab: pick("tab", TABS, DEFAULTS.tab), view: pick("view", VIEWS, DEFAULTS.view),
      q: clean(p.get("q"), 80).trim(), outcome: pick("outcome", OUTCOMES, ""),
      coin: !ctx.coins || ctx.coins.includes(coin) ? coin : "",
      trade: clean(p.get("trade"), 300), tf: pick("tf", TFS, DEFAULTS.tf),
      sl: sortOf(p.get("sl"), ctx.sortIds, DEFAULTS.sl), sj: sortOf(p.get("sj"), ctx.sortIds, DEFAULTS.sj),
    };
  }

  // Only what differs from the defaults is written. The journal filters only count on the Journaled list, the sort of a list only on that list.
  function serialize(state) {
    const s = Object.assign({}, DEFAULTS, state), p = new URLSearchParams();
    for (const k of KEYS) {
      if ((k === "q" || k === "outcome" || k === "coin") && s.view !== "journaled") continue;
      if (k === "tf" && !s.trade) continue;
      if (k === "sl" && s.view !== "live") continue;
      if (k === "sj" && s.view !== "journaled") continue;
      if (s[k] !== DEFAULTS[k]) p.set(k, s[k]);
    }
    if (s.tab === "backtest") { p.delete("view"); p.delete("q"); p.delete("outcome"); p.delete("coin"); p.delete("sl"); p.delete("sj"); }
    const out = p.toString();
    return out ? "#" + out : "";
  }

  // "push" when the change is a place the trader would want Back to return to: another tab, another list, a trade opened. Everything else replaces.
  function navKind(prev, next) {
    if (!prev) return "replace";
    if (prev.tab !== next.tab || prev.view !== next.view) return "push";
    if (next.trade && next.trade !== prev.trade) return "push";
    return "replace";
  }

  const same = (a, b) => KEYS.every((k) => (a[k] || DEFAULTS[k]) === (b[k] || DEFAULTS[k]));

  return { parseHash, serialize, navKind, same, parseSort, formatSort, DEFAULTS, TABS, VIEWS, OUTCOMES, TFS };
});

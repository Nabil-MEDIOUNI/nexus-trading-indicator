// The page state that lives in the address bar: one schema, one reader, one writer. Pure, no DOM.
// The address bar is the single source of truth for what you see (tab, list, filters, sort, open trade, chart timeframe), so a refresh,
// a shared link and the browser Back and Forward buttons all come back to the same screen. Anything invalid falls back to its default.
//   view   enter (Enter now), open (Open) or history (History)
//   q, coin, exit, src, lesson   the History filters: search text, coin, exit kind (stop or target), source (auto, taken or
//                        missed), lesson (good, slop, improvable, normal)
//   se, so, sh           the sort of each list, "column.direction"
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusUrlState = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const TABS = ["live", "backtest", "progress"], VIEWS = ["enter", "open", "history"], EXITS = ["stop", "target"], SOURCES = ["auto", "taken", "missed"], TFS = ["1m", "5m", "15m", "1h", "4h", "1d"];
  const DEFAULTS = Object.freeze({ tab: "live", view: "enter", q: "", coin: "", exit: "", src: "", lesson: "", trade: "", tf: "15m", se: "rank.1", so: "time.-1", sh: "time.-1" });
  const KEYS = ["tab", "view", "q", "coin", "exit", "src", "lesson", "trade", "tf", "se", "so", "sh"]; // the order they are written in
  const SORT_OF_VIEW = { enter: "se", open: "so", history: "sh" };
  const HISTORY_ONLY = ["q", "coin", "exit", "src", "lesson"];

  const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);

  // A sort is "column.direction", for example time.-1. sortIds (optional) lists the columns that exist.
  function sortOf(v, sortIds, fallback) {
    const m = /^([a-z]{1,12})\.(-?1)$/.exec(String(v || ""));
    if (!m || (sortIds && !sortIds.includes(m[1]))) return fallback;
    return m[1] + "." + m[2];
  }
  const parseSort = (s) => { const [id, dir] = s.split("."); return { id, dir: +dir }; };
  const formatSort = (o) => `${o.id}.${o.dir === -1 ? -1 : 1}`;

  // ctx: { coins: [watchlist], sortIds: { enter: [...], open: [...], history: [...] } (sortable column ids per list) }
  function parseHash(hash, ctx) {
    ctx = ctx || {};
    const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
    const pick = (k, allowed, d) => (allowed.includes(p.get(k)) ? p.get(k) : d);
    const coin = clean(p.get("coin"), 12).toUpperCase(), ids = ctx.sortIds || {};
    return {
      tab: pick("tab", TABS, DEFAULTS.tab), view: pick("view", VIEWS, DEFAULTS.view),
      q: clean(p.get("q"), 80).trim(), coin: !ctx.coins || ctx.coins.includes(coin) ? coin : "",
      exit: pick("exit", EXITS, ""), src: pick("src", SOURCES, ""), lesson: pick("lesson", ["good", "slop", "improvable", "normal"], ""),
      trade: clean(p.get("trade"), 300), tf: pick("tf", TFS, DEFAULTS.tf),
      se: sortOf(p.get("se"), ids.enter, DEFAULTS.se), so: sortOf(p.get("so"), ids.open, DEFAULTS.so), sh: sortOf(p.get("sh"), ids.history, DEFAULTS.sh),
    };
  }

  // Only what differs from the defaults is written. The filters only count on History, the sort of a list only on that list.
  function serialize(state) {
    const s = Object.assign({}, DEFAULTS, state), p = new URLSearchParams();
    for (const k of KEYS) {
      if (HISTORY_ONLY.includes(k) && s.view !== "history") continue;
      if (k === "tf" && !s.trade) continue;
      if (["se", "so", "sh"].includes(k) && SORT_OF_VIEW[s.view] !== k) continue;
      if (s[k] !== DEFAULTS[k]) p.set(k, s[k]);
    }
    if (s.tab === "backtest" || s.tab === "progress") for (const k of ["view", ...HISTORY_ONLY, "se", "so", "sh"]) p.delete(k);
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

  return { parseHash, serialize, navKind, same, parseSort, formatSort, DEFAULTS, TABS, VIEWS, EXITS, SOURCES, TFS, SORT_OF_VIEW };
});

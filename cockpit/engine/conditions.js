// The Nexus features of a setup at its trigger, as short names, so the detector, the backtest and the edge search speak the
// same language. Every name reads against the trade: "h4-with" is the 4H swing pointing the way of the trade.
//
//   featuresOf(s, cuts)   s: a setup (dir, grade, sess, styleId, execTf, facts, confluences). Returns an array of names:
//     d-, h4-, h1- with/against      the Daily, 4H and 1H swing structure
//     h4int-, h1int-, int15-, int5-  the internal structure (the CHoCH / BOS state) of 4H, 1H, 15m, 5m
//     ema15-, ema5-, ema4h-          the EMA channel (with, against; ema4h can also be flat)
//     htf-0 .. htf-3                 how many of Daily, 4H and 1H swing are with the trade
//     trend4h-, trend1h-             clean, mixed or choppy (efficiency ratio terciles)
//     vol-                           calm, normal or wild (the coin's own ATR rank)
//     impulse-strong, impulse-weak   the trigger candle's body against the average candle
//     grade-A+, grade-A, kz-London, kz-NYAM, kz-NYPM, style-<id>, long, short, tf-5m, tf-15m
//     kzreact- with/against/both/inside  how this killzone reacted to the previous one (for the trade, against it, both sides, inside)
//     prevkz- with/against/mid       where the previous killzone closed, seen from the trade
//     volume-high, volume-low        the trigger candle's volume against the 20 before it
//     rsi-cross50                    the trigger candle closes RSI 14 across 50 in the trade direction (was on the other side before)
//     rsidiv-regular-with/against    a real regular RSI divergence (reversal read), still fresh at the trigger, for or against the trade
//     rsidiv-hidden-with/against     a real hidden RSI divergence (continuation read), still fresh at the trigger, for or against the trade
//     rsidiv-tight, rsidiv-wide      how close together the two RSI pivots of that divergence are (closer: a faster, more reliable read)
//     volume-back-stronger           in the killzone, more volume per 15m candle on the move back from the extreme than on the leg into it
//     sweep-at-level                 the sweep reached a previous Daily or 4H level
//     prev-closed-away               the previous killzone closed away from the swept side
//   matches(names, rule)   rule: "a&b&c" (all must hold)
//   passes(names, o)       o.onlyWhen: rules, at least one must hold (none = no filter); o.skipWhen: names, none may hold
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusConditions = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const CUTS = { er4h: [0.13, 0.31], er1h: [0.12, 0.28], volRank: [0.33, 0.65] };
  const rel = (v, dir) => (v === dir ? "with" : v === -dir ? "against" : v === 0 ? "flat" : null);
  const tercile = (v, c, names) => (!Number.isFinite(v) ? null : v < c[0] ? names[0] : v < c[1] ? names[1] : names[2]);

  function featuresOf(s, cuts) {
    const k = Object.assign({}, CUTS, cuts || {}), f = s.facts || {}, dir = s.dir, out = [];
    const add = (prefix, v) => { if (v) out.push(prefix + "-" + v); };
    add("d", rel(f.dSw, dir)); add("h4", rel(f.h4Sw, dir)); add("h1", rel(f.h1Sw, dir));
    add("h4int", rel(f.h4Int, dir)); add("h1int", rel(f.h1Int, dir)); add("int15", rel(f.int15, dir)); add("int5", rel(f.int5, dir));
    add("ema15", rel(f.ema15, dir)); add("ema5", rel(f.ema5, dir)); add("ema4h", rel(f.ema4h, dir));
    if ([f.dSw, f.h4Sw, f.h1Sw].every((v) => v !== undefined)) out.push("htf-" + [f.dSw, f.h4Sw, f.h1Sw].filter((v) => v === dir).length);
    add("trend4h", tercile(f.er4h, k.er4h, ["choppy", "mixed", "clean"]));
    add("trend1h", tercile(f.er1h, k.er1h, ["choppy", "mixed", "clean"]));
    add("vol", tercile(f.volRank, k.volRank, ["calm", "normal", "wild"]));
    if (Number.isFinite(f.impulse)) { if (f.impulse >= 1.5) out.push("impulse-strong"); else if (f.impulse < 0.7) out.push("impulse-weak"); }
    if (s.grade === "A+" || s.grade === "A") out.push("grade-" + s.grade);
    if (s.sess) out.push("kz-" + s.sess);
    if (s.styleId) out.push("style-" + s.styleId);
    out.push(dir === 1 ? "long" : "short");
    if (s.execTf) out.push(s.execTf === "m5" ? "tf-5m" : "tf-15m");
    if (s.preOpen) out.push("preopen-" + s.preOpen); // sweeps: where the level broke, inside the killzone or before it opened
    // the killzones against each other: how this one reacted to the previous one, and where the previous one closed
    const sc = s.scenario || "";
    const fitsDir = (d) => (d === 1 ? sc === "broke high, holding" || sc === "swept low, back inside" : sc === "broke low, holding" || sc === "swept high, back inside");
    if (sc) out.push(fitsDir(dir) ? "kzreact-with" : fitsDir(-dir) ? "kzreact-against" : sc === "both sides" ? "kzreact-both" : "kzreact-inside");
    if (Number.isFinite(s.prevCloseLoc)) { const loc = dir === 1 ? s.prevCloseLoc : 1 - s.prevCloseLoc; out.push(loc > 2 / 3 ? "prevkz-with" : loc < 1 / 3 ? "prevkz-against" : "prevkz-mid"); }
    // volume of the trigger candle against the 20 before it
    const vb = dir === 1 ? f.volBackLong : f.volBackShort;
    if (Number.isFinite(vb)) out.push(vb > 1 ? "volume-back-stronger" : "volume-back-weaker");
    if (Number.isFinite(f.rsi) && Number.isFinite(f.rsiPrev) && (f.rsi - 50) * dir > 0 && (f.rsiPrev - 50) * dir <= 0) out.push("rsi-cross50");
    if (f.rsiDiv) { out.push(`rsidiv-${f.rsiDiv.kind}-${f.rsiDiv.dir === dir ? "with" : "against"}`); out.push(`rsidiv-${f.rsiDiv.spacingKind}`); }
    if (Number.isFinite(f.volRatio)) { if (f.volRatio >= 1.5) out.push("volume-high"); else if (f.volRatio < 0.7) out.push("volume-low"); }
    const conf = s.confluences || [];
    if (conf.includes("sweep reached a previous Daily or 4H level")) out.push("sweep-at-level");
    if (conf.includes("previous killzone closed away from the swept side")) out.push("prev-closed-away");
    return out;
  }
  const matches = (names, rule) => String(rule).split("&").every((x) => !x || names.includes(x));
  function passes(names, o) {
    const only = (o && o.onlyWhen) || [], skip = (o && o.skipWhen) || [];
    if (skip.some((x) => matches(names, x))) return false; // a skip can be one name or several joined with &
    return !only.length || only.some((r) => matches(names, r));
  }
  // Plain words for a name and a rule, for the Progress page and the reports.
  const TF = { d: "Daily swing", h4: "4H swing", h1: "1H swing", h4int: "4H internal structure", h1int: "1H internal structure", int15: "15m internal structure", int5: "5m internal structure", ema15: "15m EMA", ema5: "5m EMA", ema4h: "4H EMA", trend4h: "4H trend", trend1h: "1H trend", vol: "volatility" };
  const WORDS = { "htf-0": "Daily, 4H and 1H swing all against the trade", "htf-1": "one of Daily, 4H and 1H swing with the trade", "htf-2": "two of Daily, 4H and 1H swing with the trade", "htf-3": "Daily, 4H and 1H swing all with the trade",
    "impulse-strong": "a strong trigger candle", "impulse-weak": "a weak trigger candle", "grade-A+": "grade A+", "grade-A": "grade A", "kz-London": "London", "kz-NYAM": "NY AM", "kz-NYPM": "NY PM", long: "longs", short: "shorts",
    "tf-5m": "confirmed on 5m", "tf-15m": "confirmed on 15m", "sweep-at-level": "the sweep reached a previous Daily or 4H level", "prev-closed-away": "the previous killzone closed away from the swept side",
    "kzreact-with": "the killzone reacted to the previous one in the trade's favour", "kzreact-against": "the killzone reacted against the trade", "kzreact-both": "the killzone took both sides of the previous one", "kzreact-inside": "the killzone stayed inside the previous one",
    "prevkz-with": "the previous killzone closed on the trade's side", "prevkz-against": "the previous killzone closed against the trade", "prevkz-mid": "the previous killzone closed in the middle",
    "preopen-none": "the level broke inside the killzone", "preopen-back": "the level broke before the killzone opened and price was back inside at the open", "preopen-beyond": "the level broke before the killzone opened and price was still beyond it at the open",
    "rsi-cross50": "the trigger candle closes RSI across 50 in the trade direction", "volume-back-stronger": "more volume on the move back than on the sweep", "volume-back-weaker": "less volume on the move back than on the sweep", "volume-high": "high volume on the trigger candle", "volume-low": "low volume on the trigger candle", "d-with": "Daily bias with the trade", "d-against": "Daily bias against the trade",
    "rsidiv-regular-with": "a fresh regular RSI divergence in the trade's favour", "rsidiv-regular-against": "a fresh regular RSI divergence against the trade", "rsidiv-hidden-with": "a fresh hidden RSI divergence (continuation) in the trade's favour", "rsidiv-hidden-against": "a fresh hidden RSI divergence (continuation) against the trade", "rsidiv-tight": "the RSI divergence pivots are close together", "rsidiv-wide": "the RSI divergence pivots are far apart",
    "style-killzone-sweep": "killzone sweeps", "style-killzone-level-retest": "broken level retests", "style-continuation": "continuations", "style-poi-reversal": "4H POI reversals" };
  function describe(name) {
    if (WORDS[name]) return WORDS[name];
    const m = /^([a-z0-9]+)-(with|against|flat|clean|mixed|choppy|calm|normal|wild)$/.exec(name);
    if (!m || !TF[m[1]]) return name;
    return m[2] === "with" || m[2] === "against" ? `${TF[m[1]]} ${m[2]} the trade` : `${TF[m[1]]} ${m[2]}`;
  }
  const describeRule = (rule) => String(rule).split("&").filter(Boolean).map(describe).join(", ");

  return { CUTS, featuresOf, matches, passes, describe, describeRule };
});

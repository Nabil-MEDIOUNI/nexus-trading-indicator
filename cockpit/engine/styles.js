// The trading styles of the Cockpit (docs/styles/design.md): Sprint, Session and Swing, one profile each in
// cockpit/styles/styles.json. The twin of server/styles.py: the page gets the file from the server (/styles.json), the tools
// read it from disk. A record without a style is a Session one (everything before the styles).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusStyles = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // from(data) gives the reader of a loaded styles.json
  function from(data) {
    const keys = () => Object.keys(data.styles);
    const styleOf = (record) => { const s = record && record.style; return s && data.styles[s] ? s : data.default; };
    const profile = (key) => data.styles[data.styles[key] ? key : data.default];
    const name = (key) => (data.styles[key] && data.styles[key].name) || String(key || "").replace(/^./, (c) => c.toUpperCase());
    // the top bar's switch: "" is All, a known style is itself, anything else (an old or a made up value) is All
    const choice = (saved) => (saved && data.styles[saved] ? saved : "");
    // the records of one style, or all of them for All
    const only = (records, key) => { const k = choice(key), list = records || []; return k ? list.filter((r) => styleOf(r) === k) : list; };
    // the records by style, in the file's order, the styles with none left out
    const split = (records) => keys().map((key) => ({ key, name: name(key), list: (records || []).filter((r) => styleOf(r) === key) })).filter((g) => g.list.length);
    // The Accounts page by style. One account holds every style, so a style's line says its own trades (how many closed, how
    // many won, the R) and the accounts it took a trade in: how many, and how many of them passed or touched the floor.
    function accounts(list) {
      return keys().map((key) => {
        const mine = (list || []).map((a) => ({ a, trades: (a.trades || []).filter((t) => styleOf(t) === key) })).filter((x) => x.trades.length);
        const closed = mine.flatMap((x) => x.trades).filter((t) => Number.isFinite(t.R)), R = closed.reduce((s, t) => s + t.R, 0);
        return {
          key, name: name(key), trades: mine.reduce((s, x) => s + x.trades.length, 0), closed: closed.length, won: closed.filter((t) => t.R > 0).length,
          totalR: Math.round(R * 100) / 100, avgR: closed.length ? Math.round((R / closed.length) * 100) / 100 : null,
          accounts: mine.length, passed: mine.filter((x) => x.a.result === "passed").length, failed: mine.filter((x) => x.a.result === "failed").length,
        };
      }).filter((s) => s.trades);
    }
    return { keys, styleOf, profile, name, choice, only, split, accounts, data };
  }
  // on disk, for the tools and the tests
  function load(file) {
    const fs = require("fs"), path = require("path");
    return from(JSON.parse(fs.readFileSync(file || path.join(__dirname, "..", "styles", "styles.json"), "utf8")));
  }
  return { from, load };
});

// What every script of idea 3 shares (docs/ideas/idea-03/rules.md, 2026-11-07 17:50): the sets, the coins, the data folder
// (%LOCALAPPDATA%/nexus-trading-indicator/idea-03 through tools/data-home.js), the Berlin clock.
"use strict";
const path = require("path");

const dataRoot = (...parts) => require("../../../tools/data-home.js").dataHome("idea-03", ...parts);
// idea 2's event table is this idea's event table (the same event, the same code): its sets live under idea-02
const idea2Root = (...parts) => require("../../../tools/data-home.js").dataHome("idea-02", ...parts);

// the day sets of rules.md: "to" is exclusive, as events.js takes it
const SETS = {
  learning: { from: "2022-01-01", to: "2025-11-07" },
  sealed: { from: "2025-11-07", to: "2026-11-08" },
  check: { from: "2026-10-17", to: "2026-11-08" },
};
const COINS = ["ADA", "ALGO", "ATOM", "BNB", "BTC", "CRV", "DOGE", "DOT", "ETH", "JTO", "JUP", "LINK", "LTC", "SOL", "XRP"];

const MIN = 60000, M5 = 5 * MIN;
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const berlinClock = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);

module.exports = { dataRoot, idea2Root, SETS, COINS, MIN, M5, berlinDay, berlinClock, r2, path };

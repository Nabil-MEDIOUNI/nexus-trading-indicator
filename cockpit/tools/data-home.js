"use strict";
// Where this Cockpit keeps what it builds, outside OneDrive and outside git (the same as server/data_home.py).
// One home for every derived or research output: %LOCALAPPDATA%/nexus-trading-indicator/ (the home folder when LOCALAPPDATA is not
// set). The one thing shared with the trader's first Cockpit is the raw Kraken 1m history, %LOCALAPPDATA%/nexus-cockpit/
// kraken-history.sqlite (NEXUS_KRAKEN_DB moves it), read there and written only by the history keeper.
const os = require("os");
const path = require("path");

const HOME_NAME = "nexus-trading-indicator"; // the Cockpit platform's own outputs, the raw history stays in nexus-cockpit
const HISTORY_HOME_NAME = "nexus-cockpit";
const base = () => process.env.LOCALAPPDATA || os.homedir();
// FULL_RUN_PROMPT.md section 10: every build of the common data is a numbered, read only version. With NEXUS_BUILD set, every
// research output (a path that starts with "research") goes to builds/<version>/research/..., so a rebuild never overwrites one.
const build = (parts) => (process.env.NEXUS_BUILD && parts[0] === "research" ? ["builds", process.env.NEXUS_BUILD] : []);
const dataHome = (...parts) => path.join(base(), HOME_NAME, ...build(parts), ...parts);
const historyDb = () => process.env.NEXUS_KRAKEN_DB || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), HISTORY_HOME_NAME, "kraken-history.sqlite");

module.exports = { HOME_NAME, HISTORY_HOME_NAME, DATA_HOME: dataHome(), dataHome, historyDb, HISTORY_DB: historyDb() };

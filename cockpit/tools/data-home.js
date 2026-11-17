"use strict";
// Where this Cockpit keeps what it builds, outside OneDrive and outside git (the same as server/data_home.py).
// One home for every derived output: %LOCALAPPDATA%/nexus-trading-indicator/ (the home folder when LOCALAPPDATA is not
// set). The one thing shared with the trader's first Cockpit is the raw Kraken 1m history, %LOCALAPPDATA%/nexus-cockpit/
// kraken-history.sqlite (NEXUS_KRAKEN_DB moves it), read there and written only by the history keeper.
const os = require("os");
const path = require("path");

const HOME_NAME = "nexus-trading-indicator"; // the Cockpit platform's own outputs, the raw history stays in nexus-cockpit
const HISTORY_HOME_NAME = "nexus-cockpit";
const base = () => process.env.LOCALAPPDATA || os.homedir();
const dataHome = (...parts) => path.join(base(), HOME_NAME, ...parts);
const historyDb = () => process.env.NEXUS_KRAKEN_DB || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), HISTORY_HOME_NAME, "kraken-history.sqlite");

module.exports = { HOME_NAME, HISTORY_HOME_NAME, DATA_HOME: dataHome(), dataHome, historyDb, HISTORY_DB: historyDb() };

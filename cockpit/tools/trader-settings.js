// The trader's own settings as the node tools read them: the file the server keeps (cockpit/data/settings.json, or the
// folder NEXUS_JOURNAL_DIR names), read only. The server's settings_store.py holds the same defaults and checks a change.
//   nearOf()   the near warning: { min } (minutes of travel) or { atr } (times the ATR of the 5m), or null when he turned it off
"use strict";
const fs = require("fs"), path = require("path");
const R = require("./condition-reader.js");

// his word (19 Dec 2026): warned about 5 minutes before the entry. A key the file does not hold takes this default
const DEFAULTS = { near: { min: 5 } };

const fileOf = () => path.join(process.env.NEXUS_JOURNAL_DIR || path.join(__dirname, "..", "data"), "settings.json");
function read(file = fileOf()) {
  try { const got = JSON.parse(fs.readFileSync(file, "utf8")); return got && typeof got === "object" ? got : {}; } catch (e) { return {}; }
}
function nearOf(file) {
  const got = read(file);
  return "near" in got ? R.nearSetting(got.near) : { ...DEFAULTS.near };
}

module.exports = { DEFAULTS, nearOf, read, fileOf };

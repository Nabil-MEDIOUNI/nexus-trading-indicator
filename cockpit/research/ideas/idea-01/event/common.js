// What every script of the earlier study shares: the thresholds of the earlier study's rules with their fingerprint check, the sets,
// the data folder (%LOCALAPPDATA%/nexus-trading-indicator/idea-01). A script refuses to run when thresholds.json is not the file the
// rules fingerprinted.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const FILE = path.join(__dirname, "thresholds.json");
const FINGERPRINT = "c64a4b4cbfee4bad1011593819192bd79e334e973e8907a599b211a244807237"; // rules.md 2026-11-06 17:24 (the sets early and late added)

// sha256 of a text file with CRLF turned into LF, so a checkout on Windows gives the same print
function fingerprintOf(file) {
  const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function thresholds() {
  const got = fingerprintOf(FILE);
  if (got !== FINGERPRINT) throw new Error(`thresholds.json changed (${got}), rules.md fingerprinted ${FINGERPRINT}`);
  return JSON.parse(fs.readFileSync(FILE, "utf8"));
}

const TH = thresholds();
const SETS = TH.sets;
const GROUP_A = new Set(TH.groupA);
const dataRoot = (...parts) => require("../../../../tools/data-home.js").dataHome("idea-01", ...parts);
const SEALED = new Set(["heldout"]);

module.exports = { TH, SETS, GROUP_A, SEALED, dataRoot, fingerprintOf, FINGERPRINT, FILE };

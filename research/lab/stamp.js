// The stamp every sheet carries (LAB.md, What the lab makes): when it was made, the commit of the code that made it, and
// whether that code had changes not yet committed. A sheet made from uncommitted code says so.
"use strict";

const { execFileSync } = require("child_process");
const path = require("path");

function stamp() {
  const git = (...a) => execFileSync("git", a, { cwd: path.join(__dirname, "..", ".."), encoding: "utf8" }).trim();
  let commit = null, uncommitted = null;
  try { commit = git("rev-parse", "--short", "HEAD"); uncommitted = git("status", "--porcelain", "--", "research/lab", "cockpit").length > 0; } catch { /* no git: the stamp says null */ }
  return { made: new Date().toISOString(), commit, uncommitted };
}

module.exports = { stamp };

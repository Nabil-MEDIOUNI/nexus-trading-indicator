#!/usr/bin/env node
// The layout tests on one page, through the project's own command: .until-done.json { "layoutCheck": "<command with {page}>",
// "layoutBudgetSeconds": 300 }. {page} is replaced by the page given. Exit 0 when no slip, 1 when the check failed.
// layoutPages in the same file lists the valid page names. Usage: node layout-check.js <page> [project folder]
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const page = process.argv[2], root = path.resolve(process.argv[3] || process.cwd());
let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(root, ".until-done.json"), "utf8")); } catch {}
if (!page || !cfg.layoutCheck) { console.error("usage: layout-check <page>, with layoutCheck in .until-done.json"); process.exit(1); }
if (cfg.layoutPages && !cfg.layoutPages.includes(page)) { console.error(`unknown page "${page}". Pages: ${cfg.layoutPages.join(" | ")}`); process.exit(1); }
const cmd = cfg.layoutCheck.split("{page}").join(page);
console.log(`layout check: ${cmd}`);
const r = spawnSync(cmd, { cwd: root, shell: true, stdio: "inherit", timeout: (cfg.layoutBudgetSeconds || 300) * 1000, env: { ...process.env, CI: "1", ...(cfg.env || {}) } });
if (r.error) { console.error(`stopped: ${r.error.message}`); process.exit(1); }
process.exit(r.status === 0 ? 0 : 1);

#!/usr/bin/env node
// Runs one tier of tests with its time limit. The project's .until-done.json names them:
//   { "tiers": { "fast": {"cmd": "...", "seconds": 120}, "change": {...}, "full": {...} }, "env": {...} }
// "change" may hold a list of commands (the test files a change reaches, and lint). An old "fastTests" key still works.
// Without a config: the package.json script "test:fast", then "test". Exit 0 green, 1 red, 2 over the limit.
// Usage: node fast-tests.js [tier] [project folder]     (tier defaults to fast)
"use strict";
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const tier = process.argv[2] && !fs.existsSync(process.argv[2]) ? process.argv[2] : "fast";
const rootArg = process.argv.slice(2).find((a) => fs.existsSync(a));
const root = path.resolve(rootArg || process.cwd());
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), "utf8")); } catch { return null; } };
const cfg = read(".until-done.json") || {}, pkg = read("package.json") || {};
const tiers = cfg.tiers || {};
let t = tiers[tier];
if (!t && tier === "fast") {
  const cmd = cfg.fastTests || (pkg.scripts && (pkg.scripts["test:fast"] ? "npm run test:fast" : pkg.scripts.test ? "npm test" : null));
  t = cmd && { cmd, seconds: cfg.fastBudgetSeconds || 120 };
}
if (!t) { console.error(`no tier "${tier}": add tiers.${tier} to .until-done.json (known: ${Object.keys(tiers).join(", ") || "none"})`); process.exit(1); }
let cmds = Array.isArray(t.cmd) ? t.cmd : [t.cmd];
// A tier with "reaches" runs only what the change reaches: its "always" commands, then each rule's tests whose imports
// (followed through the source files, one import after another) reach a file changed since the last commit. A changed
// file under a rule's source with no test reaching it is said. A changed code file no rule covers runs the whole cmd.
//   "reaches": { "always": [...], "rules": [{ "src": "dir", "tests": "dir", "pattern": "test_*.py", "lang": "python",
//                "run": "cd dir && python -m unittest {modules}" }] }
// node fast-tests.js change . --all runs the whole cmd whatever changed.
if (t.reaches && !process.argv.includes("--all")) {
  const { execSync } = require("child_process");
  const git = (c) => { try { return execSync(c, { cwd: root, encoding: "utf8" }).split(/\r?\n/).filter(Boolean); } catch { return []; } };
  // --changed=a,b names the changed files instead of git (to check the map), --dry prints the commands and stops
  const given = process.argv.find((a) => a.startsWith("--changed="));
  const changed = given
    ? given.slice(10).split(",").filter(Boolean)
    : [...new Set([...git("git diff --name-only HEAD"), ...git("git ls-files --others --exclude-standard")])].map((f) => f.replace(/\\/g, "/"));
  const picked = [...(t.reaches.always || [])];
  let skippedChanged = false;
  const under = (f, r) => f.startsWith(`${r.src.replace(/\/$/, "")}/`) || f.startsWith(`${r.tests.replace(/\/$/, "")}/`);
  for (const rule of t.reaches.rules || []) {
    const src = rule.src.replace(/\/$/, ""), tdir = rule.tests.replace(/\/$/, "");
    const ext = rule.lang === "python" ? ".py" : ".js";
    const modsOf = (dir) => { try { return fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)); } catch { return []; } };
    const known = new Set([...modsOf(src), ...modsOf(tdir)]);
    const importsOf = (file) => {
      let text = "";
      try { text = fs.readFileSync(path.join(root, file), "utf8"); } catch { return []; }
      // "lazy": false follows only a file's top-level imports, never one made inside a function (made there to avoid a
      // cycle, its module is tested by tests that import it themselves). The chapter's full tier still runs everything
      const re = rule.lang === "python"
        ? (rule.lazy === false ? /^(?:import|from)\s+([A-Za-z_]\w*)/gm : /^\s*(?:import|from)\s+([A-Za-z_]\w*)/gm)
        : /require\(\s*["']\.{1,2}\/(?:[\w-]+\/)*([\w.-]+?)(?:\.js)?["']\s*\)/g;
      const out = [];
      // "skip": imports never followed (a fixture every test takes first, the route table that imports everything)
      for (let m; (m = re.exec(text)); ) if (known.has(m[1]) && !(rule.skip || []).includes(m[1])) out.push(m[1]);
      return out;
    };
    const fileOf = (mod) => [`${src}/${mod}${ext}`, `${tdir}/${mod}${ext}`].find((f) => fs.existsSync(path.join(root, f)));
    const deps = new Map();
    const reach = (mod) => {
      if (deps.has(mod)) return deps.get(mod);
      const seen = new Set([mod]);
      deps.set(mod, seen);
      const f = fileOf(mod);
      for (const d of f ? importsOf(f) : []) for (const x of reach(d)) seen.add(x);
      return seen;
    };
    const glob = new RegExp(`^${(rule.pattern || `*${ext}`).replace(/\./g, "\\.").replace(/\*/g, ".*")}$`);
    const tests = modsOf(tdir).filter((m) => glob.test(`${m}${ext}`));
    const hit = changed.filter((f) => under(f, rule) && f.endsWith(ext)).map((f) => path.basename(f, ext));
    // a skipped module changed: nothing follows it, so the whole tier runs (never less than before)
    if (hit.some((h) => (rule.skip || []).includes(h))) skippedChanged = true;
    // "mentions": a file the source runs by its name (a tool the server starts) reaches the source files that name it,
    // and runs the tests that import one of those directly or are named for it: not every test standing on it, which
    // can be most of the suite (a tool's change ran 12 heavy modules past the limit, 2026-11-26). The chapter's full
    // tier still runs the rest
    const naming = [];
    for (const f of changed.filter((x) => (rule.mentions || []).some((d) => x.startsWith(`${d.replace(/\/$/, "")}/`)))) {
      const name = path.basename(f);
      for (const m of modsOf(src)) {
        let text = "";
        try { text = fs.readFileSync(path.join(root, `${src}/${m}${ext}`), "utf8"); } catch {}
        if (text.includes(name)) naming.push(m);
      }
    }
    // "names": a test named for the changed module runs too (test_settings for settings_store): it may reach it through
    // the routes only, never by an import
    const named = (m, h) => { const n = m.replace(/^test_/, ""); return n === h || h.startsWith(`${n}_`) || n.startsWith(`${h}_`) || h.split("_")[0] === n; };
    const direct = (m) => { const f = fileOf(m); return new Set(f ? importsOf(f) : []); };
    // one level up: the source modules that import a naming module anywhere, a lazy import inside a function too
    for (const n of [...naming]) {
      for (const m of modsOf(src)) {
        let text = "";
        try { text = fs.readFileSync(path.join(root, `${src}/${m}${ext}`), "utf8"); } catch {}
        // "hubs": a module that imports nearly every other (the route table of an area) is not followed up from a tool
        if (m !== n && !(rule.hubs || []).includes(m) && new RegExp(`^\\s*(?:import|from)\\s+${n}\\b`, "m").test(text)) naming.push(m);
      }
    }
    const mods = tests.filter((m) => hit.some((h) => reach(m).has(h) || (rule.names && named(m, h)))
      || naming.some((h) => direct(m).has(h) || named(m, h)));
    for (const h of new Set(hit)) if (!tests.some((m) => reach(m).has(h))) console.log(`no test reaches ${h}`);
    // "alone": a module that must run in its own process (a timing budget near its real cost)
    const alone = mods.filter((m) => (rule.alone || []).includes(m)), together = mods.filter((m) => !alone.includes(m));
    if (together.length) picked.push(rule.run.replace("{modules}", together.join(" ")));
    for (const m of alone) picked.push(rule.run.replace("{modules}", m));
  }
  // "covered": folders the "always" commands already test (or browser files run per page): a change there runs no more
  const coveredBy = (f) => (t.reaches.covered || []).some((d) => f.startsWith(`${d.replace(/\/$/, "")}/`));
  const rest = changed.filter((f) => !(t.reaches.rules || []).some((r) => under(f, r)) && !coveredBy(f) && !/\.(md|txt|png|svg|jpg)$/i.test(f) && !/(^|\/)(PROGRESS|DECISIONS)\.json$|\.until-done\.json$/.test(f));
  if (rest.length) console.log(`not covered by a rule, the whole tier runs: ${rest.join(", ")}`);
  else if (skippedChanged) console.log("a skipped module changed: the whole tier runs");
  else cmds = picked;
  console.log(`changed: ${changed.length} file(s)`);
  if (process.argv.includes("--dry")) { for (const c of cmds) console.log(`would run: ${c}`); process.exit(0); }
}
const deadline = Date.now() + (t.seconds || 120) * 1000;
const env = { ...process.env, CI: "1", ...(cfg.env || {}) };
console.log(`tier ${tier}: ${cmds.length} command(s), limit ${t.seconds || 120} s`);
const t0 = Date.now(), results = [];
(async () => {
  for (const cmd of cmds) {
    console.log(`> ${cmd}`);
    const code = await new Promise((done) => {
      const p = spawn(cmd, { cwd: root, shell: true, stdio: "inherit", env });
      const timer = setTimeout(() => {
        console.error(`over the limit of ${t.seconds || 120} s: stopped. A slow test is a defect`);
        if (process.platform === "win32") spawn("taskkill", ["/PID", String(p.pid), "/T", "/F"]); else p.kill("SIGKILL");
        done(2);
      }, Math.max(1, deadline - Date.now()));
      p.on("exit", (c) => { clearTimeout(timer); done(c === 0 ? 0 : 1); });
    });
    results.push([cmd, code]);
    if (code === 2) break; // the limit is spent: nothing after it can run
  }
  // every command runs and each says its own result: one red never hides the others
  for (const [cmd, code] of results) console.log(`${code === 0 ? "green" : code === 2 ? "over the limit" : "red"}: ${cmd}`);
  const worst = results.some(([, c]) => c === 2) ? 2 : results.some(([, c]) => c) ? 1 : 0;
  console.log(`${worst === 0 ? "green" : worst === 2 ? "over the limit" : "red"} in ${Math.round((Date.now() - t0) / 1000)} s`);
  process.exit(worst);
})();

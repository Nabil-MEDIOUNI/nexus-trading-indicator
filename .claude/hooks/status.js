// The training's status, always in view under the prompt (the trader, 26 December 2026: "a visible comprehensive status ... telling us what left and
// how long and what is being done ... let it always be visible in the session"). The status bar of Claude Code runs it every few seconds.
// The charts are counted from the training desk's own record, the pace is measured from the clock of each new chart, and the words come from a small file.
//
//   node .claude/hooks/status.js                     the lines
//   node .claude/hooks/status.js now "WORDS"         what is being done now
//   node .claude/hooks/status.js chart N             chart N was opened now: the pace is measured from it
//   node .claude/hooks/status.js set KEY JSON        a part of the file (concepts, exam, after, desk)
const fs = require("fs"), path = require("path");
const DIR = process.env.NEXUS_STATUS || path.join(process.env.LOCALAPPDATA || require("os").tmpdir(), "nexus-trading-indicator", "training");
const FILE = path.join(DIR, "status.json"), BAR = 20, MISSES = 1, OLD = 45 * 60000, LONG = 40 * 60000;

const load = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };
const save = (s) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(`${FILE}.new`, JSON.stringify(s, null, 1)); fs.renameSync(`${FILE}.new`, FILE); };
const clock = (t) => new Date(t).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const span = (min) => (min < 57.5 ? `${Math.max(5, Math.round(min / 5) * 5)} min` : `${Math.floor(Math.round(min / 10) / 6)} h${Math.round(min / 10) % 6 ? ` ${(Math.round(min / 10) % 6) * 10} min` : ""}`);

// The clean run of the exam: it starts after the last drawing fault, and after the older one of two misses. rows: every finished chart, chart 1 first
function run(rows, from) {
  const bad = (r) => (r.fault && r.fault.length) || r.chart === false;
  for (const who of ["eye", "script"]) {
    let start = from, miss = [];
    for (let n = from; n <= rows.length; n++) {
      if (bad(rows[n - 1])) { start = n + 1; miss = []; }
      else if (rows[n - 1][who] === false) { miss.push(n); if (miss.length > MISSES) start = Math.max(start, miss.shift() + 1); }
    }
    from = Math.max(from, start);
  }
  const part = rows.slice(from - 1);
  return { from, done: part.length, eye: part.filter((r) => r.eye !== false).length, script: part.filter((r) => r.script !== false).length };
}

// The usual time of a chart: the middle one of the last ten, a long break is no chart
function pace(opened) {
  const t = Object.values(opened || {}).sort((a, b) => a - b), gaps = t.slice(1).map((x, i) => x - t[i]).filter((g) => g < LONG).slice(-10).sort((a, b) => a - b);
  return gaps.length > 2 ? gaps[gaps.length >> 1] / 60000 : null;
}

function lines(s, rows, now) {
  const out = [], all = s.concepts || [];
  if (all.length) out.push(`🎓 ${all.map((c) => `${{ passed: "✅", now: "▶️", left: "⬜" }[c.state]} ${c.name}`).join("  ")}`);
  const e = s.exam;
  if (e && rows) {
    const r = run(rows, e.from), left = Math.max(0, BAR - r.done), each = pace(s.opened), full = Math.min(10, Math.round((r.done / BAR) * 10));
    const time = each && left ? `about ${span(left * each)} if no new fault, until ${clock(now + left * each * 60000)}` : left ? "time not measured yet" : "bar reached, the critic looks next";
    out.push(`📊 ${e.name} exam ${"█".repeat(full)}${"░".repeat(10 - full)} ${Math.min(BAR, r.done)} of ${BAR} charts   👁️ ${r.eye} right   🤖 ${r.script} right   ⏱️ ${time}`);
  }
  if (s.now) out.push(`${now - s.now.at > OLD ? "⏸️ Quiet since" : "🔨 Now, since"} ${clock(s.now.at)}: ${s.now.words}`);
  if (s.after) out.push(`⏳ Left after it: ${s.after}`);
  return out;
}

function read(s) {
  try { return fs.readFileSync(path.join(s.desk, s.exam.file), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l)); } catch { return null; }
}

module.exports = { run, pace, lines, span };
if (require.main === module) {
  const [what, a, b] = process.argv.slice(2), s = load();
  if (what === "now") save({ ...s, now: { words: a, at: Date.now() } });
  else if (what === "chart") { if (!(s.opened || {})[a]) save({ ...s, opened: Object.fromEntries(Object.entries({ ...s.opened, [a]: Date.now() }).slice(-15)) }); }
  else if (what === "set") save({ ...s, [a]: JSON.parse(b) });
  else process.stdout.write(lines(s, read(s), Date.now()).join("\n"));
}

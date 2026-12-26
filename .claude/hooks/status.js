// The training's status, always in view under the prompt (the trader, 26 December 2026: "a visible comprehensive status ... telling us what left and
// how long and what is being done ... let it always be visible in the session"). The status bar of Claude Code runs it every few seconds.
// The charts are counted from the training desk's own record, the pace is measured from the clock of each new chart, and the words come from a small file.
//
//   node .claude/hooks/status.js                     the lines
//   node .claude/hooks/status.js now "WORDS"         what is being done now
//   node .claude/hooks/status.js chart N             chart N was opened now: the pace is measured from it
//   node .claude/hooks/status.js set KEY JSON        a part of the file (concepts, exam, critic, each, after, desk)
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

const ROW = (head, words) => `${head.padEnd(9)}${words}`;

// Plain sentences and no signs (the trader, 26 December 2026: "less ai slop and emoji, I need human ready content")
function lines(s, rows, now) {
  const out = [], all = s.concepts || [], of = (state) => all.map((c, i) => (c.state === state ? `${i + 1} ${c.name}` : "")).filter(Boolean).join(", ");
  if (all.length) out.push(ROW("Passed", `${of("passed") || "none yet"}. That is ${all.filter((c) => c.state === "passed").length} of ${all.length} concepts.`));
  const e = s.exam;
  if (e && rows) {
    const r = run(rows, e.from), left = Math.max(0, BAR - r.done), each = pace(s.opened);
    const time = !left ? "All 20 are done, the critic looks next." : each ? `About ${span(left * each)} left if nothing goes wrong, so around ${clock(now + left * each * 60000)}.` : "Time left not measured yet.";
    out.push(ROW("Exam", `${of("now") || e.name}: ${Math.min(BAR, r.done)} of ${BAR} charts in a row. Read right by Claude ${r.eye}, by the scripts ${r.script}. ${time}`));
  }
  if (s.now) out.push(ROW(now - s.now.at > OLD ? "Paused" : "Now", `${s.now.words}, since ${clock(s.now.at)}.`));
  if (s.critic) out.push(ROW("Critic", s.critic));
  if (of("left")) out.push(ROW("Next", `${of("left")}. ${s.each || ""}`.trim()));
  if (s.after) out.push(ROW("Later", s.after));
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

// The training's status, always in view under the prompt (the trader, 26 December 2026: "a visible comprehensive status ... telling us what left and
// how long and what is being done ... let it always be visible in the session"). The status bar of Claude Code runs it every few seconds.
// The charts are counted from the training desk's own record, the pace is measured from the clock of each new chart, and the words come from a small file.
//
//   node .claude/hooks/status.js                     the lines
//   node .claude/hooks/status.js now "WORDS"         what is being done now
//   node .claude/hooks/status.js chart N             chart N was opened now: the pace is measured from it
//   node .claude/hooks/status.js set KEY JSON        a part of the file (concepts, exam, desk)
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

const WIDE = 78, HEAD = 9;
// One row, broken between words when the window is narrower: nothing is ever cut off
function row(head, words, wide = WIDE) {
  const out = [""];
  for (const w of words.split(" ")) { const at = out.length - 1; if (out[at] && (out[at] + " " + w).length > Math.max(20, wide - HEAD)) out.push(w); else out[at] += (out[at] ? " " : "") + w; }
  return out.map((l, i) => (i ? "" : head).padEnd(HEAD) + l).join("\n");
}

// Five short rows in plain sentences, no signs (the trader, 26 December 2026: "less ai slop and emoji, I need human ready content", then
// "clean and easy to read and not too long and don't let it truncate and true and effective")
function lines(s, rows, now, critic, wide) {
  const out = [], all = s.concepts || [], at = all.findIndex((c) => c.state === "now"), left = all.filter((c) => c.state === "left").map((c) => c.name), put = (h, w) => out.push(row(h, w, wide));
  if (at >= 0) put("Concept", `${at + 1} of ${all.length}: ${all[at].name}. ${all.filter((c) => c.state === "passed").length} passed.`);
  if (s.exam && rows) {
    const r = run(rows, s.exam.from), open = rows.at(-1)?.open ? 1 : 0, done = Math.min(BAR, r.done - (r.done ? open : 0)), more = BAR - done, each = pace(s.opened);
    put("Exam", !more ? "All 20 charts are done, now the critic checks them." : `${done} of ${BAR} charts. ${each ? `About ${span(more * each)} left, around ${clock(now + more * each * 60000)}.` : "Time left not measured yet."}`);
  }
  if (s.now) put(now - s.now.at > OLD ? "Paused" : "Now", `${s.now.words}, since ${clock(s.now.at)}.`);
  if (critic) put("Critic", critic.since ? `At work since ${clock(critic.since)}.` : critic.left > 0 ? `Next check in ${critic.left} charts or sooner.` : "Due now.");
  if (left.length) put("Next", `${left.join(", ")}, then the mixes.`);
  return out;
}

const json = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } };

// Every finished chart, and the one being read with the misses it already has
function read(s) {
  try {
    const rows = fs.readFileSync(path.join(s.desk, s.exam.file), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l)), c = json(path.join(s.desk, s.exam.file.replace("-played.jsonl", "-chart.json")));
    const miss = (k) => !c.stops.some((x) => (x[k] || []).length);
    return c && c.stops && !c.end ? [...rows, { open: true, eye: miss("eye_wrong"), script: miss("script_wrong"), chart: miss("chart_wrong") }] : rows;
  } catch { return null; }
}

// What the critic's own trigger keeps (critic.py): how many charts until it is due, or since when it works
function critic(s, now) {
  const c = json(path.join(DIR, "..", "critic", "state.json"));
  if (!c || !c.desk) return null;
  const played = fs.readdirSync(s.desk).filter((f) => f.endsWith("played.jsonl")).reduce((n, f) => n + fs.readFileSync(path.join(s.desk, f), "utf8").split("\n").filter((l) => l.trim()).length, 0);
  return { left: 12 - (played - (c.charts ?? played)), since: c.started && now / 1000 - c.started < 7200 ? c.started * 1000 : null };
}

module.exports = { run, pace, lines, span, row };
if (require.main === module) {
  const [what, a, b] = process.argv.slice(2), s = load();
  if (what === "now") save({ ...s, now: { words: a, at: Date.now() } });
  else if (what === "chart") { if (!(s.opened || {})[a]) save({ ...s, opened: Object.fromEntries(Object.entries({ ...s.opened, [a]: Date.now() }).slice(-15)) }); }
  else if (what === "set") save({ ...s, [a]: JSON.parse(b) });
  else { let c = null; try { c = critic(s, Date.now()); } catch { /* said by its own trigger */ } process.stdout.write(lines(s, read(s), Date.now(), c, Math.min(WIDE, (Number(process.env.COLUMNS) || WIDE + 4) - 4)).join("\n")); };
}

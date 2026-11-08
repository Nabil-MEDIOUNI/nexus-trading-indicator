// The hand readings of idea 1 against the code's case lines (docs/ideas/idea-01/rules.md, 2026-11-07 18:35, step 2):
// each hand case in docs/ideas/idea-01/cases/<coin>-<day>.md ends with a `fields:` block of named values the reader judged
// from the raw material (hand.js). Those are compared with the code's fields, one by one, and the agreement by field is
// written to docs/ideas/idea-01/hand-vs-code.md. A field under 90 percent agreement is a definition to fix.
//
// Run: node cockpit/research/ideas/idea-01/hand-vs-code.js
"use strict";
const fs = require("fs");
const C = require("./common.js");

const DOCS = C.path.join(__dirname, "..", "..", "..", "..", "docs", "ideas", "idea-01");
// the fields the hand judges, and where the code keeps each
const FIELDS = {
  week_story: (c) => c.week.story,
  d_swing: (c) => c.week.d_swing,
  pd_dir: (c) => c.dayBefore.pd_dir,
  h4_swing: (c) => c.dayBefore.h4_swing,
  h1_swing: (c) => c.night.h1_swing,
  asia_dir: (c) => c.night.asia_dir,
  path_to_touch: (c) => c.london.path_to_touch,
  same_side_by_now: (c) => String(c.london.same_side_by_now),
  m15_swing: (c) => c.sweep.m15_swing,
  depth_asia: (c) => c.sweep.depth_asia,
  trigger: (c) => (c.trigger.noTrigger ? "none" : C.berlinClock(c.trigger.choch_at)),
  m15_state_at_choch: (c) => c.trigger.m15_state_at_choch,
  fvg_at_entry: (c) => c.trigger.fvg_at_entry.where,
  first_target_r: (c) => (c.trigger.noTrigger ? "no trigger" : c.map.targets[0] ? String(c.map.targets[0].r) : "none"),
  reached_open_by_close: (c) => (c.happened.reached.londonOpen && c.happened.reached.londonOpen.byLondonClose ? "yes" : "no"),
  stopped_by_close: (c) => (c.trigger.noTrigger ? "no trigger" : c.happened.stoppedAfterMin != null && c.happened.stoppedAfterMin <= Math.round((c.londonEnd - (c.trigger.noTrigger ? c.touchAt + C.MIN : c.trigger.choch_at)) / C.MIN) ? "yes" : "no"),
};
// the target is compared by its distance in R, not by its name: one price carries several names (the Asia high is the
// 15m S/R bottom, P4HH is the 5m swing high), and the trader cares where it is (rules.md 20:21)
const NUMERIC = { depth_asia: 0.1, first_target_r: 0.1 };

function handFields(file) {
  const text = fs.readFileSync(file, "utf8"), at = text.indexOf("fields:");
  if (at < 0) return null;
  const out = {};
  for (const line of text.slice(at + 7).split("\n")) { const m = /^\s*([a-z0-9_]+):\s*(.+?)\s*$/.exec(line); if (m) out[m[1]] = m[2]; }
  return out;
}

function main() {
  const dir = C.dataRoot("learning"), cases = {};
  for (const f of fs.readdirSync(dir)) if (/^cases-[A-Z]+\.jsonl$/.test(f)) for (const l of fs.readFileSync(C.path.join(dir, f), "utf8").split("\n")) if (l.trim()) { const c = JSON.parse(l); cases[`${c.coin}-${c.day}`] = c; }
  const files = fs.readdirSync(C.path.join(DOCS, "cases")).filter((f) => /^[A-Z]+-\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort();
  const agree = {}, total = {}, disagreements = [];
  let read = 0;
  for (const f of files) {
    const key = f.replace(/\.md$/, ""), c = cases[key], h = handFields(C.path.join(DOCS, "cases", f));
    if (!c || !h) continue;
    read++;
    for (const [name, get] of Object.entries(FIELDS)) {
      if (!(name in h)) continue;
      const code = get(c), hand = h[name];
      const numeric = name in NUMERIC && Number.isFinite(Number(hand)) && Number.isFinite(Number(code));
      const same = numeric ? Math.abs(Number(hand) - Number(code)) <= NUMERIC[name] : String(hand).toLowerCase() === String(code).toLowerCase();
      const show = name === "first_target_r" ? { hand: `${h.first_target || "?"} ${hand}R`, code: c.map.targets[0] && !c.trigger.noTrigger ? `${c.map.targets[0].kind} ${code}R` : code } : { hand, code };
      total[name] = (total[name] || 0) + 1;
      if (same) agree[name] = (agree[name] || 0) + 1; else disagreements.push({ case: key, field: name, hand: show.hand, code: show.code });
    }
  }
  const lines = ["# Idea 1: the hand readings against the code", "", `${read} hand cases compared (${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC), \`node cockpit/research/ideas/idea-01/hand-vs-code.js\`.`, "", "| Field | Compared | Agree | Share |", "|---|---|---|---|"];
  for (const name of Object.keys(FIELDS)) if (total[name]) lines.push(`| ${name} | ${total[name]} | ${agree[name] || 0} | ${Math.round(((agree[name] || 0) / total[name]) * 100)} percent |`);
  lines.push("", "## Disagreements", "", "| Case | Field | Hand | Code |", "|---|---|---|---|");
  for (const d of disagreements) lines.push(`| ${d.case} | ${d.field} | ${d.hand} | ${d.code} |`);
  fs.writeFileSync(C.path.join(DOCS, "hand-vs-code.md"), lines.join("\n") + "\n");
  console.log(`${read} hand cases compared, ${disagreements.length} disagreements`);
  for (const name of Object.keys(FIELDS)) if (total[name]) console.log(`${name}: ${agree[name] || 0} of ${total[name]}`);
}

main();

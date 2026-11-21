// The goal sheet's check 9: the Simulator's words and look read as a person made them. Every file that draws a Simulator screen
// is read for the signs of AI writing the research found (Wikipedia's guide to AI writing, via TechCrunch and FlowingData,
// 2025: puffery, stock connectors, closing summaries) and the trader's own plain words list (his CLAUDE.md), and the
// Simulator's styles for the AI look (decorative gradients, glow, purple). Run: node --test cockpit/tests/simulator-words.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const WEB = path.join(__dirname, "..", "web");
const read = (f) => fs.readFileSync(path.join(WEB, f), "utf8");
// what the trader reads: the Simulator's scripts, its part of Help, the frame's words in Settings and the system path
const TEXT_FILES = ["simulator-view.js", "simulator-setup.js", "simulator-api.js", "system-path.js", "simulator-round.js", "simulator-reads.js"];
const helpPane = () => { const h = read("index.html"); const a = h.indexOf('data-help-pane="simulator"'); return h.slice(a, h.indexOf("</div>\n      <div data-help-pane=", a)); };
const gamesPart = () => { const s = read("settings-view.js"); const a = s.indexOf("games: () =>"); return s.slice(a, s.indexOf("privacy: () =>", a)) + s.slice(s.indexOf("async function wireGames"), s.indexOf("async function wireTrading")); };

// the trader's plain words list (CLAUDE.md, "Plain words") and the signs of AI writing
const BANNED = [
  /\bnormali[sz]e/i, /\bstabili[sz]e/i, /\bsanitize/i, /\bleverage/i, /\butili[sz]e/i, /\bfacilitate/i, /\brobust/i, /\bseamless/i, /\bstreamline/i, /\bholistic/i,
  /\bdelve/i, /\belevate/i, /\bunlock/i, /\bempower/i, /\bcutting.edge/i, /\bgame.changer/i, /\btestament to/i, /\bvital role/i, /\bplays a (key|crucial|pivotal) role/i,
  /\bmoreover\b/i, /\bfurthermore\b/i, /\bin summary\b/i, /\bin conclusion\b/i, /\boverall,/i, /\bseamlessly\b/i, /\bembark/i, /\btapestry/i, /\blandscape of/i, /\bjourney\b(?!-)/i,
];
const DASH = /[‒-―]/; // figure, en, em and horizontal bar dashes
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

// the words a screen shows: the text of the string literals (template text without its markup and ${...})
function shownText(src) {
  const out = [];
  for (const m of src.matchAll(/`([^`]*)`|"((?:[^"\\\n]|\\.)*)"/g)) {
    const t = (m[1] != null ? m[1] : m[2]).replace(/\$\{[^}]*\}/g, " ").replace(/<[^>]*>/g, " ");
    if (/[a-z]{3,} [a-z]{2,}/i.test(t)) out.push(t.trim()); // a phrase, not a key or a class name
  }
  return out;
}

test("no AI writing sign, no word of the trader's banned list, no dash, no emoji in what the Simulator shows", () => {
  const texts = [...TEXT_FILES.flatMap((f) => shownText(read(f)).map((t) => [f, t])), ...shownText(gamesPart()).map((t) => ["settings-view.js, Games", t]), ["index.html, Help, The Simulator", helpPane().replace(/<[^>]*>/g, " ")]];
  const hits = [];
  for (const [f, t] of texts) {
    for (const re of BANNED) if (re.test(t)) hits.push(`${f}: "${t.slice(0, 80)}" (${re})`);
    if (DASH.test(t)) hits.push(`${f}: a dash in "${t.slice(0, 80)}"`);
    if (EMOJI.test(t)) hits.push(`${f}: an emoji in "${t.slice(0, 80)}"`);
    if (/[a-z]; [a-z]/i.test(t)) hits.push(`${f}: a semicolon in "${t.slice(0, 80)}"`);
    if (/!\s*$|! [A-Z]/.test(t)) hits.push(`${f}: an exclamation in "${t.slice(0, 80)}"`);
  }
  assert.deepStrictEqual(hits, []);
  assert.ok(texts.length > 60, `the scan read ${texts.length} phrases: it reads the screens`);
});

// the whole of each file, code and comments too: a banned word, a dash or an emoji nowhere (the trader's rules cover comments
// as well), and a phrase inside a nested template or a single quoted text cannot hide (a fresh review, 2026-11-21)
test("no banned word, dash or emoji anywhere in the Simulator's files, comments included", () => {
  const files = [...TEXT_FILES.map((f) => [f, read(f)]), ["index.html, Help, The Simulator", helpPane()], ["settings-view.js, Games", gamesPart()]];
  const hits = [];
  for (const [f, src] of files) {
    src.split(/\r?\n/).forEach((line, i) => {
      for (const re of BANNED) if (re.test(line)) hits.push(`${f}:${i + 1}: ${re}`);
      if (DASH.test(line)) hits.push(`${f}:${i + 1}: a dash`);
      if (EMOJI.test(line)) hits.push(`${f}:${i + 1}: an emoji`);
    });
  }
  assert.deepStrictEqual(hits, []);
});

test("the Simulator's look: no decorative gradient, no glow, no purple", () => {
  const css = read("style-screens.css");
  const sim = css.split("\n").filter((l) => /\.sim-|#sim|\.sim\b/.test(l)).join("\n");
  assert.ok(sim.length > 2000, "the Simulator's rules were found");
  const hits = [];
  if (/gradient\(/.test(sim)) hits.push("a gradient");
  for (const m of sim.matchAll(/box-shadow:[^;]*\b(\d+)px\s+(\d+)px\s+(\d+)px[^;]*;/g)) if (Number(m[3]) >= 24) hits.push(`a glow: ${m[0].slice(0, 70)}`);
  for (const m of sim.matchAll(/#([0-9a-f]{6})\b/gi)) { const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; if (b > 150 && r > 120 && g < r - 40) hits.push(`a purple: #${m[1]}`); }
  assert.deepStrictEqual(hits, []);
});

// The label walk of the Simulator's pages (e2e/simulator-words.spec.js and the specs of each phase): every heading,
// button, field label and table head is from the design's list, The words (docs/simulator-design.md).
const path = require("path");
const fs = require("fs");
const { expect } = require("./fixtures");

// the labels of the list: the first cell of each row of the tables under "## The words", a row of several split at its commas
function words() {
  // a checkout with core.autocrlf (Git for Windows' default) gives the document Windows line ends
  const doc = fs.readFileSync(path.join(__dirname, "..", "..", "docs", "simulator-design.md"), "utf8").replace(/\r\n/g, "\n");
  const part = doc.split("\n## The words\n")[1].split("\n## ")[0];
  const out = [];
  for (const line of part.split("\n")) {
    const m = line.match(/^\| ([^|]+?) \|/);
    if (!m || m[1] === "Label" || /^-+$/.test(m[1])) continue;
    out.push(m[1].trim()); // the whole cell: "From before, read only" is one label
    if (m[1].includes(", ")) for (const w of m[1].split(", ")) out.push(w.trim()); // and its parts: "Buy, Sell" is two
  }
  return out;
}
const LIST = words();
// a label of the list as a pattern: "N" stands for a number
const PATTERNS = LIST.map((w) => new RegExp(`^${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\bN (\w+)s\b/g, "N $1s?").replace(/\bN\b/g, "\\d+")}$`));
// a value is not a label: a number, a result in R, a clock time, a date
const VALUE = /^([+-]?\d+(\.\d+)?R?|\d{2}:\d{2}|[A-Z0-9]+, \w{3} \d{1,2} \w{3} \d{4})$/;
const known = (text, names) => VALUE.test(text) || names.includes(text) || PATTERNS.some((p) => p.test(text));

// what counts as a label on a page: headings, buttons, links drawn as buttons, table heads, field labels and legends.
// The choices of a form are values (a style, a window, a chart layer), and the chart is the Chart page's own
async function labels(page, root) {
  return page.evaluate((sel) => {
    const out = new Set();
    // the row heads of the backtest's tables are values: a year, a market, a window
    const skip = (el) => el.closest(".sim-choice, #simChart, .review-chart, .review-msg, .review-conv") || el.closest("[hidden]") || (el.matches("th[scope=row]") && el.closest(".sim-bt"));
    for (const el of document.querySelectorAll(`${sel} :is(h2, h3, h4, h5, button, a.btn, thead th, label, legend, .sd-line b, summary b, .empty-state-title, #sdKicker, .sim-stands, #simDays td, .sd-out, .sim-act a, .crumbs li[aria-current], th[scope=row], .sd-figs span)`)) {
      if (skip(el)) continue;
      const c = el.cloneNode(true);
      for (const x of c.querySelectorAll(".k, .sd-side, svg")) x.remove(); // a heading's side note (a count, a time) is a value, not a label
      const t = c.textContent.replace(/\s+/g, " ").trim();
      if (t) out.add(t);
    }
    return [...out];
  }, root);
}
async function check(page, root, where, names) {
  const bad = (await labels(page, root)).filter((t) => !known(t, names));
  expect(bad, `${where}: labels that are not in The words`).toEqual([]);
}

module.exports = { LIST, PATTERNS, VALUE, known, labels, check };

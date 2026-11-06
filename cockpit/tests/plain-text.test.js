// No dash used as punctuation and no semicolon in any text the application shows (D105; the trader, 2026-10-11: "never have
// dashes or ; in any of the application text ever"). Two guards: the fixed texts written in the page's code and the server's
// messages, read from the source; and plainText and richText, the page's own cleaner and formatter, on many kinds of message.
// (The rendered pages are swept in e2e/page.spec.js.) Run: node --test cockpit/tests/plain-text.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const WEB = path.join(__dirname, "..", "web"), SERVER = path.join(__dirname, "..", "server");
const BAD = /[A-Za-z][^;]*?; [a-zA-Z]|[\u2012-\u2015]|[a-z] - [a-zA-Z]/;
const CODE = /(rgba|var\(|px|font|\$\{|=>|function|return |const |\.js|http|SELECT|stroke|margin|padding|border|display)/;

// The texts the application shows: in the page's code its strings and HTML text; on the server the messages it refuses with
// (StoreError, HttpError: the page shows them as "Not saved: ...") and the facts of the checklist and the line (lab_checks,
// lab_eyes). Claude's prompts are not shown (Claude's answers are cleaned, server.ask_claude); docstrings and comments are not
// text; a template's expressions are code.
const SHOWN_PY = /(StoreError|HttpError)\(/;
const FACTS_PY = /lab_checks\.py$|lab_eyes\.py$/;
const NOT_TEXT = /\)\)|\(\)|\btypeof\b|history\.|\bif \(|\belse\b|=== |\/\*/;
function fixedTexts(file) {
  const out = [], py = file.endsWith(".py");
  let doc = false;
  fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((line, k) => {
    if (py) {
      const q = (line.match(/"""/g) || []).length;
      if (doc || q) { if (q % 2) doc = !doc; return; } // inside a docstring
      if (line.trim().startsWith("#")) return;
      if (!SHOWN_PY.test(line) && !FACTS_PY.test(file)) return;
    }
    const code = file.endsWith(".js") ? line.split("//")[0] : line;
    for (const m of code.matchAll(/"([^"\\]{8,})"|'([^'\\]{8,})'|`([^`]{8,})`|>([^<>{}]{8,})</g)) {
      const t = m.slice(1).find(Boolean).replace(/\$?\{[^}]*\}/g, "x");
      if (/[A-Za-z]{3,} [a-z]/.test(t) && BAD.test(t) && !CODE.test(t) && !NOT_TEXT.test(t)) out.push(`${path.basename(file)}:${k + 1}: ${t.trim().slice(0, 120)}`);
    }
  });
  return out;
}

test("no fixed text of the page or of the server's messages has a dash or a semicolon", () => {
  const files = fs.readdirSync(WEB).filter((f) => /\.(js|html)$/.test(f)).map((f) => path.join(WEB, f))
    .concat(fs.readdirSync(SERVER).filter((f) => f.endsWith(".py")).map((f) => path.join(SERVER, f)));
  assert.deepStrictEqual(files.flatMap(fixedTexts), []);
});

// the page's text tools, as the page loads them
const src = fs.readFileSync(path.join(WEB, "ui-kit.js"), "utf8");
const box = { window: {} };
vm.createContext(box);
vm.runInContext(src.slice(src.indexOf("// ---- text the application shows"), src.indexOf("const esc = (s) => escRaw")), box);
const { plainText, richText } = box.window.NexusText;

test("plainText: dashes and semicolons go, a minus sign, a hyphen in a word and a list marker stay", () => {
  assert.strictEqual(plainText("Price swept \u2014 then turned; the 1H held - fine \u2013 really."), "Price swept, then turned. The 1H held, fine, really.");
  assert.strictEqual(plainText("Target -0.236, a pre-entry note"), "Target -0.236, a pre-entry note");
  assert.strictEqual(plainText("- one; two\n1. three"), "- one. Two\n1. three");
  assert.strictEqual(plainText("ends with a semicolon;"), "ends with a semicolon.");
  assert.strictEqual(plainText(null), "");
});

test("richText: an answer laid out line by line, its question apart, lists, bold, nothing unescaped", () => {
  const html = richText("The checklist backs it: London took the Asia high at 09:25. Against it: Daily, 4H and 15m up. Unlike Sun 4 Oct, the stop sits above the PDH. I assume you wanted it beyond that liquidity, right?", { question: true });
  assert.deepStrictEqual(html.match(/<p[^>]*>.*?<\/p>/g), [
    "<p><b>The checklist backs it:</b> London took the Asia high at 09:25.</p>",
    "<p><b>Against it:</b> Daily, 4H and 15m up.</p>",
    "<p>Unlike Sun 4 Oct, the stop sits above the PDH.</p>",
    '<p class="q">I assume you wanted it beyond that liquidity, right?</p>',
  ]);
  // a clock time is never a label, a decimal never ends a sentence
  assert.strictEqual(richText("09:20 the CHoCH closed at the 0.5 of the leg.", { question: true }), "<p>09:20 the CHoCH closed at the 0.5 of the leg.</p>");
  // paragraphs, breaks, lists, bold, italic, code; HTML is escaped
  assert.strictEqual(richText("One\ntwo\n\n- a\n- b\n\n1. c\n2. d\n\n**b** *i* `c` <x>"), "<p>One<br>two</p><ul><li>a</li><li>b</li></ul><ol><li>c</li><li>d</li></ol><p><b>b</b> <i>i</i> <code>c</code> &lt;x&gt;</p>");
  // in an answer a line of its own is a paragraph of its own; a list stays a list, the line after it a paragraph again
  assert.strictEqual(richText("Agreed.\nIn hindsight it paid.\nThe target, right?", { question: true }), '<p>Agreed.</p><p>In hindsight it paid.</p><p class="q">The target, right?</p>');
  assert.strictEqual(richText("Two things:\n- the sweep\n- the CHoCH\nThen the entry.", { question: true }), "<p>Two things:</p><ul><li>the sweep</li><li>the CHoCH</li></ul><p>Then the entry.</p>");
  // a trader's message keeps its own order: no labels in bold, no question apart
  assert.strictEqual(richText("Against it: nothing. Why?"), "<p>Against it: nothing. Why?</p>");
  // a single question stays one line; an empty text is nothing
  assert.strictEqual(richText("Where does the idea die?", { question: true }), "<p>Where does the idea die?</p>");
  assert.strictEqual(richText("   "), "");
  // a long word breaks in the page (overflow-wrap), and a dash in the answer is gone
  assert.ok(!/[\u2014;]/.test(richText("The sweep \u2014 then the turn; done.", { question: true })));
});

// No dash used as punctuation and no semicolon in any text the application shows (the trader, 2026-10-11: "never have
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
// (StoreError, HttpError: the page shows them as "Not saved: ...") and the facts of the line (reviews_eyes, reviews_moments, reviews_clock). Claude's prompts are not shown (Claude's answers are cleaned, server.ask_claude); docstrings and comments are not
// text; a template's expressions are code.
const SHOWN_PY = /(StoreError|HttpError)\(/;
const FACTS_PY = /reviews_(eyes|moments|clock)\.py$/;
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
  const html = richText("The chart shows: London took the Asia high at 09:25. Against it: Daily, 4H and 15m up. Unlike Sun 4 Oct, the stop sits above the PDH. I assume you wanted it beyond that liquidity, right?", { question: true });
  assert.deepStrictEqual(html.match(/<p[^>]*>.*?<\/p>/g), [
    "<p><b>The chart shows:</b> London took the Asia high at 09:25.</p>",
    "<p><b>Against it:</b> Daily, 4H and 15m up.</p>",
    "<p>Unlike Sun\u00a04\u00a0Oct, the stop sits above the PDH.</p>", // a date never parts at a line's end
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
  assert.strictEqual(richText("Where does the setup fail?", { question: true }), "<p>Where does the setup fail?</p>");
  assert.strictEqual(richText("   "), "");
  // a long word breaks in the page (overflow-wrap), and a dash in the answer is gone
  assert.ok(!/[\u2014;]/.test(richText("The sweep \u2014 then the turn; done.", { question: true })));
});

test("plainText: the browser's words for a server that is away become a sentence he can use", () => {
  assert.strictEqual(plainText("Not saved: Failed to fetch"), "Not saved: the desk did not answer. Is it running? Try again in a moment");
  assert.strictEqual(plainText("Not saved: NetworkError when attempting to fetch resource."), "Not saved: the desk did not answer. Is it running? Try again in a moment.");
});

test("plainText: a date and its time, a day and its month, a number and its unit of time never part at a line's end", () => {
  // 2026-12-09, the status panel: "until Thu" on one line and "00:39" on the next
  const nb = (t) => plainText(t).replace(/\u00a0/g, "~");
  // a name of the chart and its price (the training, 24 Dec 2026: a line ended with "Low", its 100.30 stood on the next)
  assert.equal(nb("The 15m's own swing: Low 100.30, LH 101.73, High 104.15. PDH 9.5."), "The 15m's own swing: Low~100.30, LH~101.73, High~104.15. PDH~9.5.");
  assert.strictEqual(nb("about 5 hours left, until Thu 00:39."), "about 5~hours left, until Thu~00:39.");
  assert.strictEqual(nb("checked file by file today 21:58, Today 09:00"), "checked file by file today~21:58, Today~09:00"); // 2026-12-11, 390 px
  assert.strictEqual(nb("Away 2 days and 3 hours, from Fri 18:02 to 21:10."), "Away 2~days and 3~hours, from Fri~18:02 to 21:10.");
  assert.strictEqual(nb("began, 3 Dec 18:02."), "began, 3~Dec~18:02.");
  assert.strictEqual(nb("9 December 2026"), "9~December~2026");
  assert.strictEqual(nb("Thursday 3 Dec"), "Thursday~3~Dec");
  // anything else keeps its spaces
  assert.strictEqual(nb("6 of 73 markets, ADA in work"), "6 of 73 markets, ADA in work");
  assert.strictEqual(nb("The 4H and the 15m"), "The 4H and the 15m");
});

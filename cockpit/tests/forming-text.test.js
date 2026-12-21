// The alert of a one-order card, word for word (web/forming-text.js, autolab/questioner/forming.md change 3): the side,
// the level, the stop, the target, the R to the target, the Berlin minute it formed, the latest it stands, and where a plan
// read again moved from. The same exact strings hold the server's text (tests/test_forming_text.py). Every text goes
// through the page's plainText and comes out the same: no semicolon, no dash. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const FT = require("../web/forming-text.js");

const CASES = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "forming-text-cases.json"), "utf8")).cases;
const ctx = { window: {} };
vm.createContext(ctx);
const src = fs.readFileSync(path.join(__dirname, "..", "web", "ui-kit.js"), "utf8");
vm.runInContext(src.slice(src.indexOf("// ---- text the application shows"), src.indexOf("const esc = (s) => escRaw")), ctx);
const plain = ctx.window.NexusText.plainText;

test("each case says exactly its words, plain", () => {
  for (const c of CASES) {
    for (const step of ["next", "near"]) {
      if (!c[step]) continue;
      const fam = String(c.row.setup || "");
      const got = [FT.title(c.row, step), FT.detail(c.row, step, fam)];
      assert.deepStrictEqual(got, c[step], c.name);
      for (const s of got) {
        // plainText keeps a date with its time and a number with its unit (no-break spaces): read as spaces, the same text
        assert.strictEqual(plain(s).replace(/\u00a0/g, " "), s, `${c.name}: already plain`);
        assert.doesNotMatch(s, /[;\u2012-\u2015]|fee/i);
      }
    }
  }
});

test("a one-order card is a limit or a stop order plan with its three levels, nothing else", () => {
  assert.ok(FT.oneOrder(CASES[0].row));
  assert.ok(FT.oneOrder({ plan: { key: "stop", entry: 2, stop: 1, target: 4 } }), "a stop entry (setups/near7)");
  assert.ok(!FT.oneOrder({ plan: { key: "market", entry: 2, stop: 1, target: 4 } }));
  assert.ok(!FT.oneOrder({ plan: { need5: 1 } }));
  assert.ok(!FT.oneOrder({ plan: { key: "limit", entry: 1, stop: 1, target: 2 } }), "no risk, no card");
  assert.ok(!FT.oneOrder({}));
});

test("the page loads the words before its alerts", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "web", "index.html"), "utf8");
  assert.ok(html.indexOf('src="/forming-text.js"') > 0 && html.indexOf('src="/forming-text.js"') < html.indexOf('src="/alerts.js"'));
});

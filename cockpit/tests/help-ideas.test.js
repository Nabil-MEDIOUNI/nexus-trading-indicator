// An idea's own Help page (web/help-ideas.js, 2026-11-08): the trader saw a template for Idea 1 ("The level: 's high or low",
// the level's name missing). Its page shows the real event, its three categories each with a picture, the book and what does
// not work, in plain words. Run: node --test cockpit/tests/help-ideas.test.js
const test = require("node:test");
const assert = require("node:assert");
require("../web/help-ideas.js");
const H = globalThis.HelpIdeas;

const plain = (s) => !/;|\s-\s|[‒-―]/.test(s.replace(/<[^>]+>/g, " "));
const cards = (html) => html.split('<section class="rp-card help-card').slice(1);

test("Idea 1 has its own page, never the template of a family", () => {
  assert.ok(H.has("Idea 1"));
  assert.ok(!H.has("London: Asia high reversal"), "other families keep the generic page");
  const html = H.html("Idea 1");
  assert.ok(!/'s high or low|The window breaks|last swing/.test(html), "no template words");
  assert.ok(html.includes("08:00 to 11:00 Berlin (02:00 to 05:00 New York)"), "the window in Berlin and New York time");
  assert.ok(plain(html), "plain words");
});

test("each category is a card with its picture, its entry, stop and target, and its numbers", () => {
  const html = H.html("Idea 1"), cs = cards(html).filter((c) => c.startsWith(' ix-cat'));
  assert.deepStrictEqual(cs.map((c) => /<span class="ix-code">(K\d)<\/span>/.exec(c)[1]), ["K1", "K2", "K3"]);
  const want = [["1.2R", "+0.20 to +0.36R", "skipped"], ["1.2R", "+0.147R", "52.5%"], ["2R", "+0.591R", "53.6%"]];
  cs.forEach((c, i) => {
    const svg = c.slice(c.indexOf("<svg"), c.indexOf("</svg>"));
    assert.ok(svg.includes('role="img"') && /aria-label="[^"]{20,}"/.test(svg), "the picture has a name");
    for (const w of [">Asia high<", ">Asia low<", ">London<", ">Entry<", ">Stop<", `>Target ${want[i][0]}<`]) assert.ok(svg.includes(w), `${i}: ${w}`);
    for (const w of want[i].slice(1)) assert.ok(c.toLowerCase().includes(w.toLowerCase()), `${i}: ${w}`);
  });
});

test("the book of the three and every period above 0R, and what does not work", () => {
  const html = H.html("Idea 1");
  for (const w of ["106", "55.9%", "+0.245R", "21 / 1", "10 / 0", "passed / failed", "+0.180R", "+0.278R", "+0.228R", "about 75% of events"]) assert.ok(html.includes(w), w);
  assert.ok(!/fee/i.test(html), "everything in R, never a fee");
});

test("a picture's risk sits on the stop's side of the entry and its reward on the target's", () => {
  for (const o of [{ entry: [244, 72], stop: 106, target: 31 }, { entry: [278, 96], stop: 64, target: 134 }]) {
    const svg = H.picture({ label: "a test picture with entry stop and target", price: [[200, 100]], targetWord: "1.2R", ...o });
    const risk = /class="ix-risk" x="\d+" y="(\d+)" width="\d+" height="(\d+)"/.exec(svg), gain = /class="ix-reward" x="\d+" y="(\d+)" width="\d+" height="(\d+)"/.exec(svg);
    assert.deepStrictEqual([+risk[1], +risk[1] + +risk[2]].sort((a, b) => a - b), [o.entry[1], o.stop].sort((a, b) => a - b));
    assert.deepStrictEqual([+gain[1], +gain[1] + +gain[2]].sort((a, b) => a - b), [o.entry[1], o.target].sort((a, b) => a - b));
  }
});

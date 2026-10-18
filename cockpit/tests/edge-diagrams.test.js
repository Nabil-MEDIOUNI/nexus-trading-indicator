// The diagrams of the edge (D151, web/edge-diagrams.js): each is one SVG with an accessible name, its labels in plain words,
// drawn from the numbers it is given. Run: node --test cockpit/tests/edge-diagrams.test.js
const test = require("node:test");
const assert = require("node:assert");
const D = require("../web/edge-diagrams.js");

const plain = (s) => !/;|\s-\s|[‒-―]/.test(s.replace(/<[^>]+>/g, " "));

test("the chain draws four numbered markers and names them in a legend under the picture", () => {
  const html = D.chain({ kind: "rev", first: 1, ref: "London", window: "After London", entry: "5m", target: "1.5R" });
  assert.ok(html.startsWith("<svg") && html.includes("</svg>") && html.includes('<ol class="dg-legend">'));
  assert.ok(/aria-label="The chain: After London takes London's high/.test(html));
  const svg = html.slice(0, html.indexOf("</svg>"));
  assert.strictEqual((svg.match(/<circle /g) || []).length, 4, "four markers");
  // D153: a small line chart for a beginner: the two sessions named on their bands, the three lines named at the right
  for (const w of [">London<", ">After London<", ">Stop<", ">Entry<", ">Target<", ">London high<"]) assert.ok(svg.includes(w), w);
  assert.ok(!/the take|stop past/.test(svg.replace(/aria-label="[^"]*"/, "")), "the steps stay in the legend");
  for (const s of ["After London takes London's high", "a 5m turn back closes: entry", "stop past the sweep", "target 1.5R"]) assert.ok(html.includes(s), s);
  const low = D.chain({ kind: "cont", first: -1, ref: "Asia", window: "London", entry: "15m", target: "1.5R" });
  for (const s of ["London takes Asia's low", "a 15m turn through closes: entry", "stop past the pullback"]) assert.ok(low.includes(s), s);
  assert.ok(plain(html) && plain(low), "plain words");
});

test("the years draw the best variant's rate of each year, the random line and a legend", () => {
  const vs = [
    { years: [[30, 0.62], [40, 0.71], [50, 0.66], [45, 0.68]], baseline: { win: 0.42 } },
    { years: [[30, 0.6], [40, 0.64], [50, 0.75], [45, 0.61]], baseline: { win: 0.44 } },
  ];
  const html = D.years(vs, ["A", "B", "C", "D"]);
  for (const s of ["62%", "71%", "75%", "68%", "Random, 43%", "60 percent"]) assert.ok(html.includes(s), s); // 43: the mean random
  assert.ok(plain(html));
});

test("the road carries the program's counts", () => {
  const svg = D.road({ candidates: 1030481, rules: 392, shuffled: "about one in five as many", randomGap: 10, setups: 384, families: 26, trades: 26385 });
  for (const s of ["1,030,481 candidates", "392 rules", "384 setups", "26 families", "26,385", "Found and live"]) assert.ok(svg.includes(s), s);
  assert.ok(plain(svg));
});

test("a setup of the program becomes the chain's options, its conditions listed under the picture", () => {
  const o = D.fromSetup({ family: "NY AM: Asia high or low break", rule: { kind: 2, conf: 2, stopKind: "swing", target: 1.5, words: ["Sunday", "4H relative volume at most 0.345"] } });
  assert.deepStrictEqual([o.kind, o.first, o.ref, o.window, o.entry, o.stop, o.target], ["cont", 0, "Asia", "NY AM", "15m", "15m swing", "1.5R"]);
  const html = D.chain(o);
  assert.ok(html.includes('<ul class="dg-conds"') && html.includes("<li>Only on a Sunday (New York&#39;s date)</li>") || html.includes("<li>Only on a Sunday (New York's date)</li>") && html.includes("stop past the 15m swing"));
  const low = D.fromSetup({ family: "London: Asia low reversal", rule: { kind: 1, conf: 1, stopKind: "sweep" } });
  assert.deepStrictEqual([low.kind, low.first, low.entry], ["rev", -1, "5m"]);
  assert.ok(D.chain(low).includes(">Asia low<"));
  // the conditions in the name's own words, the side words left out
  const named = D.fromSetup({ name: "London: Asia high reversal, sell, at most 30 minutes into the window, 5m entry, stop past the sweep, 1.5R", family: "London: Asia high reversal", rule: { kind: 1, conf: 1, stopKind: "sweep", words: ["minutes into the window at most 30"] } });
  assert.deepStrictEqual(named.conds, ["at most 30 minutes into the window"]);
  assert.strictEqual(D.fromSetup({ family: "NY AM: London high break", rule: { kind: 2, stopKind: "sweep" } }).stop, "pullback");
  const c = D.fromSetup({ family: "NY midday: 5m structure break", rule: {} });
  assert.strictEqual(c.window, "NY midday");
  assert.strictEqual(D.fromSetup(null), null);
  assert.ok(plain(html));
});

test("the picture is drawn for the trade's own side: a short reversal took the high, a short break took the low (D154)", () => {
  const rev = { family: "London: Asia high or low reversal", rule: { kind: 1, conf: 1, stopKind: "sweep" } }, brk = { family: "London: Asia high or low break", rule: { kind: 2, conf: 1, stopKind: "sweep" } };
  assert.strictEqual(D.fromSetup(rev, -1).first, 1);
  assert.strictEqual(D.fromSetup(rev, 1).first, -1);
  assert.strictEqual(D.fromSetup(brk, -1).first, -1);
  assert.strictEqual(D.fromSetup(brk, 1).first, 1);
  const shortRev = D.chain(D.fromSetup(rev, -1));
  assert.ok(shortRev.includes(">Asia high<") && shortRev.includes("takes Asia's high, the trade is a short"), "the high, short");
  const longBrk = D.chain(D.fromSetup(brk, 1));
  assert.ok(longBrk.includes(">Asia high<") && longBrk.includes("the trade is a long"));
  // the drawn line agrees: in a short the entry sits above the target on the page's y axis (a smaller y is a higher price)
  const y = (svg, word) => +new RegExp('y="([0-9.]+)"[^>]*>' + word + "<").exec(svg)[1];
  assert.ok(y(shortRev, "Entry") < y(shortRev, "Target"), "short: the target below the entry");
  assert.ok(y(longBrk, "Entry") > y(longBrk, "Target"), "long: the target above the entry");
});

test("the setup in two plain sentences for its side", () => {
  const o = D.fromSetup({ family: "London: Asia high or low reversal", rule: { kind: 1, conf: 1, stopKind: "sweep", target: 1.5 } }, -1);
  assert.strictEqual(D.sentence(o), "London takes Asia's high, then price turns back. A 5m candle closes back inside: that close is the short entry. The stop sits past the sweep, the target at 1.5R.");
  const b = D.fromSetup({ family: "NY AM: London high or low break", rule: { kind: 2, conf: 2, stopKind: "swing", target: 1.5 } }, 1);
  assert.ok(/^NY AM breaks London's high, pulls back and goes on\. A 15m candle closes on through: that close is the long entry\. The stop sits past the 15m swing/.test(D.sentence(b)), D.sentence(b));
  assert.ok(plain(D.sentence(o)) && plain(D.sentence(b)));
});

// D157, the trader: "the numbers and the green checkboxes, it's not comprehensive": each list has its title, every condition of
// the program reads as a sentence (none left in the research's feature names)
test("the steps and the conditions are titled, every condition of the program is a sentence", () => {
  const html = D.chain({ kind: "rev", first: 1, ref: "Asia", window: "London", conds: ["Sunday", "S/R channel 1H distance behind present"] });
  assert.ok(html.includes('<h5 class="dg-h">The steps</h5>') && html.includes('<h5 class="dg-h">Its conditions</h5>'));
  assert.ok(html.includes("There is an S/R channel 1H on the stop"));
  const json = require("../research/autopsy/04_setups/setups.json"), items = Array.isArray(json) ? json : json.setups, raw = [];
  for (const s of items) for (const w of (s.rule && s.rule.words) || []) { if (w === "buy" || w === "sell" || /minutes into the window/.test(w)) continue; if (D.plainCond(w) === w.charAt(0).toUpperCase() + w.slice(1)) raw.push(w); }
  assert.deepStrictEqual(raw, []);
  assert.strictEqual(D.plainCond("5m RSI at least 10.1 against the trade"), "5m RSI 10.1 points or more past 50 against the trade (under 39.9 for a long, over 60.1 for a short)");
});


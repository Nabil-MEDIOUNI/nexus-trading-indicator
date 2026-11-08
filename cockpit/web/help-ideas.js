// The Help page of an idea the trader brought (2026-11-08, the trader: "the idea 1 setup page is wrong"): a family made by an
// idea study has no variants in setups.json, so the generic page of help-view.js showed a template with the level's name missing.
// Here each idea says what it really is, in the words of its report (docs/ideas/idea-01/report-phase8.md): the event, each
// category with its own picture, the book of them together and what does not work. Every number is on the Cockpit's strict
// player, all 15 coins, 2019 to 2026, in R. help-view.js asks HelpIdeas.has(family) and shows HelpIdeas.html(family) instead.
(function (root) {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const said = (s) => (typeof plainText === "function" ? plainText(s) : String(s == null ? "" : s));

  // ---- the picture of a category: time runs left to right, the Asia session is a grey band, London a blue one, the Asia high
  // and low are dashed lines, price is one line. The entry, the stop and the target are lines from the entry to the window's
  // end, the risk tinted red and the reward green, their names in the gutter on the right. Drawn at the size it shows (440
  // wide), so its words read at 12 to 13px. For a narrow column (a phone) the same picture is drawn 340 wide: the Asia part
  // is squeezed, London keeps nearly its width, so the words stay readable instead of the whole picture shrinking.
  const H = 252, HIGH = 80, LOW = 180;
  const WIDE = { W: 440, x: (x) => x }, NARROW = { W: 340, x: (x) => Math.round(x <= 150 ? 8 + (x - 12) * 62 / 138 : 70 + (x - 150) * 192 / 202) };
  const t = (x, y, s, cls, anchor = "start") => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${esc(s)}</text>`;
  function picture(o, narrow) {
    const m = narrow ? NARROW : WIDE, X = m.x, X0 = X(12), X1 = X(352), ASIA = [X(12), X(112)], LON = [X(150), X(352)];
    const line = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${X(x)} ${y}`).join(" ");
    const asiaPath = [[12, 140], [28, 112], [44, 158], [60, 118], [76, 166], [92, 126], [112, 148], [130, 142], [150, 146]];
    let s = `<svg class="ix ${narrow ? "ix-narrow" : "ix-wide"}" viewBox="0 0 ${m.W} ${H}" role="img" aria-label="${esc(o.label)}">`;
    s += `<rect class="ix-asia" x="${ASIA[0]}" y="26" width="${ASIA[1] - ASIA[0]}" height="${H - 52}" rx="6"/><rect class="ix-lon" x="${LON[0]}" y="26" width="${LON[1] - LON[0]}" height="${H - 52}" rx="6"/>`;
    s += t((ASIA[0] + ASIA[1]) / 2, 18, "Asia", "ix-band", "middle") + t((LON[0] + LON[1]) / 2, 18, "London", "ix-band", "middle");
    s += t(LON[0], H - 8, "08:00", "ix-axis", "middle") + t(LON[1], H - 8, "11:00", "ix-axis", "middle");
    s += `<line class="ix-level" x1="${X0}" x2="${X1}" y1="${HIGH}" y2="${HIGH}"/><line class="ix-level" x1="${X0}" x2="${X1}" y1="${LOW}" y2="${LOW}"/>`;
    s += t(X0 + 4, HIGH - 6, "Asia high", "ix-lvl") + t(X0 + 4, LOW + 15, "Asia low", "ix-lvl");
    if (o.entry) {
      const ex = X(o.entry[0]), ey = o.entry[1], top = (a, b) => Math.min(a, b), h = (a, b) => Math.abs(a - b);
      s += `<rect class="ix-risk" x="${ex}" y="${top(ey, o.stop)}" width="${X1 - ex}" height="${h(ey, o.stop)}"/><rect class="ix-reward" x="${ex}" y="${top(ey, o.target)}" width="${X1 - ex}" height="${h(ey, o.target)}"/>`;
      s += `<line class="ix-stop" x1="${ex}" x2="${X1}" y1="${o.stop}" y2="${o.stop}"/><line class="ix-entry" x1="${ex}" x2="${X1}" y1="${ey}" y2="${ey}"/><line class="ix-target" x1="${ex}" x2="${X1}" y1="${o.target}" y2="${o.target}"/>`;
      s += t(X1 + 6, o.target + 4, `Target ${o.targetWord}`, "ix-tg") + t(X1 + 6, ey + 4, "Entry", "ix-en") + t(X1 + 6, o.stop + 4, "Stop", "ix-st");
    }
    s += `<path class="ix-price" d="${line(asiaPath.concat(o.price))}"/>`;
    if (o.entry) s += `<circle class="ix-dot" cx="${X(o.entry[0])}" cy="${o.entry[1]}" r="4.5"/>`;
    if (o.touch) s += `<circle class="ix-ring" cx="${X(o.touch[0])}" cy="${o.touch[1]}" r="8"/>`;
    for (const [x, y, w, a, wide] of o.notes || []) if (!(narrow && wide)) s += t(X(x), y, w, "ix-note", a || "middle");
    return s + "</svg>";
  }
  // both drawings in one figure: the page shows the one that fits its column (style.css)
  const figure = (o) => `<figure class="ix-fig">${picture(o)}${picture(o, true)}</figure>`;

  // ---- the ideas. Words in the trader's own terms, numbers as the report gives them.
  const IDEAS = {
    "Idea 1": {
      kicker: "London setup",
      lead: "London takes one side of the Asia range. Three ways to trade that touch hold on all 15 coins and in every period since 2019. Each one has its own picture.",
      tiles: [["Trades a year", "106", "the three together"], ["Won", "55.9%", "of every trade"], ["R a trade", "+0.245R", "on average"], ["Accounts", "21 passed", "1 failed, at 1% risk"], ["Losing run", "7", "losers in a row"]],
      event: {
        say: "Every trade of this idea starts from the same moment.",
        steps: [
          ["When", "London, 08:00 to 11:00 Berlin (02:00 to 05:00 New York)."],
          ["The levels", "The Asia high and the Asia low. Both are untouched until London opens."],
          ["The event", "London touches one of them. That touch starts every trade below."],
          ["One a day", "One trade per coin and day, the first to fill."],
        ],
        pic: { label: "Both Asia levels stay untouched until London, then London touches the Asia high", price: [[172, 136], [192, 150], [212, 122], [230, 100], [246, 80], [262, 96], [282, 88], [306, 110], [330, 102], [352, 118]], touch: [246, 80], notes: [[246, 64, "the touch"]] },
      },
      cats: [
        {
          code: "K1", name: "The fake move continuation",
          story: "London first moves the other way, then pushes back through the untaken Asia level. The trade goes with the push.",
          steps: [
            ["Entry", "A market order at the first 5m or 15m close beyond the level, or at the first 5m or 15m break with the push."],
            ["Stop", "One 15m ATR past the far side of the level."],
            ["Target", "1.2R."],
            ["Skipped", "When 4 or more coins took the same side by the touch."],
          ],
          stats: [["Trades a year", "25 to 41", "for each entry"], ["Won", "55 to 63%", ""], ["R a trade", "+0.20 to +0.36R", ""]],
          pic: { label: "The fake move continuation: London dips first, then pushes up through the Asia high, a long at the first close beyond", price: [[170, 160], [188, 172], [206, 150], [222, 118], [236, 92], [244, 72], [262, 82], [280, 60], [300, 48], [322, 31]], entry: [244, 72], stop: 106, target: 31, targetWord: "1.2R", notes: [[188, 196, "the fake move"]] },
        },
        {
          code: "K2", name: "The pullback reversal",
          story: "London pulled back before the touch, and the daily swing runs the trade's way. The trade goes against the sweep.",
          steps: [
            ["Entry", "A market order at the close of the 5m change of character against the sweep."],
            ["Stop", "0.25 of a 15m ATR past the sweep."],
            ["Target", "1.2R."],
          ],
          stats: [["Trades a year", "41", ""], ["Won", "52.5%", ""], ["R a trade", "+0.147R", ""]],
          pic: { label: "The pullback reversal: London rises, pulls back, sweeps the Asia high, then a 5m change of character down is a short", price: [[168, 112], [184, 98], [200, 124], [214, 132], [230, 104], [244, 70], [256, 84], [266, 78], [278, 96], [296, 110], [314, 120], [334, 134]], entry: [278, 96], stop: 64, target: 134, targetWord: "1.2R", notes: [[207, 152, "the pullback"], [232, 58, "the sweep", "end"]] },
        },
        {
          code: "K3", name: "The 15m reversal",
          story: "A day that is not straight: London first moved the other way, or pulled back first. Then the 15m changes character against the sweep within 60 minutes.",
          steps: [
            ["Entry", "A market order at the close of that 15m change of character."],
            ["Stop", "At half the sweep, between the level and the sweep's extreme."],
            ["Target", "2R."],
          ],
          stats: [["Trades a year", "9", ""], ["Won", "53.6%", ""], ["R a trade", "+0.591R", ""]],
          pic: { label: "The 15m reversal: London dips first, then sweeps the Asia high deep, a 15m change of character down is a short", price: [[168, 150], [186, 166], [204, 130], [222, 100], [238, 62], [252, 76], [262, 70], [280, 104], [298, 124], [316, 140], [336, 170]], entry: [280, 104], stop: 71, target: 170, targetWord: "2R", notes: [[186, 202, "the other way first"], [230, 52, "the sweep", "end"]] },
        },
      ],
      book: {
        say: "The three categories together, one trade per coin and day, the first to fill. Accounts in real order: 1% risk, the day stops after a 1% loss, +10% passes, -6% fails, the next account starts with the next trade. Accounts read passed / failed.",
        head: ["Period", "Trades a year", "Won", "R a trade", "Accounts at 1%", "At 0.5%", "Losing run"],
        rows: [
          ["2019 to 2026", "106", "55.9%", "+0.245R", "21 / 1", "10 / 0", "7"],
          ["2019 to 2021", "69", "53.4%", "+0.180R", "4 / 1", "2 / 0", "6"],
          ["2022 to Nov 2025", "125", "57.1%", "+0.278R", "13 / 0", "6 / 0", "7"],
          ["The last year", "146", "55.5%", "+0.228R", "3 / 0", "1 / 0", "5"],
        ],
        after: "Every period is above 0R, and so is each category on its own.",
      },
      noise: {
        say: "Straight days. On about 75% of events London goes straight to the Asia level. There every trade type sits near 0R in every period: the continuation, the break, the 5m and the 15m reversal. The edge lives on the days London first moves the other way or pulls back.",
        pic: { label: "A straight day: London goes straight up to the Asia high", price: [[172, 140], [196, 126], [218, 108], [238, 80], [256, 92], [276, 74], [300, 96], [326, 82], [352, 98]], touch: [238, 80], notes: [[214, 66, "straight to the level", "end"]] },
      },
      source: "Every number is on the Cockpit's strict player, all 15 coins, 2019 to 2026. Everything is in R.",
    },
  };

  const tile = ([k, v, sub]) => `<div class="rp-tile"><p class="rp-k">${esc(k)}</p><p class="rp-v">${esc(v)}</p>${sub ? `<p class="rp-sub">${esc(said(sub))}</p>` : ""}</div>`;
  const dl = (rows) => `<dl class="help-steps-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(said(v))}</dd></div>`).join("")}</dl>`;
  const card = (h, say, body, cls = "") => `<section class="rp-card help-card${cls}"><div class="rp-card-h"><h3>${h}</h3>${say ? `<p class="k">${esc(said(say))}</p>` : ""}</div>${body}</section>`;

  function html(family) {
    const i = IDEAS[family]; if (!i) return "";
    const cats = i.cats.map((c) => card(`<span class="ix-code">${esc(c.code)}</span>${esc(c.name)}`, c.story,
      `<div class="ix-split">${figure(c.pic)}${dl(c.steps)}</div>
       <dl class="ix-stats">${c.stats.map(([k, v, sub]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}${sub ? ` <span>${esc(sub)}</span>` : ""}</dd></div>`).join("")}</dl>`, " ix-cat")).join("");
    const book = card("The book of the three", i.book.say,
      `<div class="tbl-wrap"><table class="rp-table help-vars ix-book"><thead><tr>${i.book.head.map((h, k) => `<th scope="col"${k ? ' class="num"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${i.book.rows.map((r, n) => `<tr${n ? "" : ' class="ix-all"'}>${r.map((v, k) => (k ? `<td class="num">${esc(v)}</td>` : `<th scope="row">${esc(v)}</th>`)).join("")}</tr>`).join("")}</tbody></table></div><p class="ix-after">${esc(said(i.book.after))}</p>`);
    const noise = card("What does not work", "", `<div class="ix-split">${figure(i.noise.pic)}<p class="ix-say">${esc(said(i.noise.say))}</p></div>`);
    return `<header class="help-head"><div><p class="help-kicker">${esc(i.kicker)}</p><h2 tabindex="-1">${esc(said(family))}</h2></div>
      <div class="help-actions"><a class="btn sm" href="/backtest/found?setup=${encodeURIComponent(family)}">Its backtest trades</a></div></header>
      <p class="ix-lead">${esc(said(i.lead))}</p>
      <div class="rp-tiles help-tiles">${i.tiles.map(tile).join("")}</div>
      <div class="help-stack">${card("The event", i.event.say, `<div class="ix-split">${figure(i.event.pic)}${dl(i.event.steps)}</div>`)}
      ${cats}${book}${noise}<p class="ix-source">${esc(said(i.source))}</p></div>`;
  }

  root.HelpIdeas = { has: (family) => Object.prototype.hasOwnProperty.call(IDEAS, family), html, picture };
})(typeof window !== "undefined" ? window : globalThis);

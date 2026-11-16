// The Help page of an idea the trader brought: a family made by an idea study has no variants in setups.json, so the
// generic page of help-view.js would show a template. Here each finished idea says what it really is, in the words of its
// report: the event, each category with its own picture, the book and what does not work, every number in R.
// help-view.js asks HelpIdeas.has(family) and shows HelpIdeas.html(family) instead.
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
  // Empty since the fresh start of 2026-11-16: an idea study adds its own entry here when its book is done.
  const IDEAS = {};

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

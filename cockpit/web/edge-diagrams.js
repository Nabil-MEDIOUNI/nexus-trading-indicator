// The diagrams that explain the edge (D151): inline SVG drawn from the setups' own numbers, in the chart's colours, no image files.
//   NexusDiagrams.chain({ kind: "rev" | "cont", first: 1 | -1 | 0, ref, window, entry: "5m" | "15m", target })
//        the chain of a family: the reference session's range, the take of its level, the confirmation, the entry, the stop past
//        the sweep and the target, drawn as a schematic price path with labels
//   NexusDiagrams.years(variants)   each year's win rate of the family's variants (the best, the median, the worst) against random
//   NexusDiagrams.road(counts)      the road of the program: candles, candidates, rules, the judge, setups, Found, the detector
// Every text in the pictures goes through plainText (D105).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusDiagrams = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const C = { up: "#22ab94", down: "#f7525f", ink: "#131722", ink2: "#6a6d78", line: "#e0e3eb", ref: "rgba(41,98,255,.08)", refLine: "#2962ff", stop: "rgba(247,82,95,.18)", target: "rgba(34,171,148,.18)", accent: "#2962ff" };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 11}" fill="${o.fill || C.ink2}" text-anchor="${o.anchor || "start"}"${o.bold ? ' font-weight="600"' : ""}>${esc(s)}</text>`;
  const pct = (x) => `${Math.round(100 * x)}%`;

  // the chain of a setup as a small line chart for a beginner (D151, D153): time runs left to right, the reference session is a
  // shaded band with its high and low, the window is the killzone band where it happens; price is one line that takes the level
  // (1), turns and closes the entry candle (2), with the stop (3) and the target (4) as labelled lines at the right. A level of
  // "high or low" is drawn on the high (the low is the mirror). The steps are named in a legend under the picture.
  function chain(o) {
    const W = 600, H = 240, R = 524, rev = o.kind !== "cont", isLow = o.first === -1;
    const name = o.ref || "the last swing", win = o.window || "The window", lvlWord = isLow ? "low" : o.first === 1 ? "high" : "high or low";
    const stopWord = o.stop || (rev ? "sweep" : "pullback");
    const y = (v) => (isLow ? 250 - v : v); // the low is the high mirrored
    const lvl = 90, refLow = 176;
    const sweepY = rev ? lvl - 24 : lvl - 18, entryY = rev ? lvl + 10 : lvl - 12;
    const stopY = rev ? sweepY - 8 : lvl + 12, risk = Math.abs(entryY - stopY);
    const targetY = Math.max(36, Math.min(214, entryY + (rev ? 1 : -1) * 1.5 * risk));
    const ref = [36, 196], kz = [256, 508];
    // the price: a range inside the reference session that touches its level, a drift, then the take and the turn in the window
    const pts = rev
      ? [[36, 150], [60, 120], [84, 160], [112, 104], [140, lvl + 2], [168, 140], [196, 128], [226, 120], [256, 112], [282, lvl - 4], [304, sweepY], [326, lvl - 6], [346, entryY], [380, entryY + 14], [420, entryY + 30], [460, (entryY + targetY) / 2 + 10], [500, targetY]]
      : [[36, 150], [60, 120], [84, 160], [112, 104], [140, lvl + 2], [168, 140], [196, 128], [226, 118], [256, 106], [282, lvl - 2], [300, sweepY], [322, lvl - 2], [346, entryY], [380, entryY - 12], [420, entryY - 22], [460, (entryY + targetY) / 2 - 6], [500, targetY]];
    const path = pts.map(([x, v], i) => `${i ? "L" : "M"}${x},${y(v)}`).join(" ");
    const top = (a, b) => Math.min(y(a), y(b)), hgt = (a, b) => Math.abs(y(a) - y(b));
    const mark = (n, cx, cy, fill) => `<circle cx="${cx}" cy="${cy}" r="9" fill="${fill}"/><text x="${cx}" y="${cy + 4}" font-size="11" font-weight="700" fill="#fff" text-anchor="middle">${n}</text>`;
    const band = (x0, x1, label, fill) => `<rect x="${x0}" y="22" width="${x1 - x0}" height="${H - 40}" fill="${fill}" rx="4"/>` + txt((x0 + x1) / 2, 16, label, { anchor: "middle", size: 11, fill: C.ink, bold: true });
    const line = (yy, color, dash, label) => `<line x1="${kz[0]}" x2="${R}" y1="${yy}" y2="${yy}" stroke="${color}" stroke-width="1.4"${dash ? ` stroke-dasharray="${dash}"` : ""}/>` + txt(R + 6, yy + 4, label, { size: 11, fill: color, bold: true });
    const svg = `<svg class="dg dg-chain" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`The chain: ${win} takes ${name}'s ${lvlWord}, a ${o.entry || "5m"} turn ${rev ? "back" : "with it"} is the entry, the stop past the ${stopWord}, the target ${o.target || "1.5R"}`)}">
      ${band(ref[0], ref[1], name, "rgba(19,23,34,.04)")}${band(kz[0], kz[1], win, "rgba(19,23,34,.07)")}
      <line x1="${ref[0]}" x2="${R}" y1="${y(lvl)}" y2="${y(lvl)}" stroke="${C.ink2}" stroke-dasharray="4 3"/>
      <line x1="${ref[0]}" x2="${ref[1]}" y1="${y(refLow)}" y2="${y(refLow)}" stroke="${C.ink2}" stroke-dasharray="4 3" opacity=".4"/>
      ${txt(ref[0] + 4, y(lvl) + (isLow ? 14 : -6), `${name} ${isLow ? "low" : "high"}`, { size: 10, fill: C.ink2 })}
      <rect x="${pts[12][0]}" y="${top(entryY, stopY)}" width="${R - pts[12][0]}" height="${hgt(entryY, stopY)}" fill="rgba(247,82,95,.10)"/>
      <rect x="${pts[12][0]}" y="${top(entryY, targetY)}" width="${R - pts[12][0]}" height="${hgt(entryY, targetY)}" fill="rgba(34,171,148,.10)"/>
      ${line(y(stopY), C.down, "", "Stop")}${line(y(entryY), C.ink, "", "Entry")}${line(y(targetY), C.up, "", "Target")}
      <path d="${path}" fill="none" stroke="${C.ink}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      ${mark(1, pts[10][0], y(sweepY) + (isLow ? 16 : -16), C.ink)}${mark(2, pts[12][0], y(entryY) + ((rev !== isLow) ? 18 : -18), C.ink)}${mark(3, 380, y(stopY) + (rev !== isLow ? -14 : 14), C.ink)}${mark(4, 460, y(targetY) + (rev !== isLow ? 14 : -14), C.ink)}
    </svg>`;
    const mid = name.replace(/^The /, "the "); // inside a sentence: "breaks the last 5m swing's high"
    const legend = [[1, `${win} ${rev ? "takes" : "breaks"} ${mid}'s ${lvlWord}${o.side ? `, the trade is a ${o.side === 1 ? "long" : "short"}` : ""}`, C.ink], [2, `a ${o.entry || "5m"} turn ${rev ? "back" : "through"} closes: entry`, C.ink], [3, `stop past the ${stopWord}`, C.ink], [4, `target ${o.target || "1.5R"}`, C.ink]];
    // D157, the trader: "the numbers and the green checkboxes, it's not comprehensive": each list says what it is, the numbers
    // are the steps on the picture, the ticks the conditions in plain words
    const conds = (o.conds || []).length ? `<h5 class="dg-h">Its conditions</h5><p class="dg-note">${esc(o.condsNote || "Each one must be true when the turn closes, or there is no trade.")}</p><ul class="dg-conds" aria-label="The conditions">${o.conds.map((c) => `<li>${esc(plainCond(c))}</li>`).join("")}</ul>` : "";
    return svg + `<h5 class="dg-h">The steps</h5><p class="dg-note">The numbers on the picture.</p><ol class="dg-legend">${legend.map(([n, t, c]) => `<li><span class="dg-n" style="background:${c}">${n}</span>${esc(t)}</li>`).join("")}</ol>` + conds;
  }
  // a setup of the program (setups.json) as the chain's options: its family says the window, the session and the level, its
  // rule says reversal or break, the entry candle, the stop and the target, its words the conditions
  // the setup in two plain sentences for its trade's side (D154): what happens, then where the entry, stop and target sit
  function sentence(o) {
    const rev = o.kind !== "cont", lvl = o.first === -1 ? "low" : o.first === 1 ? "high" : "high or low", ref = (o.ref || "the last swing").replace(/^The /, "the "), win = o.window || "The window";
    const side = o.side === 1 ? "long" : o.side === -1 ? "short" : "";
    const first = rev ? `${win} takes ${ref}'s ${lvl}, then price turns back.` : `${win} breaks ${ref}'s ${lvl}, pulls back and goes on.`;
    const second = `A ${o.entry || "5m"} candle closes ${rev ? "back inside" : "on through"}: that close is the ${side ? side + " " : ""}entry. The stop sits past the ${o.stop || (rev ? "sweep" : "pullback")}, the target at ${o.target || "1.5R"}.`;
    return `${first} ${second}`;
  }
  // D157: a condition of the research (its feature's name, engine/autopsy-rules.js, the meaning in engine/features.js) said as a
  // sentence. "Behind" is the stop's side of the entry, "ahead" the target's. RSI is read from 50: against the trade means under
  // 50 for a long, over 50 for a short. What no rule here knows is shown as the research wrote it.
  const TFN = { "5m": 1, "15m": 1, "1H": 1, "4H": 1, Daily: 1, Weekly: 1 };
  const SIDE = (x) => (x === "ahead" ? "toward the target" : "on the stop's side");
  const YESNO = {
    d1IntWith: ["The Daily internal structure points with the trade", "The Daily internal structure does not point with the trade"], // D175
    rejected: ["The candle that took the level closed back across it", "The candle that took the level did not close back across it"],
    clearPath: ["A clear path: no level nearer than 1.5 times the risk toward the target", "A level stands nearer than 1.5 times the risk toward the target"],
    shallow: ["The sweep was shallow: less than a quarter of the 1H ATR past the level", "The sweep went deep: a quarter of the 1H ATR or more past the level"],
    trendAgainst: ["The Daily and 4H swings both point against the trade", "The Daily and 4H swings do not both point against the trade"],
    trendWith: ["The Daily and 4H swings both point with the trade", "The Daily and 4H swings do not both point with the trade"],
    quick: ["The turn closed within three 5m candles of the take", "The turn took longer than three 5m candles after the take"],
    zone: ["The sweep's extreme sits in a zone (FVG, order block or S/R)", "The sweep's extreme sits in no zone"],
    premium: ["A short above yesterday's middle or a long under it", "Not on the good side of yesterday's middle"],
    weekend: ["On a weekend", "Not on a weekend"],
    volTake: ["The candle that took the level had 1.5 times its usual volume", "The candle that took the level had less than 1.5 times its usual volume"],
    volLeg: ["The move off the extreme had more volume than the sweep into it", "The move off the extreme had no more volume than the sweep into it"],
    disp: ["The move off the extreme left a 5m FVG", "The move off the extreme left no 5m FVG"],
    firstHalf: ["The turn closed in the first half of the window", "The turn closed in the second half of the window"],
    lateTake: ["The level was taken 30 minutes or more into the window", "The level was taken in the window's first 30 minutes"],
    htfLevel: ["The level taken is also a previous day, 4H or week level", "The level taken is no previous day, 4H or week level"],
    refContinued: ["The session before went on in its direction", "The session before did not go on in its direction"],
    refReversed: ["The session before turned", "The session before did not turn"],
    refNothing: ["The session before did nothing clear", "The session before did something clear"],
    takesPD: ["The sweep took yesterday's high or low too", "The sweep did not take yesterday's high or low"],
    takesP4: ["The sweep took the previous 4H high or low too", "The sweep did not take the previous 4H high or low"],
    takesEq: ["The sweep took equal highs or lows too", "The sweep took no equal highs or lows"],
    topDown: ["The Weekly, Daily and 4H swings all point with the trade", "The Weekly, Daily and 4H swings do not all point with the trade"],
    topDownAgainst: ["The Weekly, Daily and 4H swings all point against the trade", "The Weekly, Daily and 4H swings do not all point against the trade"],
    zoneFvg: ["The sweep's extreme sits in an FVG", "The sweep's extreme sits in no FVG"],
    zoneOb: ["The sweep's extreme sits in an order block", "The sweep's extreme sits in no order block"],
    zoneSr: ["The sweep's extreme sits in an S/R channel", "The sweep's extreme sits in no S/R channel"],
    zoneHTF: ["The sweep's extreme sits in a zone of 1H or higher", "The sweep's extreme sits in no zone of 1H or higher"],
  };
  // the research's raw words (setups.json keeps some unpolished): the same steps as 04_setups/words.js polish()
  function polished(t) {
    return t
      .replace(/^(.*) distance (ahead|behind) (at most|more than) ([\d.]+)$/, (q, a, b, c, d) => `${a} ${c === "at most" ? "within" : "more than"} ${d} percent ${b}`)
      .replace(/^(.*) size (ahead|behind) (at most|more than) ([\d.]+)$/, "the $1 $2 $3 $4 percent tall")
      .replace(/^(.*) RSI on the trade's side more than (-?[\d.]+)$/, (q, tf, v) => (+v >= 0 ? `${tf} RSI with the trade by more than ${v}` : `${tf} RSI not more than ${Math.abs(+v)} against the trade`))
      .replace(/^(.*) RSI on the trade's side at most (-?[\d.]+)$/, (q, tf, v) => (+v >= 0 ? `${tf} RSI not more than ${v} with the trade` : `${tf} RSI at least ${Math.abs(+v)} against the trade`))
      .replace(/^candles since the (.*) change of character at most ([\d.]+)$/, "the $1 turned within the last $2 candles")
      .replace(/^candles since the (.*) change of character more than ([\d.]+)$/, "the $1 turned more than $2 candles ago")
      .replace(/^nearest level (ahead|behind) in R (at most|more than) ([\d.]+)$/, "the nearest level $1 $2 $3R away");
  }
  function plainCond(w) {
    const t = polished(String(w || "").trim()), up = (x) => x.charAt(0).toUpperCase() + x.slice(1), n = (x) => +(+x).toFixed(1);
    let m;
    if ((m = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.exec(t))) return `Only on a ${m[1]} (New York's date)`;
    if ((m = /^(\S+) RSI at least ([\d.]+) against the trade$/.exec(t))) return `${m[1]} RSI ${m[2]} points or more past 50 against the trade (under ${n(50 - m[2])} for a long, over ${n(50 + +m[2])} for a short)`;
    if ((m = /^(\S+) RSI with the trade by more than ([\d.]+)$/.exec(t))) return `${m[1]} RSI more than ${m[2]} points past 50 with the trade (over ${n(50 + +m[2])} for a long, under ${n(50 - m[2])} for a short)`;
    if ((m = /^(\S+) RSI not more than ([\d.]+) (against|with) the trade$/.exec(t))) return `${m[1]} RSI no more than ${m[2]} points past 50 ${m[3]} the trade`;
    if ((m = /^(\S+) EMA (against|with) the trade$/.exec(t))) return `The ${m[1]} EMA lines point ${m[2]} the trade`;
    if ((m = /^(\S+) EMA mixed or none$/.exec(t))) return `The ${m[1]} EMA lines show no clear direction`;
    if ((m = /^(\S+) (swing|internal) (with|against) the trade$/.exec(t)) && TFN[m[1]]) return `The ${m[1]} ${m[2]} structure points ${m[3]} the trade`;
    // the direction conditions of the families of 2026-10-25: the bias of the higher timeframes with the trade
    if ((m = /^the (\S+) (swing|internal) (with|against) the trade$/.exec(t))) return `The ${m[1]} ${m[2]} structure points ${m[3]} the trade`;
    if ((m = /^the Daily and 4H (swing|internal) (with|against) the trade$/.exec(t))) return `The Daily and the 4H ${m[1]} structure both point ${m[2]} the trade`;
    if ((m = /^sweep stop in ATRs (at most|more than) ([\d.]+)$/.exec(t))) return `The stop past the sweep is ${m[1]} ${m[2]} average candle ranges (ATR) away${m[1] === "at most" ? ": a tight stop" : ""}`;
    if ((m = /^risk percent with the sweep stop (at most|more than) ([\d.]+)$/.exec(t))) return `The risk to the stop past the sweep is ${m[1]} ${m[2]} percent of the price`;
    if ((m = /^at most ([\d.]+) levels in the path to 1\.5R$/.exec(t))) return `At most ${m[1]} levels stand between the entry and the 1.5R target`;
    if ((m = /^the nearest level (ahead|behind) (at most|more than) ([\d.]+)R away$/.exec(t))) return `The nearest level ${SIDE(m[1])} is ${m[2]} ${m[3]} times the risk away`;
    if ((m = /^position in the swing leg (at most|more than) (-?[\d.]+)$/.exec(t))) return `Where price sits in the live swing leg is ${m[1]} ${m[2]} (0 is where the leg started, 1 its furthest point)`;
    if ((m = /^position in the previous day's range toward the trade (at most|more than) (-?[\d.]+)$/.exec(t))) return `Price sits ${m[1]} ${m[2]} of yesterday's range in the trade's direction (1 is yesterday's high for a long, its low for a short)`;
    if ((m = /^position in today's range toward the trade (at most|more than) (-?[\d.]+)$/.exec(t))) return `Price sits ${m[1]} ${m[2]} of today's range in the trade's direction (1 is today's high for a long, its low for a short)`;
    if ((m = /^(\S+) relative volume (at most|more than) ([\d.]+)$/.exec(t))) return `The ${m[1]} candle's volume is ${m[2]} ${m[3]} times its usual`;
    if ((m = /^(\S+) ATR percent (at most|more than) ([\d.]+)$/.exec(t))) return `The ${m[1]} average candle range is ${m[2]} ${m[3]} percent of the price`;
    if ((m = /^the (\S+) turned within the last ([\d.]+) candles$/.exec(t))) return `The ${m[1]} changed character within the last ${m[2]} candles`;
    if ((m = /^the (\S+) turned more than ([\d.]+) candles ago$/.exec(t))) return `The ${m[1]} last changed character more than ${m[2]} candles ago`;
    if ((m = /^the (take|confirmation) (at most|more than) ([\d.]+) minutes after the window opened$/.exec(t))) return `The ${m[1] === "take" ? "level was taken" : "turn closed"} ${m[2]} ${m[3]} minutes after the window opened`;
    if ((m = /^(at most|more than) ([\d.]+) minutes into the window$/.exec(t))) return `${up(m[1])} ${m[2]} minutes into the window`;
    // D174: the minutes from the window's open as the research names them, before the open when negative (an early take)
    if ((m = /^minutes from the window's start to the (take|confirmation) (at most|more than) (-?[\d.e+]+)$/.exec(t))) {
      const what = m[1] === "take" ? "The level was taken" : "The turn closed", v = Math.round(+m[3]), atMost = m[2] === "at most";
      const span = (x) => (x >= 120 ? `${+(x / 60).toFixed(1)} hours` : `${x} minutes`);
      if (v < 0) return `${what} ${atMost ? "at least" : "no earlier than"} ${span(-v)} before the window opened`;
      if (v === 0 && atMost) return `${what} before the window opened, or at its open`;
      return `${what} ${m[2]} ${v} minutes after the window opened`;
    }
    if ((m = /^hour New York (at most|more than) ([\d.]+)$/.exec(t))) {
      const mins = Math.round(+m[2] * 60), clock = `${Math.floor(mins / 60) % 24}:${String(mins % 60).padStart(2, "0")}`;
      return m[1] === "at most" ? `New York's clock reads ${clock} or earlier` : `New York's clock reads later than ${clock}`;
    }
    if ((m = /^levels in the path before 1\.5R (at most|more than) ([\d.]+)$/.exec(t))) return `${up(m[1])} ${m[2]} levels stand between the entry and the 1.5R target`;
    if ((m = /^the event is a change of character: (yes|no)$/.exec(t))) return `The turn ${m[1] === "yes" ? "is" : "is not"} a change of character`;
    if ((m = /^what the reference session did (.+)$/.exec(t))) return `The earlier session did ${m[1] === "nothing" ? "nothing clear" : m[1]}`;
    if ((m = /^the (.+) (ahead|behind) (at most|more than) ([\d.]+) percent tall$/.exec(t))) return `The ${m[1]} ${SIDE(m[2])} is ${m[3]} ${m[4]} percent of the price tall`;
    if ((m = /^(.+?) (more than|within) ([\d.]+) percent (ahead|behind)$/.exec(t))) return `The ${m[1]} ${SIDE(m[4])} is ${m[2] === "within" ? `within ${m[3]} percent of the price` : `more than ${m[3]} percent of the price away`}`;
    if ((m = /^(.+?) distance (ahead|behind) present$/.exec(t))) return `There is ${/^(S\/R|FVG|[aeiouAEIOU])/.test(m[1]) ? "an" : "a"} ${m[1]} ${SIDE(m[2])}`;
    if ((m = /^no (.+?) (ahead|behind)$/.exec(t))) return `No ${m[1]} ${SIDE(m[2])}`;
    if ((m = /^(.+?) level (ahead|behind) taken: (yes|no)$/.exec(t))) return `The ${m[1]} level ${SIDE(m[2])} ${m[3] === "yes" ? "was" : "was not"} taken already`;
    if ((m = /^(\w+) (yes|no)$/.exec(t)) && YESNO[m[1]]) return YESNO[m[1]][m[2] === "yes" ? 0 : 1];
    if ((m = /^inside an S\/R channel (\S+): (yes|no)$/.exec(t))) return `Price ${m[2] === "yes" ? "is" : "is not"} inside a ${m[1]} S/R channel`;
    if ((m = /^inside an? (order block|FVG|S\/R channel)$/.exec(t))) return `Price is inside a ${m[1]}`;
    if ((m = /^the zone of (\S+)$/.exec(t))) return `The zone price sits in is a ${m[1]} one`;
    if ((m = /^the (high|low) taken before$/.exec(t))) return `The session's ${m[1]} was taken first`;
    if ((m = /^the reference range percent (at most|more than) ([\d.]+)$/.exec(t))) return `The earlier session's range is ${m[1]} ${m[2]} percent of the price`;
    if ((m = /^what the killzone before did (.+)$/.exec(t))) return `The killzone before did ${m[1] === "nothing" ? "nothing clear" : m[1]}`;
    if ((m = /^(\S+) swing (bias|trend) (with|against) the trade$/.exec(t))) return `The ${m[1]} swing ${m[2]} points ${m[3]} the trade`;
    return up(t);
  }
  // the conditions as the setup's name says them (polished by words.js): the parts between the family and the entry, stop, target
  function condsOf(s) {
    const parts = String(s.name || "").split(", ");
    if (parts.length > 4) return parts.slice(1, -3).filter((w) => w !== "buy" && w !== "sell");
    return ((s.rule && s.rule.words) || []).filter((w) => w !== "buy" && w !== "sell");
  }
  // side: the trade's own side (1 long, -1 short), D154: the picture is drawn for it, never for the other side. A reversal
  // trades against the take (a short reversal took the high), a break with it (a short break took the low).
  function fromSetup(s, side) {
    if (!s) return null;
    const r = s.rule || {}, fam = s.family || String(s.name || "").split(", ")[0];
    const m = /^(.*?): (.*?) (high or low|high|low) (reversal|break)$/.exec(fam), c = /^(.*?): 5m structure break$/.exec(fam);
    const rev = m ? m[4] === "reversal" : r.kind === 1;
    return {
      kind: rev ? "rev" : "cont", first: m ? (m[3] === "high" ? 1 : m[3] === "low" ? -1 : 0) : 0,
      ref: m ? m[2] : c ? "The last 5m swing" : "", window: m ? m[1] : c ? c[1] : "",
      // the research's own words (04_setups/words.js): a sweep stop of a break sits past the pullback, the swing is the 15m one
      entry: r.conf === 2 ? "15m" : "5m", stop: { sweep: rev ? "sweep" : "pullback", swing: "15m swing", zone: "zone" }[r.stopKind] || (rev ? "sweep" : "pullback"),
      target: r.target === 0 ? "the next level" : `${r.target || 1.5}R`, conds: condsOf(s),
      ...(side === 1 || side === -1 ? { first: rev ? -side : side, side } : {}),
    };
  }
  // each year of the family: the best and the worst variant's win rate (the line) and the middle one (the bar), the random
  // baseline in red, the 60 percent line in blue; the words in the caption under it
  function years(variants, labels = ["Year 1", "Year 2", "Year 3", "Year 4"]) {
    const W = 560, H = 190, x0 = 44, y0 = 24, h = 130, colW = (W - x0 - 16) / 4;
    const Y = (v) => y0 + h - ((v - 0.3) / 0.6) * h; // 30 to 90 percent
    let out = `<svg class="dg dg-years" viewBox="0 0 ${W} ${H}" role="img" aria-label="Each year's win rate of the variants against random">`;
    for (const v of [0.4, 0.5, 0.6, 0.7, 0.8]) out += `<line x1="${x0}" x2="${W - 16}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v === 0.6 ? C.accent : C.line}"${v === 0.6 ? ' stroke-dasharray="5 3" stroke-width="1.5"' : ""}/>` + txt(x0 - 8, Y(v) + 4, pct(v), { anchor: "end", size: 10, fill: v === 0.6 ? C.accent : C.ink2 });
    const base = variants.map((s) => s.baseline && s.baseline.win).filter(Number.isFinite), baseAvg = base.length ? base.reduce((a, b) => a + b, 0) / base.length : null;
    for (let i = 0; i < 4; i++) {
      const ws = variants.map((s) => s.years && s.years[i] && s.years[i][1]).filter(Number.isFinite).sort((a, b) => a - b);
      const cx = x0 + colW * i + colW / 2;
      if (ws.length) {
        const lo = ws[0], hi = ws[ws.length - 1], md = ws[Math.floor(ws.length / 2)];
        out += `<line x1="${cx}" x2="${cx}" y1="${Y(hi)}" y2="${Y(lo)}" stroke="${C.up}" stroke-width="2" stroke-linecap="round"/><rect x="${cx - 16}" y="${Y(md) - 4}" width="32" height="8" rx="3" fill="${C.up}"/>`;
        out += txt(cx, Y(hi) - 8, pct(hi), { anchor: "middle", size: 11, fill: C.ink, bold: true });
      }
      if (baseAvg != null) out += `<line x1="${cx - 18}" x2="${cx + 18}" y1="${Y(baseAvg)}" y2="${Y(baseAvg)}" stroke="${C.down}" stroke-width="2.5" stroke-linecap="round"/>`;
      out += txt(cx, y0 + h + 22, labels[i], { anchor: "middle", size: 10 });
    }
    out += "</svg>";
    return out + `<ul class="dg-legend dg-legend-row"><li><span class="dg-sw" style="background:${C.up}"></span>The setups: best at the top, the bar the middle one</li><li><span class="dg-sw" style="background:${C.down}"></span>Random${baseAvg != null ? `, ${pct(baseAvg)}` : ""}</li><li><span class="dg-sw dg-sw-dash" style="border-color:${C.accent}"></span>60 percent</li></ul>`;
  }

  // the road of the program, left to right
  function road(c) {
    const steps = [
      ["4 years of candles", "15 coins, 5m to Weekly, 127 features each"],
      [`${(c.candidates || 0).toLocaleString("en-US")} candidates`, "every 5m turn and every level take, both sides, every window"],
      [`${(c.rules || 0).toLocaleString("en-US")} rules`, "up to three conditions, 60 percent in each year"],
      ["The judge", `random ${c.randomGap ? `at least ${c.randomGap} points under` : "clearly under"}, shuffled outcomes find ${c.shuffled != null ? c.shuffled : "fewer"}`],
      [`${c.setups || 0} setups`, `${c.families || 0} families, ${(c.trades || 0).toLocaleString("en-US")} trades`],
      ["Found and live", "every trade to review, the detector every five minutes"],
    ];
    const W = 880, H = 120, w = (W - 20) / steps.length;
    let out = `<svg class="dg dg-road" viewBox="0 0 ${W} ${H}" role="img" aria-label="The road of the program, from the candles to the live detector"><rect width="${W}" height="${H}" fill="#fff"/>`;
    steps.forEach(([a, b], i) => {
      const x = 10 + i * w;
      out += `<rect x="${x + 4}" y="18" width="${w - 22}" height="70" rx="8" fill="${i === steps.length - 1 ? "rgba(34,171,148,.12)" : "rgba(41,98,255,.06)"}" stroke="${C.line}"/>`;
      out += txt(x + 12, 40, a, { fill: C.ink, bold: true, size: 12 });
      const words = b.split(" "), lines = [""];
      for (const wd of words) { if ((lines[lines.length - 1] + " " + wd).length > 24) lines.push(wd); else lines[lines.length - 1] = (lines[lines.length - 1] + " " + wd).trim(); }
      lines.slice(0, 3).forEach((l, k) => { out += txt(x + 12, 58 + k * 13, l, { size: 10 }); });
      if (i < steps.length - 1) out += `<path d="M${x + w - 16},53 L${x + w - 6},53 M${x + w - 10},48 L${x + w - 6},53 L${x + w - 10},58" stroke="${C.ink2}" fill="none"/>`;
    });
    return out + "</svg>";
  }
  return { chain, years, road, fromSetup, sentence, plainCond };
});

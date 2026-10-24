// D179: the account's path, one small SVG for Live and the Accounts page: the balance in percent of the start by time, the floor
// and the target as dashed lines, the start at zero. One blue for the path (Statistics' own), red for the floor, green for the
// target, nothing else coloured. A pointer over it reads the nearest point.
(function (root) {
  const NS = "http://www.w3.org/2000/svg";
  const C = { line: "#0b5cad", floor: "#b3261e", target: "#176b3d", grid: "#e9ecf0", axis: "#5b6474", zero: "#c5cad3", surface: "#ffffff" };
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short" });
  const full = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function text(parent, x, y, s, attrs) { const t = el("text", Object.assign({ x, y, fill: C.axis, "font-size": 11 }, attrs || {}), parent); t.textContent = s; return t; }
  const pc = (x) => `${x > 0 ? "+" : ""}${Math.round(x * 100) / 100}%`;

  // points: [[ms, pnl percent], ...] in time order (each closed trade); start: the account's first minute; now: its last
  function draw(box, o) {
    if (!box) return;
    box.textContent = "";
    const W = Math.max(240, box.clientWidth || 0), H = o.height || 170, padL = 44, padR = 12, padT = 10, padB = 22;
    const floor = o.floorPct == null ? -6 : o.floorPct, target = o.targetPct == null ? 10 : o.targetPct;
    let eq = 0;
    const pts = [[o.start, 0]].concat((o.points || []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0], (eq += p[1])]));
    const t0 = o.start || (pts[1] ? pts[1][0] : Date.now()), t1 = Math.max(o.now || Date.now(), pts[pts.length - 1][0], t0 + 3600000);
    const svg = el("svg", { width: W, height: H, role: "img", "aria-label": o.label || `The account from ${day.format(new Date(t0))}: ${pc(eq)}, the floor at ${floor}%, the target at +${target}%` }, box);
    const xs = (t) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
    const lo = Math.min(floor, ...pts.map((p) => p[1])), hi = Math.max(target, ...pts.map((p) => p[1])); // a last trade can close past the line
    const ys = (v) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
    for (const [v, c, w] of [[target, C.target, `+${target}%`], [0, C.zero, "0%"], [floor, C.floor, `${floor}%`]]) {
      el("line", { x1: padL, x2: W - padR, y1: ys(v), y2: ys(v), stroke: c, "stroke-width": 1, "stroke-dasharray": v === 0 ? "" : "4 4" }, svg);
      text(svg, padL - 6, ys(v) + 4, w, { "text-anchor": "end" });
    }
    // the path holds each value until the next trade closes (a step line), then runs on to now
    const d = pts.map((p, i) => (i ? `H${xs(p[0]).toFixed(1)}V${ys(p[1]).toFixed(1)}` : `M${xs(p[0]).toFixed(1)},${ys(p[1]).toFixed(1)}`)).join("") + `H${xs(t1).toFixed(1)}`;
    el("path", { d, fill: "none", stroke: C.line, "stroke-width": 2, "stroke-linejoin": "round" }, svg);
    if (pts.length <= 60) for (const p of pts.slice(1)) el("circle", { cx: xs(p[0]), cy: ys(p[1]), r: 3, fill: C.line, stroke: C.surface, "stroke-width": 1.5 }, svg);
    text(svg, padL, H - 6, day.format(new Date(t0)));
    text(svg, W - padR, H - 6, o.endLabel || "now", { "text-anchor": "end" });
    // the reading under the pointer
    const hair = el("line", { y1: padT, y2: H - padB, stroke: C.axis, "stroke-width": 1, "stroke-dasharray": "3 3", visibility: "hidden" }, svg);
    const read = el("text", { x: padL + 6, y: padT + 12, fill: C.axis, "font-size": 11, visibility: "hidden" }, svg);
    svg.addEventListener("pointermove", (e) => {
      const r = svg.getBoundingClientRect(), x = e.clientX - r.left;
      let best = pts[0]; for (const p of pts) if (xs(p[0]) <= x + 1) best = p;
      hair.setAttribute("x1", x); hair.setAttribute("x2", x); hair.setAttribute("visibility", "visible");
      read.textContent = `${full.format(new Date(best[0]))}: ${pc(best[1])}`; read.setAttribute("visibility", "visible");
    });
    svg.addEventListener("pointerleave", () => { hair.setAttribute("visibility", "hidden"); read.setAttribute("visibility", "hidden"); });
    return eq;
  }
  root.NexusAccountChart = { draw };
})(window);

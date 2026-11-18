// Reviews, the base of every part: the calls to the server and to Claude, the page's state, the facts of a trade and the list's filter.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
const ReviewsParts = {};
(function (RV) {
  const GRADES = ["A+", "A", "Skip"], GRADE_RANK = { "A+": 0, A: 1, Skip: 2 };
  // quick answers both ways (the trader, 2026-10-05: "why the Quick answers are all related to losses?"): each right one mirrors a wrong one
  const KZ_CODE = { London: "London", NYAM: "New York AM", NYPM: "New York PM" }, KILLZONES = ["London", "New York AM", "New York PM"];
  const TFS_NEW = [["1m", "1m"], ["5m", "5m"], ["15m", "15m"], ["1h", "1H"], ["4h", "4H"]];
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const price = (x) => (Math.abs(x) >= 1000 ? x.toFixed(1) : Math.abs(x) >= 100 ? x.toFixed(2) : Math.abs(x) >= 1 ? x.toFixed(4) : x.toPrecision(4));
  const pct = (a, b) => ((Math.abs(a - b) / b) * 100).toFixed(2) + "%";
  const api = async (method, url, body) => {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.message || d.error || `The server answered ${res.status}`);
    return d;
  };

  // (the trader, 2026-10-11: "i need to be able to stop claude from doing its thing ... in all claude interactions"): every
  // call of Claude is named; Stop ends the page's wait and the process on the server, and nothing of the answer is kept
  const calls = new Map(); // call id -> { kind, ctrl }
  const claude = async (kind, url, body) => {
    const id = `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, ctrl = new AbortController();
    calls.set(id, { kind, ctrl });
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Claude-Call": id }, body: JSON.stringify(body), cache: "no-store", signal: ctrl.signal });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { const e = new Error(d.message || d.error || `The server answered ${res.status}`); e.stopped = d.code === "stopped"; throw e; }
      return d;
    } catch (e) {
      if (ctrl.signal.aborted && !e.stopped) { const x = new Error("Stopped. Claude's answer was not kept."); x.stopped = true; throw x; }
      throw e;
    } finally { calls.delete(id); }
  };
  function stopClaude(kinds) {
    for (const [id, c] of calls) if (kinds.includes(c.kind)) {
      c.ctrl.abort();
      fetch("/api/reviews/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ call: id }), cache: "no-store" }).catch(() => {});
    }
  }
  const STOP_KINDS = { fill: ["story", "verdict", "script"] };
  // a wait on Claude: what it does, and Stop beside it
  const waitLine = (text, kind) => `<div class="review-wait-row"><p class="k review-wait">${text}</p><button type="button" class="btn ghost sm review-stop" data-stop="${kind}" aria-label="Stop Claude">Stop</button></div>`;

  // picking: the New trade form is open (before the chart); draft: its choice, the chart open at the moment, no position yet
  RV.trades = null; RV.cur = null; RV.draft = null; RV.picking = null; RV.active = false; RV.pendingRoute = null; RV.pendingBacktestRoute = null; RV.thinking = false; RV.editing = null; RV.undoMsg = null; RV.before = null;
  const reads = {}; // trade id -> { trade, lessons, facts } from /api/reviews/trades/read, or "reading"
  // The read of each trade (its lessons' lines and results) is remembered on this computer and painted with the first frame;
  // the fresh one replaces it when it comes. A trade with lessons never read before keeps what is below hidden until the read
  // arrives (2.5 s at most): arriving later it would push everything below it (a layout shift).
  const READS_KEY = "nexusLabReads", freshRead = new Set(), shownRest = new Set();
  const cachedReads = (() => { try { return JSON.parse(localStorage.getItem(READS_KEY) || "{}") || {}; } catch (e) { return {}; } })();
  function keepRead(id, got) { cachedReads[id] = got; try { localStorage.setItem(READS_KEY, JSON.stringify(cachedReads)); } catch (e) { /* storage blocked or full: the read is asked again */ } }
  const showRest = () => { const r = $("reviewRest"); if (r) r.classList.remove("review-pending"); };
  RV.ground = []; // what the trader and Claude agreed, kept for every trade; a rule names its setup (/api/reviews/ground)
  RV.naming = null; // the names Claude suggested for the open trade, or "asking"
  RV.whying = null; // the lines of why Claude suggested for the open trade's grade, or "asking"
  const filter = { source: "all", state: "", backtest: "new", kind: "", lock: "open" }; // lock (2026-11-07): under To review, "open" the trades whose position is not locked yet, "locked" the locked ones, "" both // kind: "forward" the detector's trades, "backtest" the found ones, "" both // "all": every trade of the list (the rules setups left the data)
  const phrasing = {}; // box id -> "asking" or { text }
  const compose = {}; // trade id -> the message being written
  const byId = (id) => (RV.trades || []).find((t) => t.id === id) || null;
  const current = () => byId(RV.cur);

  // ---- the facts of a trade
  const kzOf = (t) => (t.rules && KZ_CODE[t.rules.kz]) || (typeof NexusOverlay !== "undefined" ? NexusOverlay.SETTINGS.sessions.filter((x) => KILLZONES.includes(x.name) && NexusOverlay.inSession(t.entryTime, x)).map((x) => x.name)[0] : null) || null;
  // the result: the rules' outcome of a setup, or the trader's own trade once locked
  // the result: the trade run to its stop or its target (a rules setup's is worked out by the server under the trader's rule,
  //; the trader's own once locked), else what the study recorded for the setup
  const ranOf = (t) => (t.result && (t.result.exit === "stop" || t.result.exit === "target") && Number.isFinite(t.result.R) ? t.result : null);
  // the trader, 2026-10-19: "why doesn't Reviews show if the trade is losing or winning": a review taken from Forward or Backtest
  // has no result of its own until it is locked; its system trade's result says it meanwhile
  const sysR = (t) => { const f = typeof RV.systemOf === "function" ? RV.systemOf(t) : null; return f && f.result && Number.isFinite(f.result.R) ? f.result.R : null; };
  const rOf = (t) => (ranOf(t) ? ranOf(t).R : t.rules && t.rules.outcome && Number.isFinite(t.rules.outcome.R) ? t.rules.outcome.R : sysR(t));
  const rewardOf = (t) => Math.abs(t.target - t.entry) / Math.abs(t.entry - t.stop);
  // when the trade ended: the rules' outcome, or the locked trade's result
  const exitOf = (t) => (ranOf(t) && Number.isFinite(ranOf(t).at) ? ranOf(t).at : t.rules && t.rules.outcome && Number.isFinite(t.rules.outcome.mins) ? t.entryTime + t.rules.outcome.mins * 60000 : null);
  const endOf = (t) => { const mins = ranOf(t) && Number.isFinite(ranOf(t).mins) ? ranOf(t).mins : t.rules && t.rules.outcome ? t.rules.outcome.mins : null; return t.entryTime + (t.rules && mins != null ? Math.min(Math.max(20 * 3600000, (mins + 180) * 60000), Math.max(4 * 3600000, (mins + 180) * 60000)) : 24 * 3600000); };
  const titleOf = (t) => t.name || "Unnamed";
  const rText = (r) => `${r > 0 ? "+" : ""}${r.toFixed(1)}R`;

  // ---- the list
  function filtered(all) {
    const q = $("reviewSearch").value.trim().toLowerCase(), src = filter.source, st = filter.state, g = $("reviewGrade").value, kz = $("reviewKz").value, tf = $("reviewTf").value, rng = all ? null : RV.whenRange();
    const list = (RV.trades || []).filter((t) => {
      if (src === "bin" ? !t.deletedAt : t.deletedAt) return false;
      if (all) return true;
      if (src === "rules" && t.source !== "rules") return false;
      if (src === "mine" && t.source !== "mine") return false;
      if (g && (g === "none" ? t.grade : t.grade !== g)) return false;
      if (st === "done" ? !t.submitted : st === "todo" ? t.submitted || (filter.lock === "open" ? !!t.locked : filter.lock === "locked" ? !t.locked : false) : false) return false; // To review: not submitted, split by the Lock row (To draw, Ready, Both)
      if (kz && (kz === "none" ? kzOf(t) : kzOf(t) !== kz)) return false;
      if (tf && t.tf !== tf) return false;
      if (rng && !(t.entryTime >= rng[0] && t.entryTime < rng[1])) return false;
      if (q && ![t.coin, t.name, t.tf, kzOf(t), ...(t.tags || []), ...(t.dialog || []).map((m) => m.text)].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    const key = { new: (t) => -t.entryTime, old: (t) => t.entryTime, grade: (t) => (t.grade in GRADE_RANK ? GRADE_RANK[t.grade] : 9), r: (t) => -(rOf(t) == null ? -99 : rOf(t)) }[$("reviewSort").value];
    return list.sort((a, b) => key(a) - key(b) || b.entryTime - a.entryTime);
  }
  Object.assign(RV, {
    GRADES, KILLZONES, TFS_NEW, berlin, clock, esc, price, pct, api, claude, stopClaude, STOP_KINDS, waitLine, reads, freshRead, shownRest,
    cachedReads, keepRead, showRest, filter, phrasing, compose, byId, current, kzOf, ranOf, rOf, rewardOf, exitOf, endOf, titleOf, rText,
    filtered
  });
})(ReviewsParts);

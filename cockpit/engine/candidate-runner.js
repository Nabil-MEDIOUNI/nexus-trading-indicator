// Runs the frozen research candidates (research/frozen-candidates.json) on a candle series. Node only, no network, no files.
// One measurement for three users: the forward recorder (tools/shadow.js) on live Kraken candles, the Backtesting page and the nightly
// backtest (tools/backtest.js) on Binance history. They all call observe(), so a forward record and a backtest cannot disagree.
//   observe(cand, ev, m5, closedUntil)   one observation of one spec on one event, settled on the closed 5m candles. Pure.
//   run(CA, cands, data, opts)           every observation of every candidate on one coin: the events of engine/candidates.js
//   toSetup(cand, obs, coin)             an observation as a backtest row (the fields of a detector setup that the page reads)
// Everything is gross R (no fee), like the research that chose the rules.
const SP = require("./specs.js");
const ST = require("./settlement.js");

const M5 = 300000;
const TFM = { "5m": 300000, "15m": 900000 };
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);

// One observation of one spec on one event, settled on the closed 5m candles up to closedUntil. Pure.
function observe(cand, ev, m5, closedUntil) {
  const spec = cand.spec, fade = !!spec.entryRule.fade, retrace = spec.entryRule.retraceFraction || spec.entryRule.retestLevel || spec.entryRule.retraceToFvg;
  const rev = SP.retraceEvent(spec, ev);
  const res = rev ? SP.evaluate(spec, rev) : null;
  if (!res || !res.qualified) return null;
  const plan = res.plan, base = {
    id: `${cand.specId}|${ev.symbol}|${ev.confirmedAt}|${ev.dir}`, specId: cand.specId, coin: ev.symbol, session: ev.session, dir: ev.dir, fade,
    triggerTf: ev.triggerTimeframe, triggerKind: ev.triggerKind, confirmedAt: ev.confirmedAt, entry: plan.entry, stop: plan.stop, target: plan.target, plannedR: r3(plan.plannedR),
    stopKind: plan.stopReference && plan.stopReference.kind, targetKind: plan.targetReferences && plan.targetReferences[0] && plan.targetReferences[0].kind,
    // Why this level and not another: specs.js already works this out for every qualified event (evaluate()'s plan.stopReference.rationale
    // and plan.targetRationale), it just never left the research layer before 2026-09-28. Carried through so the trade detail can say it.
    stopRationale: plan.stopReference && plan.stopReference.rationale, targetRationale: plan.targetRationale || null,
    checks: (res.checks || []).map((x) => ({ id: x.id, text: x.text, pass: x.pass, value: x.value })),
  };
  let startAt = ev.confirmedAt;
  if (retrace) {
    const expiryMs = (spec.entryRule.expiryMinutes || 180) * 60000;
    const fl = ST.fillLimit({ dir: ev.dir, level: plan.entry, stop: plan.stop, cancelPrice: plan.target, confirmedAt: ev.confirmedAt, expiryMs }, m5, closedUntil);
    base.expiresAt = ev.confirmedAt + expiryMs;
    if (!fl.filled) {
      if (fl.reason === "expired" || fl.reason === "ran-away") return Object.assign(base, { state: "cancelled", reason: fl.reason });
      return Object.assign(base, closedUntil < base.expiresAt ? { state: "waiting" } : { state: "cancelled", reason: "expired" });
    }
    base.filledAt = fl.fillBar;
    if (fl.stoppedOnFillBar) return Object.assign(base, { state: "closed", outcome: "stop", r: -1, closedAt: fl.fillBar + M5 });
    startAt = fl.fillBar + M5;
  }
  const path5 = ST.pathOf({ dir: ev.dir, entry: plan.entry, stop: plan.stop, confirmedAt: startAt }, m5, closedUntil, plan.plannedR + 1e-9);
  const out = ST.resolve(path5, plan.plannedR);
  if (out.outcome === "stop") return Object.assign(base, { state: "closed", outcome: "stop", r: -1, closedAt: out.resolvedAt + M5 });
  if (out.outcome === "target") return Object.assign(base, { state: "closed", outcome: "target", r: r3(plan.plannedR), closedAt: out.resolvedAt + M5 });
  return Object.assign(base, { state: "open", filledAt: base.filledAt || ev.confirmedAt });
}

// Every observation of the candidates on one coin. CA: engine/candidates.js. data: { m5, m15, h1, h4, d } closed candles.
// opts: { symbol, fromTime, toTime, source } (events confirmed inside [fromTime, toTime] only). closedUntil is the end of the last 5m candle.
function run(CA, cands, data, opts) {
  const m5 = data.m5, closedUntil = m5.length ? m5[m5.length - 1].time + M5 : 0;
  const c = CA.prepare(data, opts.source || { exchange: "Binance", sourceRole: "research" });
  const evOpts = { symbol: opts.symbol, fromTime: opts.fromTime - 6 * 3600000, toTime: opts.toTime || closedUntil, closedUntil }; // a few hours of lead-in, like the recorder
  const fadeNeeded = cands.some((k) => k.spec.entryRule.fade);
  const evs = CA.events(c, evOpts).concat(fadeNeeded ? CA.events(c, Object.assign({ fade: true }, evOpts)) : []);
  const out = [];
  for (const ev of evs) {
    if (ev.invalidReason || ev.confirmedAt < opts.fromTime) continue;
    ev.features = CA.features(ev);
    for (const cand of cands) {
      if (!!cand.spec.entryRule.fade !== !!ev.isFade || !cand.spec.sessions.includes(ev.session)) continue;
      const x = observe(cand, ev, m5, closedUntil);
      if (x) out.push(x);
    }
  }
  return out;
}

// An observation as a backtest row: the fields of a detector setup that the page, the trade panel and the report read. Only filled
// (or entered) observations become rows: an order that never filled is not a trade. R is gross and says so (grossR).
function toSetup(cand, obs, coin) {
  if (obs.state !== "open" && obs.state !== "closed") return null;
  const limit = Number.isFinite(obs.filledAt) && obs.filledAt !== obs.confirmedAt;
  const tf = limit ? "5m" : obs.triggerTf, time = limit ? obs.filledAt : obs.confirmedAt - (TFM[obs.triggerTf] || 900000);
  const closed = obs.state === "closed", name = cand.livePattern || cand.label;
  return {
    key: obs.id, coin, styleId: cand.specId, setupId: cand.specId, setupName: name, pattern: name,
    execTf: tf === "5m" ? "m5" : "m15", dir: obs.dir, grade: "-", sess: obs.session, time, entryTime: time,
    entry: obs.entry, stop: obs.stop, target: obs.target, targetKind: obs.targetKind || null, stopKind: obs.stopKind || null, stopMethod: obs.stopKind || null, targetMethod: obs.targetKind || null,
    stopRationale: obs.stopRationale || null, targetRationale: obs.targetRationale || null,
    rewardR: obs.plannedR, riskPct: null, outcome: closed ? (obs.r > 0 ? "win" : "loss") : "open", rGross: closed ? obs.r : null, rMultiple: closed ? obs.r : null, feeR: 0, grossR: true,
    resolvedTime: closed ? obs.closedAt - M5 : null, exitKind: closed ? obs.outcome : null, state: limit ? "limit filled" : "entered at the trigger close",
    checks: obs.checks || null, groupKey: `${cand.specId}|${coin}|${obs.confirmedAt}`, zone: { kind: "sweep" }, scenario: null, confluences: [], points: 0, mode: "candidate",
  };
}

module.exports = { observe, run, toSetup, M5 };

// CandidateSpec: a frozen, versioned, declarative setup rule, and the one evaluator every path uses. Pure.
//
// A spec is data (JSON), hashed with canonical.js. Its conditions name features from candidates.features(); nothing else can
// be read, so a spec cannot use RSI, volume, equal highs / lows, fees, money or approvals (validateSpec rejects those names).
//
// evaluate(spec, event) -> { qualified, rejectReason, checks[], plan }
//   checks   every condition with pass / fail and the value it read, then the stop, target and 1.5R checks
//   plan     entry (the trigger close), the stop beyond the structural reference plus the buffer, and the FIRST realistic
//            structural target: the nearest opposing reference beyond the entry from the spec's reference groups. A candidate
//            whose first reference is below minimumR is rejected; a farther reference is never used to qualify it.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./canonical.js"), require("./settlement.js"));
  else root.NexusSpecs = factory(root.NexusCanonical, root.NexusSettlement);
})(typeof self !== "undefined" ? self : this, function (C, ST) {
  const FORBIDDEN = /(^|[._-])(rsi|rsicross|vol|volume|volback|volrank|volratio|eq|eqh|eql|equal|fee|feer|usd|dollar|account|position|positionsize|riskusd|dailyrisk|approved|approval|ai|grade|trust|rank|ranking)([._-]|$)/i;
  const OPS = {
    eq: (v, x) => v === x, ne: (v, x) => v !== x, in: (v, x) => Array.isArray(x) && x.includes(v), notIn: (v, x) => Array.isArray(x) && !x.includes(v),
    gte: (v, x) => v != null && v >= x, lte: (v, x) => v != null && v <= x, truthy: (v) => !!v, falsy: (v) => !v,
  };
  const STOP_KINDS = ["break-leg-extreme", "killzone-extreme", "swing-15m", "swing-1h", "swing-4h", "level-pd", "level-p4h", "level-prevKz", "level-asia", "ob-1h", "ob-4h", "fvg-1h", "fvg-4h"];
  const REF_GROUPS = ["levels", "swings", "fib", "zones"];
  const SESSIONS = ["London", "NYAM", "NYPM"];

  // Returns a list of problems (empty when valid).
  function validateSpec(s) {
    const p = [];
    const need = ["specId", "semanticVersion", "createdAt", "status", "sessions", "universe", "dataPolicy", "trigger", "context", "entryRule", "stopRule", "targetRule", "dedupeRule", "overlapRule", "settlementRule", "postExitPolicy", "hypothesis", "successCriterion", "alternativesExamined"];
    for (const k of need) if (s == null || s[k] === undefined) p.push(`missing ${k}`);
    if (p.length) return p;
    if (!/^[a-z0-9-]+$/.test(s.specId)) p.push("specId must be lower-case words joined with -");
    if (!/^\d+\.\d+\.\d+$/.test(s.semanticVersion)) p.push("semanticVersion must be x.y.z");
    if (!["candidate", "frozen", "retired"].includes(s.status)) p.push("status must be candidate, frozen or retired");
    if (!Array.isArray(s.sessions) || !s.sessions.length || s.sessions.some((x) => !SESSIONS.includes(x))) p.push("sessions must be London, NYAM and / or NYPM");
    const tfs = s.trigger.allowedTimeframes;
    if (!Array.isArray(tfs) || !tfs.length || tfs.some((x) => !["5m", "15m", "1m"].includes(x))) p.push("trigger.allowedTimeframes must be 5m, 15m (1m only with equivalent data)");
    if (!STOP_KINDS.includes(s.stopRule.kind)) p.push(`stopRule.kind must be one of ${STOP_KINDS.join(", ")}`);
    if (!(s.targetRule.minimumR >= 1.5)) p.push("targetRule.minimumR must be at least 1.5");
    if (s.targetRule.firstRealisticStructuralTarget !== true) p.push("targetRule.firstRealisticStructuralTarget must be true");
    const groups = s.targetRule.referencePolicy && s.targetRule.referencePolicy.groups;
    if (!Array.isArray(groups) || !groups.length || groups.some((g) => !REF_GROUPS.includes(g))) p.push(`targetRule.referencePolicy.groups must be one or more of ${REF_GROUPS.join(", ")}`);
    const conds = (s.entryRule && s.entryRule.conditions) || [];
    for (const c of conds) {
      if (!c || typeof c.feature !== "string" || !OPS[c.op]) { p.push(`bad condition ${JSON.stringify(c)}`); continue; }
      if (FORBIDDEN.test(c.feature)) p.push(`condition reads a forbidden feature: ${c.feature}`);
    }
    for (const f of (s.context.includedFeatures || [])) if (FORBIDDEN.test(f)) p.push(`includedFeatures lists a forbidden feature: ${f}`);
    for (const c of (s.entryRule && s.entryRule.planConditions) || []) if (!["plannedR", "riskPct"].includes(c.field) || !OPS[c.op]) p.push(`bad plan condition ${JSON.stringify(c)}`);
    if (s.settlementRule.version !== ST.RULE.version) p.push(`settlementRule.version must be ${ST.RULE.version}`);
    return p;
  }
  const specKey = (s) => `${s.specId}@${s.semanticVersion}`;
  const specHash = (s) => C.hashOf(s);

  function stopFrom(spec, ev) {
    const ref = ev.stopRefs && ev.stopRefs[spec.stopRule.kind];
    if (!ref) return { no: `no ${spec.stopRule.kind} reference` };
    const buf = spec.stopRule.bufferPolicy || { kind: "pct", value: 0 };
    const stop = ref.price * (1 - ev.dir * (buf.kind === "pct" ? buf.value : 0));
    const risk = (ev.entry - stop) * ev.dir;
    if (!(risk > 0)) return { no: "stop not beyond the entry" };
    const minRisk = (spec.stopRule.invalidationReferencePolicy && spec.stopRule.invalidationReferencePolicy.minRiskPct) || 0;
    if (risk / ev.entry < minRisk) return { no: "stop closer than the minimum risk" };
    return { stop, risk, ref };
  }

  // Research entry "retrace": the entry is a limit order at a fraction of the break leg back from the trigger close (spec.entryRule.retraceFraction).
  // Returns the event with the entry replaced, so evaluate() sizes the stop and the target from the limit price. No fraction: the event itself.
  function retraceEvent(spec, ev) {
    if (spec.entryRule && spec.entryRule.retestLevel) {
      // a limit order at the level the trigger broke (the flip zone): only when the trigger close is beyond it
      const bl = ev.brokenLevel;
      if (!bl || ev.isFade || (ev.entry - bl.price) * ev.dir <= 0) return null;
      return Object.assign({}, ev, { entry: bl.price, triggerEntry: ev.entry });
    }
    if (spec.entryRule && spec.entryRule.retraceToFvg) {
      // a limit order at the near edge of the fair value gap the break leg itself left behind (the ICT idea: enter on the
      // gap's mitigation, not an arbitrary fraction of the leg): the edge price reaches first coming back from the breakout,
      // the top of a bullish gap or the bottom of a bearish one. No gap in this leg: nothing to retrace to, no candidate.
      const g = ev.triggerFvg;
      if (!g || ev.isFade) return null;
      const level = ev.dir === 1 ? g.hi : g.lo;
      return Object.assign({}, ev, { entry: level, triggerEntry: ev.entry });
    }
    const fr = spec.entryRule && spec.entryRule.retraceFraction;
    if (!fr) return ev;
    const leg = ev.stopRefs && ev.stopRefs["break-leg-extreme"];
    if (!leg) return null;
    const level = ev.entry - ev.dir * fr * Math.abs(ev.entry - leg.price);
    return Object.assign({}, ev, { entry: level, triggerEntry: ev.entry });
  }

  function evaluate(spec, ev) {
    const checks = [];
    const fail = (reason) => ({ qualified: false, rejectReason: reason, checks, plan: null });
    if (ev.invalidReason) return fail(ev.invalidReason);
    if (!spec.sessions.includes(ev.session)) return fail("session not in the spec");
    if (!spec.trigger.allowedTimeframes.includes(ev.triggerTimeframe)) return fail("trigger timeframe not in the spec");
    const kinds = spec.trigger.confirmation && spec.trigger.confirmation.kinds;
    if (kinds && !kinds.includes(ev.triggerKind)) return fail(`trigger is a ${ev.triggerKind}`);
    const minMin = (spec.trigger.confirmation && spec.trigger.confirmation.minMinutesIntoKillzone) || 0;
    if (ev.killzone.minutesIn <= minMin && minMin > 0) return fail(`within the first ${minMin} minutes of the killzone`);
    const f = ev.features || (ev.features = require_features(ev));
    for (const c of spec.entryRule.conditions || []) {
      const v = f[c.feature], pass = OPS[c.op](v, c.value);
      checks.push({ id: c.feature, text: c.text || `${c.feature} ${c.op} ${JSON.stringify(c.value)}`, pass, value: v === undefined ? null : v });
    }
    const firstFail = checks.find((x) => !x.pass);
    const s = stopFrom(spec, ev);
    checks.push({ id: "stop", text: `stop beyond the ${spec.stopRule.kind} reference`, pass: !s.no, value: s.no || null });
    let plan = null, tFail = null;
    if (!s.no) {
      const groups = spec.targetRule.referencePolicy.groups;
      const refs = ev.targetRefs.filter((r) => groups.includes(r.group));
      // the trader: "the first realistic target must offer at least 1.5R": with firstAtLeastMinimum a nearer reference is skipped, not a reason to pass
      const first = spec.targetRule.firstAtLeastMinimum ? refs.find((r) => ((r.price - ev.entry) * ev.dir) / s.risk >= spec.targetRule.minimumR - 1e-9) : refs[0];
      if (!first) tFail = "no opposing structural reference beyond the entry";
      else {
        const T = ((first.price - ev.entry) * ev.dir) / s.risk;
        if (T < spec.targetRule.minimumR - 1e-9) tFail = `first realistic target is ${Math.round(T * 100) / 100}R, below ${spec.targetRule.minimumR}R`;
        plan = { entry: ev.entry, stop: s.stop, target: first.price, plannedR: T, stopReference: { kind: s.ref.kind, price: s.ref.price, knownAt: s.ref.knownAt, rationale: s.ref.rationale },
          stopBufferPolicy: spec.stopRule.bufferPolicy, targetReferences: refs.slice(0, 8).map((r, k) => ({ kind: r.kind, price: r.price, knownAt: r.knownAt, role: k === 0 ? "first-target" : "beyond-first", rationale: r.rationale, r: ((r.price - ev.entry) * ev.dir) / s.risk })),
          targetRationale: `the nearest opposing structure beyond the entry: ${first.rationale}` };
      }
      checks.push({ id: "target", text: `first realistic structural target at least ${spec.targetRule.minimumR}R`, pass: !tFail, value: plan ? Math.round(plan.plannedR * 1000) / 1000 : tFail });
    }
    // conditions on the plan itself (known at entry): planned R and the stop distance in percent of price
    for (const c of spec.entryRule.planConditions || []) {
      const v = plan ? (c.field === "plannedR" ? plan.plannedR : c.field === "riskPct" ? Math.abs(plan.entry - plan.stop) / plan.entry : null) : null;
      const pass = v !== null && OPS[c.op](v, c.value);
      checks.push({ id: `plan.${c.field}`, text: c.text || `${c.field} ${c.op} ${c.value}`, pass, value: v === null ? null : Math.round(v * 10000) / 10000 });
    }
    const planFail = checks.find((x) => x.id.startsWith("plan.") && !x.pass);
    if (firstFail) return Object.assign(fail(firstFail.text), { plan });
    if (s.no) return fail(s.no);
    if (tFail) return Object.assign(fail(tFail), { plan });
    if (planFail) return Object.assign(fail(planFail.text), { plan });
    return { qualified: true, rejectReason: null, checks, plan };
  }
  // features are attached by the caller (candidates.features); this keeps specs.js free of a dependency cycle in the browser
  function require_features(ev) {
    const F = typeof module === "object" && module.exports ? require("./candidates.js") : self.NexusCandidates;
    return F.features(ev);
  }

  const candidateIdOf = (spec, ev) => C.idOf("cand", { spec: specKey(spec), sig: ev.logicalSignalId });

  // The immutable CandidateObservation. extra: { detectedAt, engineVersion, provenance, observationStatus, sourceRole }.
  function observation(spec, ev, res, extra) {
    const x = extra || {}, p = res.plan;
    const status = x.observationStatus || (res.qualified ? "candidate" : "invalid");
    return {
      schemaVersion: "nexus-observation/1", candidateId: candidateIdOf(spec, ev), logicalSignalId: ev.logicalSignalId, overlapClusterId: ev.overlapClusterId, marketClusterId: ev.marketClusterId,
      specId: spec.specId, specVersion: spec.semanticVersion, specHash: specHash(spec), engineVersion: x.engineVersion || null,
      detectedAt: x.detectedAt || ev.confirmedAt, confirmedAt: ev.confirmedAt, symbol: ev.symbol, direction: ev.direction, dir: ev.dir, session: ev.session, killzoneDay: ev.killzoneDay,
      triggerTimeframe: ev.triggerTimeframe, triggerKind: ev.triggerKind, family: spec.family || null,
      entry: ev.entry, stop: p ? p.stop : null, target: p ? p.target : null, plannedR: p ? Math.round(p.plannedR * 10000) / 10000 : null,
      stopReference: p ? p.stopReference : null, stopBufferPolicy: p ? p.stopBufferPolicy : null, targetReferences: p ? p.targetReferences : [], targetRationale: p ? p.targetRationale : null,
      actionability: { isActionable: res.qualified, enteredAt: ev.confirmedAt, expiresAt: ev.killzone ? ev.killzone.end : null },
      observationStatus: status, duplicateOf: x.duplicateOf || null, rejectReason: res.rejectReason || null,
      atEntry: Object.assign({}, ev.atEntry, { checks: res.checks, features: ev.features || null, dataQuality: x.dataQuality || { closedCandlesOnly: true } }),
      provenance: x.provenance || null, origin: x.origin || "auto",
    };
  }

  // Required fields of an observation, with types. Returns problems (empty when valid).
  function validateObservation(o) {
    const p = [];
    const str = ["schemaVersion", "candidateId", "logicalSignalId", "overlapClusterId", "specId", "specVersion", "symbol", "direction", "session", "triggerTimeframe", "observationStatus"];
    for (const k of str) if (typeof (o && o[k]) !== "string" || !o[k].length || o[k].length > 200) p.push(`${k} must be a short string`);
    if (p.length) return p;
    if (!["long", "short"].includes(o.direction)) p.push("direction must be long or short");
    if (!SESSIONS.includes(o.session)) p.push("session must be London, NYAM or NYPM");
    if (!["candidate", "invalid", "duplicate", "settled", "unresolved"].includes(o.observationStatus)) p.push("bad observationStatus");
    for (const k of ["confirmedAt", "entry"]) if (!Number.isFinite(o[k])) p.push(`${k} must be a number`);
    if (o.observationStatus === "candidate") {
      for (const k of ["stop", "target", "plannedR"]) if (!Number.isFinite(o[k])) p.push(`${k} must be a number`);
      if (Number.isFinite(o.plannedR) && o.plannedR < 1.5 - 1e-9) p.push("plannedR below 1.5");
      if (!o.stopReference || !Number.isFinite(o.stopReference.knownAt) || o.stopReference.knownAt > o.confirmedAt) p.push("stopReference must be known at confirmation");
      for (const r of o.targetReferences || []) if (!Number.isFinite(r.knownAt) || r.knownAt > o.confirmedAt) p.push("a target reference is not known at confirmation");
    }
    if (!o.provenance || !["Kraken", "Binance", "other"].includes(o.provenance.exchange)) p.push("provenance.exchange must be Kraken, Binance or other");
    const forbidden = ["riskUsd", "positionSize", "dollarResult", "fee", "feeR", "balance", "grade", "trust", "aiReview"];
    for (const k of forbidden) if (o[k] !== undefined) p.push(`field ${k} is not allowed`);
    return p;
  }

  return { retraceEvent, validateSpec, evaluate, observation, validateObservation, candidateIdOf, specKey, specHash, OPS, STOP_KINDS, REF_GROUPS, FORBIDDEN };
});

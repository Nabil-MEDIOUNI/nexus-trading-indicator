// Orders that wait for their retest, from the candidate recorder (tools/shadow.js writes data/shadow.json, /api/shadow serves it).
// A live candidate whose entry is a limit order (a retracement or a retest of the broken level) is a setup you can place before it
// fills. Here it is a row for Enter now: the entry is the limit price, the row says so, and it goes away when the order fills (the
// recorder then saves it as a normal trade), is cancelled at the first target, or expires. Nothing here reads a candle or decides a rule.
const NexusCandidateRows = (() => {
  const TFM = { "5m": 300000, "15m": 900000 };
  let data = null, loading = false;

  async function refresh() {
    if (loading) return data;
    loading = true;
    try { const r = await fetch("/api/shadow", { cache: "no-store" }); data = r.ok ? await r.json() : null; } catch (e) { data = null; } finally { loading = false; }
    return data;
  }

  const patternOf = (cand) => (cand && (cand.livePattern || cand.label)) || "Candidate";

  // The waiting orders of the live candidates as table rows. The journal wins: an order that is already saved is not listed twice.
  function rows(now, journal) {
    if (!data || !Array.isArray(data.observations)) return [];
    const live = new Map((data.candidates || []).filter((c) => c.live).map((c) => [c.specId, c]));
    const out = [];
    for (const o of data.observations) {
      const cand = live.get(o.specId);
      if (!cand || o.state !== "waiting" || o.blockedBy || !Number.isFinite(o.expiresAt) || o.expiresAt <= now) continue;
      if (journal && journal[o.id]) continue;
      const tf = o.triggerTf, time = o.confirmedAt - (TFM[tf] || 900000);
      out.push({
        key: o.id, coin: o.coin, tf, execTf: tf === "5m" ? "m5" : "m15", time, entryTime: time, sess: o.session, dir: o.dir,
        pattern: patternOf(cand), setupName: patternOf(cand), styleId: o.specId, grade: "-", strategyStatus: "provisional",
        entry: o.entry, stop: o.stop, target: o.target, rewardR: o.plannedR, grossRR: o.plannedR, outcome: "open",
        waiting: true, entryMode: "limit", limitUntil: o.expiresAt, targetKind: o.targetKind || null, stopMethod: o.stopKind || null,
        checks: o.checks || null, candidateRule: cand.rule || null, candidateEvidence: cand.evidence || null,
      });
    }
    return out;
  }
  // Evidence for a row of a live candidate, in the shape the Evidence column reads: the development window as the main sample, the untouched
  // windows pooled as the holdout, and the forward closed trades of the journal as the recent sample. "Provisional" until 10 forward trades exist.
  function evidenceFor(styleId, journal) {
    const cand = data && (data.candidates || []).find((c) => c.specId === styleId);
    if (!cand || !cand.evidence) return null;
    const e = cand.evidence, dev = e.development || null, outs = [e.oldYears2018to2019, e.time2020to2022, e.newCoins].filter(Boolean);
    const holdN = outs.reduce((a, x) => a + x.settled, 0), hold = holdN ? outs.reduce((a, x) => a + x.avgR * x.settled, 0) / holdN : null;
    const fwd = Object.values(journal || {}).filter((t) => t && t.status === "closed" && Number.isFinite(t.rMultiple) && ((t.snapshot && t.snapshot.styleId) === styleId));
    const recent = fwd.length ? fwd.reduce((a, t) => a + t.rMultiple, 0) / fwd.length : null;
    let state = "provisional";
    if (fwd.length >= 10) state = dev && dev.avgR > 0 && hold > 0 && recent > 0 ? "supported" : recent <= 0 && hold <= 0 ? "negative" : "mixed";
    const fmt = (x) => (x === null ? "-" : `${x >= 0 ? "+" : ""}${x.toFixed(2)}R`);
    return {
      state, n: dev ? dev.settled : 0, mean: dev ? dev.avgR : null, mainN: dev ? dev.settled : 0, main: dev ? dev.avgR : null, holdN, hold, recentN: fwd.length, recent,
      required: { main: 30, hold: 10, recent: 10 }, comparableTrades: dev ? dev.settled : 0, provisional: true,
      note: `Provisional rule from the research, not validated. Development 2022 to 2026: ${fmt(dev && dev.avgR)} a trade on ${dev ? dev.settled : 0}. Untouched periods together: ${fmt(hold)} on ${holdN}. Forward, closed trades of this rule: ${fwd.length}${fwd.length ? ` at ${fmt(recent)}` : ""}. It counts as supported, mixed or negative after 10 forward trades.`,
    };
  }
  return { refresh, rows, evidenceFor, get data() { return data; } };
})();

// Setups that are forming: the trigger candle is still open (the watcher writes data/forming.json every 5 seconds during a killzone,
// /api/forming serves it). They are rows of Enter now marked "Forming" with a countdown to the candle close. Never alerted, never
// journaled: the closed candle confirms them, and then the same setup arrives as a normal row with the same key.
const NexusFormingRows = (() => {
  let data = null, loading = false;
  async function refresh() {
    if (loading) return data;
    loading = true;
    try { const r = await fetch("/api/forming", { cache: "no-store" }); data = r.ok ? await r.json() : null; } catch (e) { data = null; } finally { loading = false; }
    return data;
  }
  // now: the clock; taken: keys already confirmed (a scanned or journaled row wins); runningCoins: coins with a running trade (one trade per coin)
  function rows(now, taken, runningCoins) {
    if (!data || !Array.isArray(data.rows) || now - data.updatedAt > 30000) return [];
    const out = [];
    for (const r of data.rows) {
      if (!Number.isFinite(r.confirmsAt) || r.confirmsAt < now - 3000) continue; // its candle has closed: the confirmation scan decides
      if (taken && taken.has(r.key)) continue;
      if (runningCoins && runningCoins.has(r.coin)) continue;
      out.push(Object.assign({}, r, { forming: true, outcome: "open" }));
    }
    return out.sort((a, b) => a.confirmsAt - b.confirmsAt || a.coin.localeCompare(b.coin));
  }
  return { refresh, rows, get data() { return data; } };
})();

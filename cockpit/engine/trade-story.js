// The journal in words: what the Cockpit saw when it took a trade, what had changed when the trade closed, and what the trade
// teaches. Pure: it reads only what the journal saved (context at the entry, exitContext at the exit, afterExit, the result),
// so the page, the review and the nightly study all tell the same story, a year later too.
//
//   exitContextAt(X, c, t, trade, entryContext)  the market when the trade closed (X: trade-context.js, c: prepared candles):
//        structure per timeframe, levels, killzone, and what changed since the entry
//   storyOf(e, cuts)   { entry: [..], exit: [..], learn: [..], tags: [..] } sentences for one journal entry; tags are short
//        machine-readable labels ("4h-against", "level-before-target", "stop-too-tight", ...) the nightly study counts
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusTradeStory = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const TFS = ["m5", "m15", "h1", "h4", "d"], LABEL = { m5: "5m", m15: "15m", h1: "1H", h4: "4H", d: "Daily" };
  const KZ = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Asia: "Asia", NYLunch: "NY Lunch" };
  const CUTS = { er4h: [0.13, 0.31], volRank: [0.33, 0.65] };
  const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
  const side = (v) => (v === 1 ? "up" : v === -1 ? "down" : "mixed");
  const withOrAgainst = (v, dir) => (v === dir ? "with the trade" : v === -dir ? "against the trade" : "mixed");

  // The market when the trade closed, and what turned since the entry.
  function exitContextAt(X, c, t, trade, entryContext) {
    const ctx = X.contextAt(c, t, null), changed = [];
    const before = entryContext && entryContext.structure;
    if (before) {
      for (const tf of TFS) {
        const a = before[tf], b = ctx.structure[tf];
        if (!a || !b) continue;
        for (const [k, name] of [["bias", "swing"], ["internal", "internal structure"], ["ema", "EMA"]]) {
          if (a[k] !== null && b[k] !== null && a[k] !== undefined && b[k] !== undefined && a[k] !== b[k]) changed.push({ tf, field: k, name, from: a[k], to: b[k] });
        }
      }
    }
    return { version: 1, at: t, killzone: ctx.killzone, structure: ctx.structure, levels: ctx.levels, atr: ctx.atr, changed };
  }

  function trendWord(er, cuts) { if (!Number.isFinite(er)) return null; const c = (cuts && cuts.er4h) || CUTS.er4h; return er < c[0] ? "choppy" : er < c[1] ? "mixed" : "clean"; }
  function volWord(v, cuts) { if (!Number.isFinite(v)) return null; const c = (cuts && cuts.volRank) || CUTS.volRank; return v < c[0] ? "calm" : v < c[1] ? "normal" : "wild"; }

  function storyOf(e, cuts) {
    const entry = [], exit = [], learn = [], tags = [];
    const dir = e.dir, ctx = e.context || null, snap = e.snapshot || {}, f = (ctx && ctx.facts) || snap.facts || null;
    const kz = KZ[e.sess] || e.sess || "no killzone";

    // ---- at the entry: why the Cockpit took it
    const setup = `${e.pattern || snap.style || "Setup"}${e.grade && e.grade !== "-" ? ", grade " + e.grade : ""}, ${kz}.`;
    entry.push(snap.sweptLabel ? `${setup} Price ${snap.sweptLabel}.` : setup);
    if (e.grade === "A" || e.grade === "A+") tags.push("grade-" + e.grade);
    if (e.sess) tags.push("kz-" + e.sess);
    if (snap.scenario) {
      entry.push(`Killzone so far: ${snap.scenario}.`);
      const sc = snap.scenario, fit = (d) => (d === 1 ? sc === "broke high, holding" || sc === "swept low, back inside" : sc === "broke low, holding" || sc === "swept high, back inside");
      tags.push(fit(dir) ? "kzreact-with" : fit(-dir) ? "kzreact-against" : "kzreact-other");
    }
    if (ctx && ctx.structure) {
      const s = ctx.structure, parts = [];
      for (const tf of ["d", "h4", "h1", "m15"]) if (s[tf] && s[tf].bias !== null && s[tf].bias !== undefined) parts.push(`${LABEL[tf]} ${side(s[tf].bias)}`);
      if (parts.length) entry.push(`Swing structure: ${parts.join(", ")} (the trade is ${dir === 1 ? "long" : "short"}).`);
    }
    if (f) {
      const agree = [["Daily", f.dSw], ["4H", f.h4Sw], ["1H", f.h1Sw]].filter(([, v]) => v === dir).map(([n]) => n);
      entry.push(agree.length === 3 ? "All three higher timeframes (Daily, 4H, 1H) agreed." : agree.length ? `Higher timeframes with the trade: ${agree.join(", ")} (${agree.length} of 3).` : "No higher timeframe swing agreed with the trade.");
      if (f.h4Sw === -dir) tags.push("4h-against");
      if (f.h4Int === -dir) { entry.push("4H internal structure was against the trade."); tags.push("4h-internal-against"); }
      const tw = trendWord(f.er4h, cuts), vw = volWord(f.volRank, cuts);
      const cond = [tw && `4H trend ${tw}`, vw && `volatility ${vw}`].filter(Boolean);
      if (cond.length) entry.push(`Market: ${cond.join(", ")}.`);
      if (tw) tags.push("trend4h-" + tw);
      if (vw) tags.push("vol-" + vw);
    }
    if (Array.isArray(snap.confluences) && snap.confluences.length) entry.push(`What agreed: ${snap.confluences.join(", ")}.`);
    if (ctx && ctx.trust) {
      const tr = { take: "Take", maybe: "Maybe", skip: "Skip" }[ctx.trust] || ctx.trust;
      entry.push(`Trust at the entry: ${tr}${Number.isFinite(ctx.expR) ? ` (similar trades averaged ${ctx.expR >= 0 ? "+" : ""}${f2(ctx.expR)}R)` : ""}.`);
      tags.push("trust-" + ctx.trust);
    }
    const pl = ctx && ctx.placement;
    let inWay = [];
    if (pl) {
      const guard = (pl.stopSide || []).filter((l) => !l.protectedByStop)[0];
      const inside = (pl.stopSide || []).filter((l) => l.protectedByStop).slice(-1)[0];
      if (inside) entry.push(`Stop beyond the ${inside.kind} (${f2(inside.r)}R from the entry).`);
      else { entry.push("No structure level between the entry and the stop."); tags.push("stop-unprotected"); }
      if (guard && guard.r < 1.2) { entry.push(`The stop sat just before the ${guard.kind} (${f2(guard.r)}R): a sweep of that level would take the stop.`); tags.push("stop-before-level"); }
      // a level within 0.3R is where the entry already sits (price has to break it first); further out it is an obstacle on the way
      const ahead = (pl.targetSide || []).filter((l) => l.beforeTarget), near = ahead.filter((l) => l.r < 0.3);
      inWay = ahead.filter((l) => l.r >= 0.3);
      if (near.length) { entry.push(`The entry sat right at the ${near.slice(0, 2).map((l) => `${l.kind} (${f2(l.r)}R away)`).join(" and the ")}: price had to break it first.`); tags.push("entry-at-level"); }
      if (inWay.length) { entry.push(`In the way to the target: ${inWay.slice(0, 3).map((l) => `${l.kind} at ${f2(l.r)}R`).join(", ")}.`); tags.push("level-before-target"); }
      if (!ahead.length) entry.push("Clear path to the target: no level before it.");
    }

    // ---- at the exit
    const closed = e.status === "closed";
    if (closed) {
      const kind = e.exitKind || (e.outcome === "win" ? "target" : e.outcome === "loss" ? "stop" : null);
      const r = Number.isFinite(e.rMultiple) ? `${e.rMultiple >= 0 ? "+" : ""}${f2(e.rMultiple)}R` : "";
      exit.push(kind === "target" ? `Closed at the take profit ${r}.` : kind === "stop" ? `Closed at the stop loss ${r}.` : `Closed by hand ${r}.`);
      tags.push(kind === "target" ? "exit-target" : kind === "stop" ? "exit-stop" : "exit-hand");
      const heldMs = Number.isFinite(e.resolvedTime) && ctx && Number.isFinite(ctx.at) ? e.resolvedTime - ctx.at : null;
      if (heldMs !== null && heldMs >= 0) { const m = Math.round(heldMs / 60000); exit.push(`Held ${m >= 120 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + " minutes"}.`); if (kind === "stop" && m <= 30) tags.push("fast-stop"); }
      const a = e.afterExit;
      const xc = e.exitContext;
      if (xc && Array.isArray(xc.changed) && xc.changed.length) {
        const turned = xc.changed.filter((c) => c.tf !== "d").map((c) => `${LABEL[c.tf]} ${c.name} ${side(c.from)} to ${side(c.to)}`);
        if (turned.length) exit.push(`Changed while the trade ran: ${turned.join(", ")}.`);
        const against = xc.changed.filter((c) => c.to === -dir && c.field !== "ema" && (c.tf === "m15" || c.tf === "h1"));
        if (against.length && kind === "stop") tags.push("structure-turned");
      } else if (xc) exit.push("The structure on every timeframe was the same as at the entry.");
      if (a && a.verdict && a.verdict !== "watching") { exit.push(a.text); tags.push(a.verdict); }
    }

    // ---- what to learn: facts from this trade that the nightly study counts across many trades
    if (closed) {
      const kind = e.exitKind || (e.outcome === "win" ? "target" : e.outcome === "loss" ? "stop" : null);
      const v = e.afterExit && e.afterExit.verdict;
      if (kind === "stop" && v === "stop-too-tight") learn.push("The idea was right and the stop was too close: price reached the old target after stopping out. Count how often this happens for this setup before widening stops.");
      if (kind === "stop" && v === "stop-was-right") learn.push("The stop did its job: price kept going against the trade. The entry idea was wrong, look at what was against it at the entry.");
      if (kind === "target" && v === "target-too-close") learn.push("The target left money on the table: price ran 1R past it. A candidate for a larger target when the path is clear.");
      if (kind === "target" && v === "target-was-right") learn.push("The target was well placed: price came back to the entry after it.");
      if (kind === "stop" && tags.includes("level-before-target")) learn.push(`A level stood before the target (${inWay[0] ? inWay[0].kind : "a level"}). Check if trades with a level in the way lose more often.`);
      if (kind === "stop" && tags.includes("entry-at-level")) learn.push("The entry was right at a level on the target side. Check if entries that still have to break a level lose more often.");
      if (kind === "stop" && tags.includes("4h-internal-against")) learn.push("4H internal structure was against the trade. In the backtest this is one of the weakest groups.");
      if (kind === "stop" && tags.includes("trust-skip")) learn.push("Trust was Skip at the entry: the track record of these conditions was already negative.");
      if (kind === "stop" && tags.includes("fast-stop")) learn.push("Stopped within 30 minutes: the entry was early or the stop was inside the normal noise.");
      if (kind === "stop" && tags.includes("structure-turned")) learn.push("15m or 1H structure turned against the trade before the stop: an early warning the review can test as an exit rule (the rules today keep the trade until stop or target).");
      if (kind === "target" && tags.includes("trust-skip")) learn.push("Won although trust was Skip: one trade does not change the ranking, it is counted with the others.");
      if (!learn.length) learn.push(kind === "target" ? "A clean win by the rules." : kind === "stop" ? "A loss by the rules. One loss changes nothing; the nightly study looks for patterns across trades." : "Closed by hand: note why, so the review can tell a rule break from a good decision.");
    }
    return { entry, exit, learn, tags };
  }

  // One lesson per closed trade, so trades can be grouped and the weak ones learned from:
  //   good        a win by the rules
  //   slop        a loss in a market that was not clean (two or more of the conditions that lose on history)
  //   improvable  a loss where one thing was wrong: the stop (price reached the old target after it) or the entry (it sat
  //               right at a level that still had to break)
  //   normal      a loss inside the rules, nothing to fix: part of the plan
  const SLOP = ["kzreact-against", "trend4h-mixed", "4h-internal-against", "vol-wild", "structure-turned", "fast-stop"];
  function lessonOf(e, story) {
    if (e.status !== "closed" || !Number.isFinite(e.rMultiple)) return null;
    const s = story || storyOf(e), tags = s.tags;
    if (e.rMultiple > 0) return { kind: "good", label: "Good trade", text: "A win by the rules." };
    const slop = SLOP.filter((x) => tags.includes(x));
    if (slop.length >= 2) return { kind: "slop", label: "Slop", text: `The market was not clean: ${slop.map((x) => SLOP_WORDS[x]).join(", ")}. Trades like this are the ones to leave out.`, why: slop };
    if (tags.includes("stop-too-tight")) return { kind: "improvable", label: "Stop", text: "The idea was right, the stop was too close: price reached the old target after the stop." };
    if (tags.includes("entry-at-level")) return { kind: "improvable", label: "Entry", text: "The entry sat right at a level on the target side that price still had to break." };
    return { kind: "normal", label: "Normal loss", text: "A loss inside the rules. Nothing to fix: it is part of the plan." };
  }
  const SLOP_WORDS = { "kzreact-against": "the killzone reacted against the trade", "trend4h-mixed": "the 4H trend was mixed", "4h-internal-against": "the 4H internal structure was against it", "vol-wild": "the coin was wild", "structure-turned": "the 15m or 1H structure turned during the trade", "fast-stop": "it was stopped within 30 minutes" };

  // Tags known at the entry (the others describe the exit and what came after it).
  const isEntryTag = (g) => !/^(exit-|fast-stop|structure-turned|stop-|target-|no-clear)/.test(g) || g === "stop-unprotected" || g === "stop-before-level";

  return { exitContextAt, storyOf, lessonOf, trendWord, volWord, isEntryTag };
});

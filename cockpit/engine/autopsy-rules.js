// The autopsy program's rules as the system reads them (D145, D147): one module for the setup builders and the live detector,
// so a rule found by the research (research/autopsy/03_judge/grow.py) is evaluated live by the same words. A rule is a list of
// conditions on features read on the trade's side: "ahead" is above the price for a buy and below it for a sell, a state is
// "with the trade" (1) or "against the trade" (-1), the RSI is its distance from 50 toward the trade. The feature names are the
// grower's, exactly.
//
//   features(ctx)            -> { name: value } for one candidate: ctx = { get(col) the master dataset's 5m row (engine/features.js
//                               columns), side 1 | -1, htf { rsi_15m, relVol_15m, atrPct_15m, ... of 1h and 4h }, risk { riskPct,
//                               stopAtr } for a base C rule or { riskPctSweep, stopAtrSweep } for base L, lvl { pair, first, kind,
//                               before, refDuring, confChoch, touchMin, confMin, refRangePct, f2: { zone: 0 | 1, ... } } for base L }
//   path(get, side, riskPct) -> { pathN, nearest, against }: the levels in the trade's direction nearer than 1.5R, the nearest ahead
//                               and the nearest behind, in R
//   holds(rule, feats)       -> true when every condition of the rule holds on these features
//   WINDOW, SHORT            -> the windows' names by their code
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusAutopsyRules = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const WINDOW = { 1: "Asia", 2: "London", 3: "after London", 4: "New York AM", 5: "New York midday", 6: "New York PM", 7: "after New York PM" };
  const SHORT = { 1: "Asia", 2: "London", 3: "After London", 4: "NY AM", 5: "NY midday", 6: "NY PM", 7: "After NY PM" };
  const TFW = { own: "5m", "15m": "15m", "1h": "1H", "4h": "4H", "1d": "Daily", "1w": "Weekly" };
  const LEVELS = ["pdhDist", "pdlDist", "p4hDist", "p4lDist", "pwhDist", "pwlDist", "fvgAbove_own", "fvgBelow_own", "obAbove_own", "obBelow_own", "fvgAbove_1h", "fvgBelow_1h", "obAbove_1h", "obBelow_1h", "fvgAbove_4h", "fvgBelow_4h", "obAbove_4h", "obBelow_4h",
    "srAbove_15m", "srBelow_15m", "srAbove_1h", "srBelow_1h", "srAbove_4h", "srBelow_4h", "liqAbove_15m", "liqBelow_15m", "liqAbove_1h", "liqBelow_1h", "eqhDist_own", "eqlDist_own", "eqhDist_15m", "eqlDist_15m", "eqhDist_1h", "eqlDist_1h",
    "asiaHighDist", "asiaLowDist", "londonHighDist", "londonLowDist", "nyamHighDist", "nyamLowDist", "nypmHighDist", "nypmLowDist"];
  const F2 = ["zone", "zoneHTF", "zoneFvg", "zoneOb", "zoneSr", "premium", "trendWith", "trendAgainst", "topDown", "topDownAgainst", "d1IntWith", "h4IntWith", "h1With", "m15With", "volTake", "volConf", "volLeg", "shallow", "quick", "disp", "choch", "weekend", "takesPD", "takesP4", "takesEq", "rejected", "lateTake", "firstHalf", "htfLevel", "liqLevel", "tightRef", "clearPath", "refReversed", "refContinued", "refNothing", "trapTurn"];

  function path(get, side, riskPct) {
    let pathN = NaN, nearest = NaN, against = NaN;
    if (!(riskPct > 0)) return { pathN, nearest, against };
    pathN = 0;
    for (const c of LEVELS) {
      const d = get(c); if (Number.isNaN(d)) continue;
      const inR = Math.abs(d) / riskPct;
      if (side * d > 0) { if (inR < 1.5) pathN++; if (!(nearest <= inR)) nearest = inR; }
      else if (side * d < 0 && !(against <= inR)) against = inR;
    }
    return { pathN, nearest, against };
  }

  function features(ctx) {
    const { get, side } = ctx, up = side === 1, f = {}, htf = ctx.htf || {};
    const ahead = (name, upc, downc, abs = true) => { let a = up ? get(upc) : get(downc), b = up ? get(downc) : get(upc); if (abs) { a = Math.abs(a); b = Math.abs(b); } f[name + " ahead"] = a; f[name + " behind"] = b; };
    for (const tf of ["own", "1h", "4h"]) {
      ahead(`FVG ${TFW[tf]} distance`, `fvgAbove_${tf}`, `fvgBelow_${tf}`); ahead(`FVG ${TFW[tf]} size`, `fvgAboveSize_${tf}`, `fvgBelowSize_${tf}`);
      ahead(`order block ${TFW[tf]} distance`, `obAbove_${tf}`, `obBelow_${tf}`); ahead(`order block ${TFW[tf]} size`, `obAboveSize_${tf}`, `obBelowSize_${tf}`);
    }
    for (const tf of ["15m", "1h", "4h"]) { ahead(`S/R channel ${TFW[tf]} distance`, `srAbove_${tf}`, `srBelow_${tf}`); f[`inside an S/R channel ${TFW[tf]}`] = get(`srInside_${tf}`); }
    for (const tf of ["15m", "1h"]) ahead(`Liquidity Swings ${TFW[tf]} distance`, `liqAbove_${tf}`, `liqBelow_${tf}`);
    for (const tf of ["own", "15m", "1h"]) ahead(`equal highs or lows ${TFW[tf]} distance`, `eqhDist_${tf}`, `eqlDist_${tf}`);
    for (const [nm, hi, lo] of [["previous day", "pdh", "pdl"], ["previous 4H", "p4h", "p4l"], ["previous week", "pwh", "pwl"]]) {
      ahead(`${nm} level distance`, hi + "Dist", lo + "Dist");
      f[`${nm} level ahead taken`] = up ? get(hi + "Taken") : get(lo + "Taken"); f[`${nm} level behind taken`] = up ? get(lo + "Taken") : get(hi + "Taken");
    }
    for (const [s, w] of [["asia", "Asia"], ["london", "London"], ["nyam", "New York AM"], ["nypm", "New York PM"]]) {
      ahead(`${w} session level distance`, s + "HighDist", s + "LowDist");
      f[`${w} level ahead taken`] = up ? get(s + "HighTaken") : get(s + "LowTaken"); f[`${w} level behind taken`] = up ? get(s + "LowTaken") : get(s + "HighTaken");
    }
    for (const [c, w] of [["swTrend", "5m swing trend"], ["swBias", "5m swing bias"], ["inState", "5m internal structure"], ["emaState", "5m EMA"]]) f[w] = side * get(c);
    for (const tf of ["15m", "1h", "4h", "1d", "1w"]) { f[`${TFW[tf]} swing`] = side * get(`sw_${tf}`); f[`${TFW[tf]} internal`] = side * get(`in_${tf}`); f[`${TFW[tf]} EMA`] = side * get(`ema_${tf}`); f[`candles since the ${TFW[tf]} change of character`] = get(`chochAge_${tf}`); }
    f["candles since the 5m change of character"] = get("chochAge_5m");
    f["the event is a change of character"] = get("inChoch");
    f["5m RSI on the trade's side"] = side * (get("rsi") - 50);
    for (const tf of ["15m", "1h", "4h"]) { const v = (k) => (htf[`${k}_${tf}`] == null ? NaN : htf[`${k}_${tf}`]); f[`${TFW[tf]} RSI on the trade's side`] = side * (v("rsi") - 50); f[`${TFW[tf]} relative volume`] = v("relVol"); f[`${TFW[tf]} ATR percent`] = v("atrPct"); }
    f["5m relative volume"] = get("relVol"); f["5m ATR percent"] = get("atrPct");
    f["position in the swing leg"] = get("swLegPos");
    f["position in the previous day's range toward the trade"] = up ? get("dayPos") : 1 - get("dayPos");
    f["position in today's range toward the trade"] = up ? get("todayPos") : 1 - get("todayPos");
    f["minutes into the window"] = get("minIntoWindow"); f["hour New York"] = get("hourNY"); f.weekday = get("weekday"); f.window = get("window");
    f["the killzone before"] = get("kzBefore"); f["what the killzone before did"] = get("kzBeforeDid"); f["inside a zone"] = get("inZoneKind"); f["the zone's timeframe"] = get("inZoneTf"); f.side = side;
    const risk = ctx.risk || {};
    if (risk.riskPct != null) { // base C
      const p = path(get, side, risk.riskPct);
      f["risk percent"] = risk.riskPct; f["stop in ATRs"] = risk.stopAtr == null ? NaN : risk.stopAtr; f["levels in the path before 1.5R"] = p.pathN; f["nearest level ahead in R"] = p.nearest; f["nearest level behind in R"] = p.against;
    }
    const l = ctx.lvl;
    if (l) { // base L
      const p = path(get, side, risk.riskPctSweep);
      f["the window pair"] = l.pair; f["the first side taken"] = l.first * side; f["before the window"] = l.before; f["what the reference session did"] = l.refDuring == null ? NaN : l.refDuring; f["the confirmation is a change of character"] = l.confChoch ? 1 : 0;
      f["minutes from the window's start to the take"] = l.touchMin; f["minutes from the window's start to the confirmation"] = l.confMin; f["the reference range percent"] = l.refRangePct;
      // 2026-10-25, the scenario research (00_rules.md): the window's open in yesterday's range, what London and New York AM did
      // today before this window, the 5m turn before the 15m turn, the sweep's depth in 1H ATRs (base_l.js reads the same)
      const nn = (v) => (v == null ? NaN : v);
      f["the window's open in yesterday's range"] = nn(l.openPosPD); f["what London did today"] = nn(l.seqLondon); f["what New York AM did today"] = nn(l.seqNYAM); f["the 5m turn before the 15m turn"] = nn(l.m5Before); f["the sweep's depth in 1H ATRs"] = nn(l.depthAtr);
      f["risk percent with the sweep stop"] = risk.riskPctSweep == null ? NaN : risk.riskPctSweep; f["sweep stop in ATRs"] = risk.stopAtrSweep == null ? NaN : risk.stopAtrSweep;
      f["levels in the path before 1.5R"] = p.pathN; f["nearest level ahead in R"] = p.nearest; f["nearest level behind in R"] = p.against;
      for (const nm of F2) f["second round: " + nm] = l.f2 && l.f2[nm] ? 1 : 0;
    }
    return f;
  }

  // one condition { feature, op, value } on the features
  function holdsOne(c, f) {
    const v = f[c.feature];
    if (c.op === "absent") return v == null || Number.isNaN(v);
    if (c.op === "present") return !(v == null || Number.isNaN(v));
    if (v == null || Number.isNaN(v)) return false;
    // the research read 32 bit floats: compare at that precision
    const x = Math.fround(v), y = Math.fround(c.value);
    if (c.op === "<=") return x <= y;
    if (c.op === ">") return x > y;
    if (c.op === "==") return x === y;
    return false;
  }
  const holds = (rule, f) => (rule.conds || []).every((c) => holdsOne(c, f));

  return { features, path, holds, holdsOne, WINDOW, SHORT, LEVELS, F2, TFW };
});

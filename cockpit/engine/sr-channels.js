// Support Resistance Channels (indicator/sp-rs.pine, MPL 2.0 © LonesomeTheBlue), as data: a port of what the indicator draws, bar by
// bar like Pine, so the Cockpit's chart shows the same channels as the trader's TradingView chart. Compared with captures of the real
// indicator in tests/sr-channels.test.js. Pure.
//
//   srChannels(candles, settings) -> [{ top, bottom, color }]   the channels on the last candle, strongest first; each is drawn
//                                                                across the whole chart (extend both)
// Kept as the original does it, quirks included: the strength sort writes only one side of each swap.
// Pine works the channels out again on every bar that confirms a pivot, and the last of those bars decides what is drawn. Only
// that bar is worked out here (the pivots within the loopback before it are all it reads): the same channels as going through
// every bar, at about a hundredth of the work on a chart of 1,000 candles (a replay step asks for them each time, D56).
// tests/sr-channels.test.js compares it with the bar-by-bar version (tests/fixtures/sr-channels-reference.js) on every cut.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusSR = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // the trader's inputs on TradingView (read through the MCP on 2026-10-03); the indicator is hidden on that chart
  const SETTINGS = { prd: 10, source: "High/Low", channelW: 5, minStrength: 1, maxNum: 6, loopback: 290, res: "rgba(242,54,69,0.25)", sup: "rgba(0,230,118,0.25)", inCh: "rgba(120,123,134,0.25)" };

  function srChannels(candles, settings) {
    const st = Object.assign({}, SETTINGS, settings || {}), c = candles, prd = st.prd, maxnumsr = st.maxNum - 1;
    if (!c || c.length < 2 * prd + 2) return [];
    const src1 = (b) => (st.source === "High/Low" ? b.high : Math.max(b.close, b.open));
    const src2 = (b) => (st.source === "High/Low" ? b.low : Math.min(b.close, b.open));
    // ta.pivothigh / ta.pivotlow(src, prd, prd): an equal value on the left still makes a pivot, on the right it does not
    const pivot = (i, high) => {
      if (i - prd < 0 || i + prd >= c.length) return null;
      const f = high ? src1 : src2, v = f(c[i]);
      for (let k = i - prd; k < i; k++) if (high ? f(c[k]) > v : f(c[k]) < v) return null;
      for (let k = i + 1; k <= i + prd; k++) if (high ? f(c[k]) >= v : f(c[k]) <= v) return null;
      return v;
    };
    // the last bar that confirmed a pivot, and the pivots it still holds (those within the loopback, the newest first)
    let last = -1;
    for (let n = c.length - 1; n >= prd; n--) if (pivot(n - prd, true) !== null || pivot(n - prd, false) !== null) { last = n; break; }
    const pivotvals = [], pivotlocs = [];
    let sr = new Array(20).fill(0);
    for (let m = Math.max(prd, last - st.loopback); last >= 0 && m < last; m++) {
      const ph = pivot(m - prd, true), pl = pivot(m - prd, false);
      if (ph !== null || pl !== null) { pivotvals.unshift(ph !== null ? ph : pl); pivotlocs.unshift(m); }
    }
    for (let n = last; n >= 0 && n === last; n++) {
      const ph = pivot(n - prd, true), pl = pivot(n - prd, false);
      // ta.highest(300) / ta.lowest(300): na until 300 bars exist
      let cwidth = NaN;
      if (n >= 299) { let hi = -Infinity, lo = Infinity; for (let k = n - 299; k <= n; k++) { hi = Math.max(hi, c[k].high); lo = Math.min(lo, c[k].low); } cwidth = ((hi - lo) * st.channelW) / 100; }
      pivotvals.unshift(ph !== null ? ph : pl); pivotlocs.unshift(n);
      for (let x = pivotvals.length - 1; x >= 0; x--) { if (n - pivotlocs[x] > st.loopback) { pivotvals.pop(); pivotlocs.pop(); continue; } break; }
      const getSr = (ind) => {
        let lo = pivotvals[ind], hi = lo, numpp = 0;
        for (let y = 0; y < pivotvals.length; y++) {
          const cpp = pivotvals[y], wdth = cpp <= hi ? hi - cpp : cpp - lo;
          if (wdth <= cwidth) { if (cpp <= hi) lo = Math.min(lo, cpp); else hi = Math.max(hi, cpp); numpp += 20; }
        }
        return [hi, lo, numpp];
      };
      const supres = [], stren = new Array(10).fill(0);
      for (let x = 0; x < pivotvals.length; x++) { const [hi, lo, s] = getSr(x); supres.push(s, hi, lo); }
      for (let x = 0; x < pivotvals.length; x++) {
        const h = supres[x * 3 + 1], l = supres[x * 3 + 2];
        let s = 0;
        for (let y = 0; y <= st.loopback; y++) { const b = c[n - y]; if (!b) continue; if ((b.high <= h && b.high >= l) || (b.low <= h && b.low >= l)) s++; }
        supres[x * 3] += s;
      }
      sr = new Array(20).fill(0);
      let k = 0;
      for (let x = 0; x < pivotvals.length; x++) {
        let stv = -1, stl = -1;
        for (let y = 0; y < pivotvals.length; y++) if (supres[y * 3] > stv && supres[y * 3] >= st.minStrength * 20) { stv = supres[y * 3]; stl = y; }
        if (stl >= 0) {
          const hh = supres[stl * 3 + 1], ll = supres[stl * 3 + 2];
          sr[k * 2] = hh; sr[k * 2 + 1] = ll; stren[k] = supres[stl * 3];
          for (let y = 0; y < pivotvals.length; y++) if ((supres[y * 3 + 1] <= hh && supres[y * 3 + 1] >= ll) || (supres[y * 3 + 2] <= hh && supres[y * 3 + 2] >= ll)) supres[y * 3] = -1;
          k++;
          if (k >= 10) break;
        }
      }
      // the original's sort: stren[x] is never given the swapped value (kept, it decides the order TradingView shows)
      for (let x = 0; x <= 8; x++) for (let y = x + 1; y <= 9; y++) if (stren[y] > stren[x]) {
        stren[y] = stren[x];
        let t = sr[y * 2]; sr[y * 2] = sr[x * 2]; sr[x * 2] = t;
        t = sr[y * 2 + 1]; sr[y * 2 + 1] = sr[x * 2 + 1]; sr[x * 2 + 1] = t;
      }
    }
    const close = c[c.length - 1].close, out = [];
    for (let x = 0; x <= Math.min(9, maxnumsr); x++) {
      const top = sr[x * 2], bottom = sr[x * 2 + 1];
      if (top === 0) continue;
      const color = top > close && bottom > close ? st.res : top < close && bottom < close ? st.sup : st.inCh;
      out.push({ top, bottom, color });
    }
    return out;
  }

  return { srChannels, SETTINGS };
});

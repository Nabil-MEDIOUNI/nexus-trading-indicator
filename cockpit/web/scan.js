// Live scan glue for the browser: loads Kraken candles, runs the same setup engine the backtest uses,
// maps setups into table rows, and builds the three-killzone daily board.
// Loaded after market.js, order-blocks.js, killzone-compare.js and detector.js.
(function (root) {
  const S = root.NexusDetector, K = root.NexusKillzoneCompare, E = root.NexusMarket;
  const MS = S.TF_MS;
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const closedOnly = (bars, tfMs, now) => bars.filter((b) => b.time + tfMs <= now);
  const pad = (n) => String(n).padStart(2, "0");

  // A series is fetched again only when its forming candle should have closed, so most ticks make no request at all. When a fetch
  // (made just after a close) still lacks the newest closed candle, it is asked again in 2 seconds instead of a minute later:
  // a setup is seen the second its confirmation candle is available, not on the next poll.
  const seriesCache = {};
  async function series(coin, tf, days, now) {
    const key = coin + "|" + tf, hit = seriesCache[key];
    if (hit && now < hit.nextAt) return hit.bars;
    let bars;
    for (let attempt = 0; ; attempt++) {
      try { bars = await fetchSeries("kraken", coin, tf, days); break; }
      catch (e) { if (attempt >= 3 || !/Too many requests|Rate limit/i.test(String(e.message))) throw e; await pause(1500 * (attempt + 1)); }
    }
    const last = bars[bars.length - 1];
    const tfKey = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }[tf];
    const ms = MS[tfKey], formingOpen = Math.floor(now / ms) * ms;
    // the newest candle Kraken returned is the forming one (open time = formingOpen). Older than that: the candle that just closed is
    // not there yet, so ask again very soon; otherwise the next change is the close of the forming candle.
    seriesCache[key] = { bars, nextAt: last.time < formingOpen && now - formingOpen < 20000 ? now + 2000 : formingOpen + ms + 1500 }; // retries stop after 20 s: a coin with no trade yet in the new candle has none to wait for
    return bars;
  }

  async function loadKraken(coin, now) {
    const m5 = await series(coin, "5m", 2.3, now);
    const m15 = await series(coin, "15m", 7, now);
    const h1 = await series(coin, "1h", 28, now);
    const h4 = await series(coin, "4h", 110, now);
    const d = await series(coin, "1d", 250, now);
    return { m5: closedOnly(m5, MS.m5, now), m15: closedOnly(m15, MS.m15, now), h1: closedOnly(h1, MS.h1, now), h4: closedOnly(h4, MS.h4, now), d: closedOnly(d, MS.d, now) };
  }

  // The result only changes when a new candle closes, so an unchanged data set reuses the last result.
  const resultCache = {};
  async function runCoin(coin, o) {
    const now = Date.now();
    const data = await loadKraken(coin, now);
    if (data.m5.length < 300 || data.m15.length < 300 || data.h1.length < 100 || data.h4.length < 100 || data.d.length < 60) throw new Error("not enough candles for " + coin);
    const sig = ["m5", "m15", "h1", "h4", "d"].map((k) => data[k][data[k].length - 1].time).join("|") + "|" + o.fee;
    const hit = resultCache[coin];
    if (hit && hit.sig === sig) return Object.assign({}, hit.res, { now });
    const c = S.prepare(data, { fee: o.fee });
    const res = S.scan(c, S.liveStyles(), { fromTime: data.m15[Math.max(0, data.m15.length - 480)].time });
    const snap = S.snapshotNow(c, S.liveStyles());
    const out = { coin, now, data, c, setups: res.setups, pending: snap.pending, watching: snap.watching };
    resultCache[coin] = { sig, res: out };
    return out;
  }

  function toUi(s, coin, o) {
    // R only: no account, no position size, no dollars
    return Object.assign({}, s, { coin, tf: s.execTf === "m5" ? "5m" : "15m", key: coin + "|" + s.key });
  }

  // ---------------------------------------------------------------- the three killzones of the day, in Berlin time
  const WINDOWS = [
    { sess: "London", name: "London", from: [2, 0], to: [5, 0] },
    { sess: "NYAM", name: "NY AM", from: [9, 30], to: [11, 0] },
    { sess: "NYPM", name: "NY PM", from: [13, 30], to: [16, 0] },
  ];
  const berlinTime = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  // A window edge in New York clock time, as UTC. On the day New York changes its clock (2 o'clock does not exist) the offset at the edge itself decides,
  // so the card agrees with the engine (sessionOf) on every day of the year.
  function boundary(y, m, d, hm, off) {
    const guess = Date.UTC(y, m - 1, d, hm[0] + off, hm[1]), at = E.nyOffsetHours(guess);
    return at === off ? guess : Date.UTC(y, m - 1, d, hm[0] + at, hm[1]);
  }
  function windowsFor(now) {
    const [y, m, d] = new Date(now).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" }).split("-").map(Number);
    const off = E.nyOffsetHours(Date.UTC(y, m - 1, d, 12));
    return WINDOWS.map((w) => ({
      ...w, nyDate: `${y}-${pad(m)}-${pad(d)}`,
      start: boundary(y, m, d, w.from, off), end: boundary(y, m, d, w.to, off),
    }));
  }
  function countdown(ms) {
    const mins = Math.max(0, Math.round(ms / 60000));
    return mins >= 60 ? `${Math.floor(mins / 60)}h ${pad(mins % 60)}m` : `${mins}m`;
  }

  // results: the runCoin results. Returns plain card data.
  function buildBoard(now, results, uiSetups) {
    const wins = windowsFor(now);
    return wins.map((w) => {
      const status = now >= w.end ? "finished" : now >= w.start ? "active" : "upcoming";
      const setups = uiSetups.filter((s) => s.sess === w.sess && s.entryTime >= w.start && s.entryTime < w.end);
      const pending = status === "active" ? results.flatMap((r) => r.pending.filter((p) => p.sess === w.sess).map((p) => ({ ...p, coin: r.coin }))) : [];
      const scenarios = results.map((r) => {
        const gi = r.c.groups.findIndex((g) => g.sess === w.sess && g.day === w.nyDate);
        if (gi < 0) return null;
        const sc = K.scenarioAt(r.c.groups, gi, Math.min(now, w.end), MS.m15);
        return sc && sc.label !== "just opened" ? { coin: r.coin, label: sc.label, prevSess: sc.prevSess } : null;
      }).filter(Boolean);
      return { sess: w.sess, name: w.name, status, start: w.start, end: w.end, startText: berlinTime(w.start), endText: berlinTime(w.end),
        countdownText: status === "upcoming" ? "starts in " + countdown(w.start - now) : status === "active" ? "ends in " + countdown(w.end - now) : "finished",
        setups, pending, scenarios };
    });
  }

  root.NexusScan = { runCoin, toUi, buildBoard, windowsFor, berlinTime };
})(typeof window !== "undefined" ? window : globalThis);

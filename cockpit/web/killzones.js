// The killzones of the day in Berlin time (Asia, London, NY AM, NY PM), as the Nexus sessions define them in New York time.
// Plain data for the killzone cards. Loaded after engine/market.js.
(function (root) {
  const E = root.NexusMarket;
  const pad = (n) => String(n).padStart(2, "0");
  // Asia is traded (the third search: Asia against yesterday's New York and yesterday's range). It runs 20:00 to 24:00
  // New York, the evening before the Berlin day it falls in (02:00 to 06:00 Berlin), so its edges count from the day before
  const WINDOWS = [
    { sess: "Asia", name: "Asia", from: [-4, 0], to: [0, 0] },
    { sess: "London", name: "London", from: [2, 0], to: [5, 0] },
    { sess: "NYAM", name: "NY AM", from: [9, 30], to: [11, 0] },
    { sess: "NYPM", name: "NY PM", from: [13, 30], to: [16, 0] },
  ];
  const berlinTime = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  // A window edge in New York clock time, as UTC. On the day New York changes its clock the offset at the edge itself decides,
  // so the card agrees with the engine (sessionOf) on every day of the year.
  function boundary(y, m, d, hm, off) {
    const guess = Date.UTC(y, m - 1, d, hm[0] + off, hm[1]), at = E.nyOffsetHours(guess);
    return at === off ? guess : Date.UTC(y, m - 1, d, hm[0] + at, hm[1]);
  }
  function windowsFor(now) {
    const [y, m, d] = new Date(now).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" }).split("-").map(Number);
    const off = E.nyOffsetHours(Date.UTC(y, m - 1, d, 12));
    return WINDOWS.map((w) => ({ ...w, start: boundary(y, m, d, w.from, off), end: boundary(y, m, d, w.to, off) }));
  }
  function countdown(ms) {
    const mins = Math.max(0, Math.round(ms / 60000));
    return mins >= 60 ? `${Math.floor(mins / 60)}h ${pad(mins % 60)}m` : `${mins}m`;
  }
  function board(now) {
    return windowsFor(now).map((w) => {
      const status = now >= w.end ? "finished" : now >= w.start ? "active" : "upcoming";
      return { sess: w.sess, name: w.name, status, start: w.start, end: w.end, startText: berlinTime(w.start), endText: berlinTime(w.end),
        countdownText: status === "upcoming" ? "starts in " + countdown(w.start - now) : status === "active" ? "ends in " + countdown(w.end - now) : "finished" };
    });
  }
  // the trader: "what about the timing in between? we have trades open then": the windows between the killzones, on the
  // New York clock, in the day's order with the killzones: London, after
  // London, NY AM, NY midday, NY PM, after NY PM. Each has the same fields as a killzone, gap: true.
  const BETWEEN = [
    { sess: "Out1", name: "After London", from: [5, 0], to: [9, 30], after: "London" },
    { sess: "Out2", name: "NY midday", from: [11, 0], to: [13, 30], after: "NYAM" },
    { sess: "Out3", name: "After NY PM", from: [16, 0], to: [20, 0], after: "NYPM" },
  ];
  function day(now) {
    const [y, m, d] = new Date(now).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" }).split("-").map(Number);
    const off = E.nyOffsetHours(Date.UTC(y, m - 1, d, 12));
    const gaps = BETWEEN.map((w) => ({ ...w, gap: true, start: boundary(y, m, d, w.from, off), end: boundary(y, m, d, w.to, off) }));
    const kz = board(now), out = [];
    for (const k of kz) {
      out.push(k);
      const g = gaps.find((x) => x.after === k.sess);
      if (g) {
        const status = now >= g.end ? "finished" : now >= g.start ? "active" : "upcoming";
        out.push({ sess: g.sess, name: g.name, gap: true, status, start: g.start, end: g.end, startText: berlinTime(g.start), endText: berlinTime(g.end),
          countdownText: status === "upcoming" ? "starts in " + countdown(g.start - now) : status === "active" ? "ends in " + countdown(g.end - now) : "finished" });
      }
    }
    return out;
  }
  // the top bar's badge: the window running and its time left, else the next one to start, today's or the next day's (after
  // the day's last window the next is the next day's first, Asia: 2026-11-18 it said "London tomorrow 02:00", Asia's start)
  function badge(now) {
    const b = board(now), a = b.find((w) => w.status === "active");
    if (a) return { active: true, text: `${a.name} ends in ${countdown(a.end - now)}` };
    const n = b.concat(board(now + 86400000)).find((w) => w.start > now);
    return { active: false, text: n ? `${n.name} starts in ${countdown(n.start - now)}` : "" };
  }
  root.NexusKillzones = { board, day, windowsFor, berlinTime, badge };
})(typeof window !== "undefined" ? window : globalThis);

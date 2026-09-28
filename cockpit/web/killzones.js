// The three killzones of the day in Berlin time (London, NY AM, NY PM), as the Nexus sessions define them in New York time.
// Plain data for the killzone cards. Loaded after engine/market.js.
(function (root) {
  const E = root.NexusMarket;
  const pad = (n) => String(n).padStart(2, "0");
  const WINDOWS = [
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
  root.NexusKillzones = { board, windowsFor, berlinTime };
})(typeof window !== "undefined" ? window : globalThis);

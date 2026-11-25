// The page's one clock (PLAN.md Chapter 15, part 2). Loaded before every other script, it decides what Date.now() and
// new Date() say. Without a test clock it does nothing and the page reads the system's clock.
//
// Two test clocks:
//   ?asof=<milliseconds>   every Date starts at that moment and then runs on (the older end-to-end tests: it replays
//                          2026-09-19 08:31 UTC, when the ALGO London setup had just confirmed)
//   the server's mock clock in the test world (server/clock.py): every response carries the cookie
//                          nexus_clock=<mock ms>_<real ms when set>_<speed>, and the page reads the same time as the
//                          server. A jump of the server's clock reaches the page with its next answer, and a light
//                          request every 2 seconds keeps a quiet page in step
(function () {
  const RealDate = Date;
  const raw = new URLSearchParams(location.search).get("asof");
  let now = null;
  if (raw && /^\d{10,14}$/.test(raw)) {
    const start = Number(raw), realStart = RealDate.now();
    now = () => start + (RealDate.now() - realStart);
    window.__asof = start;
  } else {
    const read = () => {
      const m = /(?:^|;\s*)nexus_clock=(\d+)_(\d+)_([\d.]+)/.exec(document.cookie || "");
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
    };
    let state = read(), readAt = RealDate.now();
    if (!state) return;
    now = () => {
      const real = RealDate.now();
      if (real - readAt > 200) { state = read() || state; readAt = real; } // the cookie, at most five times a second
      return Math.floor(state[0] + (real - state[1]) * state[2]);
    };
    window.__mockClock = true;
    setInterval(() => { try { fetch("/api/clock", { cache: "no-store" }).catch(() => {}); } catch {} }, 2000);
  }
  function FakeDate(...args) {
    if (!new.target) return new RealDate(now()).toString();
    return args.length ? new RealDate(...args) : new RealDate(now());
  }
  FakeDate.prototype = RealDate.prototype;
  FakeDate.now = now;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.parse = RealDate.parse;
  window.Date = FakeDate;
})();

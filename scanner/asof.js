// Test-only clock. Open the page as index.html?asof=<milliseconds> and every Date.now() and new Date() starts at that
// moment and then runs on normally. The end-to-end tests use it to replay 2026-09-19 08:31 UTC, when the ALGO London
// setup had just confirmed. Without the parameter this file does nothing.
(function () {
  const raw = new URLSearchParams(location.search).get("asof");
  if (!raw || !/^\d{10,14}$/.test(raw)) return;
  const start = Number(raw), RealDate = Date, realStart = RealDate.now();
  const now = () => start + (RealDate.now() - realStart);
  function FakeDate(...args) {
    if (!new.target) return new RealDate(now()).toString();
    return args.length ? new RealDate(...args) : new RealDate(now());
  }
  FakeDate.prototype = RealDate.prototype;
  FakeDate.now = now;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.parse = RealDate.parse;
  window.Date = FakeDate;
  window.__asof = start;
})();

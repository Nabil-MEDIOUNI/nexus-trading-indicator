// The one clock of a tool (PLAN.md Chapter 15, part 2), the twin of server/clock.py. Required first by a tool that reads
// the time of day. Outside the test world it does nothing. When the server that started the tool runs a mock clock,
// NEXUS_CLOCK holds "<mock ms>,<real ms when set>,<speed>" and Date (Date.now(), new Date()) reads that clock instead.
"use strict";
(function () {
  const raw = process.env.NEXUS_CLOCK;
  if (!raw) return;
  const parts = raw.split(",").map(Number);
  if (!parts.length || !parts.every(Number.isFinite)) return;
  const RealDate = Date;
  const at = parts[0], real = parts.length > 1 ? parts[1] : RealDate.now(), speed = parts.length > 2 ? parts[2] : 1;
  if (speed < 0) return;
  const now = () => Math.floor(at + (RealDate.now() - real) * speed);
  function ClockDate(...args) {
    if (!new.target) return new RealDate(now()).toString();
    return args.length ? new RealDate(...args) : new RealDate(now());
  }
  ClockDate.prototype = RealDate.prototype;
  ClockDate.now = now;
  ClockDate.UTC = RealDate.UTC;
  ClockDate.parse = RealDate.parse;
  globalThis.Date = ClockDate;
})();

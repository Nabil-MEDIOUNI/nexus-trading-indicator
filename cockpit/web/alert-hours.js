// The trader's alert hours (Settings, Trading, Alerts): outside them nothing of his trades rings. The server keeps his phone
// quiet (server/notify.py held_outside_hours) and the page keeps its chime quiet (alerts.js), by this one rule, word for word
// the server's: tests/alert-hours.test.js and tests/test_alert_hours.py hold both to one list of cases
// (tests/fixtures/alert-hours-cases.json).
//   NexusAlertHours.held(ms, hours)   why an alert due at this moment stays quiet, or null when it rings.
//                                      hours { from: "08:00", to: "22:00" } in Berlin time, the end not inside, a span may
//                                      pass midnight. No hours, or hours it cannot read: it always rings
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusAlertHours = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const HM = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const minuteOf = (s) => { const m = typeof s === "string" ? HM.exec(s) : null; return m ? +m[1] * 60 + +m[2] : null; };
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  function held(ms, hours) {
    if (!hours || typeof hours !== "object") return null;
    const lo = minuteOf(hours.from), hi = minuteOf(hours.to);
    if (lo == null || hi == null || lo === hi || !Number.isFinite(ms)) return null;
    const p = Object.fromEntries(clock.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    const m = +p.hour * 60 + +p.minute;
    const inside = lo < hi ? lo <= m && m < hi : m >= lo || m < hi;
    return inside ? null : `Outside your alert hours, ${hours.from} to ${hours.to} Berlin. Kept in the list of alerts for the morning.`;
  }
  return { held };
});

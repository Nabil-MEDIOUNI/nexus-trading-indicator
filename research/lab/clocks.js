// The clocks of one morning (LAB.md Step 2, the trader's answers of 13 December). One place says which clock decides what:
//
//   New York   the sessions, and so the boxes: Asia 20:00 to 24:00, London 02:00 to 05:00, the New York AM open 09:30
//   UTC        the candles: the exchange day 00:00 to 24:00, the previous day's lines, the 4H blocks
//   Berlin     every time shown, the trader's day to 23:59, and the weekend (a Saturday or Sunday morning in Berlin)
//
//   Early Sweep   from the Asia close to the London open (06:00 to 08:00 Berlin, 05:00 to 07:00 in the weeks the US and
//                 Europe change clocks apart)
//   London Sweep  the London session (08:00 to 11:00, or 07:00 to 10:00)
//   Late Sweep    from the London close to the New York AM open (11:00 to 15:30, or 10:00 to 14:30)
//   late          the last hour of Late Sweep
//
// A wall time New York skips (02:00 on its spring night) is the first minute after the jump, as the engine reads it.
"use strict";

const { zoneInstant, zoneParts } = require("./mornings.js");

const DAY = 86400000, HOUR = 3600000;
const NY = "America/New_York";
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);

// date: the Berlin date of the morning, YYYY-MM-DD
function clocksOf(date) {
  const prev = isoDay(Date.parse(date + "T00:00:00Z") - DAY);
  const asiaFrom = zoneInstant(prev, 20, 0, NY), asiaTo = zoneInstant(date, 0, 0, NY);
  const londonFrom = zoneInstant(date, 2, 0, NY), londonTo = zoneInstant(date, 5, 0, NY);
  const nyOpen = zoneInstant(date, 9, 30, NY);
  const dayEnd = zoneInstant(isoDay(Date.parse(date + "T00:00:00Z") + DAY), 0, 0, "Europe/Berlin");
  // the exchange day of the morning: the UTC day the London open falls in. The previous day is the one before it
  const exchangeDay = londonFrom - (londonFrom % DAY);
  const wd = new Date(Date.parse(date + "T12:00:00Z")).getUTCDay();
  return {
    date,
    asia: { from: asiaFrom, to: asiaTo },
    early: { from: asiaTo, to: londonFrom },
    london: { from: londonFrom, to: londonTo },
    late: { from: londonTo, to: nyOpen },
    lateHour: { from: nyOpen - HOUR, to: nyOpen },
    nyOpen,
    dayEnd,
    previousDay: { from: exchangeDay - DAY, to: exchangeDay },
    weekend: wd === 0 || wd === 6,
  };
}

// a time as Berlin wall time, HH:MM
function berlin(t) {
  const p = zoneParts(t, "Europe/Berlin");
  return `${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}`;
}

module.exports = { clocksOf, berlin };

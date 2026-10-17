// The level filters of phase 3 (D137), shared with phases 4 and 5. Each is known when the order is set.
"use strict";
const T = (r) => r.trades && r.trades.rev;
const known = (r) => T(r) && r.backAt != null && r.backAt <= T(r).confirmAt;
const FILTERS = [
  { name: "The sweep also took the previous day's level", test: (r) => known(r) && r.takesPD },
  { name: "The sweep also took the previous 4H level", test: (r) => known(r) && r.takesP4 },
  { name: "The sweep also took equal highs or lows", test: (r) => known(r) && r.takesEq },
];
module.exports = FILTERS;

// Stage 4 of the autopsy program (D145): every accepted trade into the running server's Found list under the source "autopsy"
// (the server replaces the untouched autopsy findings, a taken one keeps its state), and the setups that stayed under 60 percent
// out of Found: an empty import of the source "edge" (the second round's nine and the Judas swings) retires their untouched rows.
// The trader's own trades (source "finder") and the live rows stay.
//   node cockpit/research/autopsy/04_setups/import_found.js [http://localhost:8000] [--keep-edge]
"use strict";
const fs = require("fs"), path = require("path");
const url = (process.argv.find((a) => /^https?:/.test(a)) || "http://localhost:8000").replace(/\/$/, "");
const keepEdge = process.argv.includes("--keep-edge");
// D174: FOUND_FILE names another list (found-system.json: the trades the system takes, one per take, one per coin at a time)
const all = JSON.parse(fs.readFileSync(process.env.FOUND_FILE || path.join(__dirname, "found.json"), "utf8"));
// Found is one file the page reads whole: the newest trades go in, at most MAX (the full list stays in found.json and the research)
const MAX = +(process.env.FOUND_MAX || 9000);
const found = all.slice().sort((a, b) => b.orderAt - a.orderAt).slice(0, MAX);
(async () => {
  const post = (body) => fetch(url + "/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, text: await r.text() }));
  const a = await post({ findings: found.map(({ source, ...f }) => f), source: "autopsy" });
  console.log("autopsy", found.length, "of", all.length, a.status, a.text.slice(0, 200));
  if (!keepEdge && a.status === 200) { const e = await post({ findings: [], source: "edge" }); console.log("edge retired", e.status, e.text.slice(0, 200)); } // the old source leaves only once the new one is in
})();

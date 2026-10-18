// Stage 4 of the autopsy program (D145): every accepted trade into the running server's Found list under the source "autopsy"
// (the server replaces the untouched autopsy findings, a taken one keeps its state), and the setups that stayed under 60 percent
// out of Found: an empty import of the source "edge" (the second round's nine and the Judas swings) retires their untouched rows.
// The trader's own trades (source "finder") and the live rows stay.
//   node cockpit/research/autopsy/04_setups/import_found.js [http://localhost:8000] [--keep-edge]
"use strict";
const fs = require("fs"), path = require("path");
const url = (process.argv.find((a) => /^https?:/.test(a)) || "http://localhost:8000").replace(/\/$/, "");
const keepEdge = process.argv.includes("--keep-edge");
const found = JSON.parse(fs.readFileSync(path.join(__dirname, "found.json"), "utf8"));
(async () => {
  const post = (body) => fetch(url + "/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, text: await r.text() }));
  const a = await post({ findings: found.map(({ source, ...f }) => f), source: "autopsy" });
  console.log("autopsy", found.length, a.status, a.text.slice(0, 200));
  if (!keepEdge) { const e = await post({ findings: [], source: "edge" }); console.log("edge retired", e.status, e.text.slice(0, 200)); }
})();

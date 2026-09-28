#!/usr/bin/env node
// Deletes ONLY the AI-review records, to start a fresh AI-review night. Nothing else is ever touched.
//   node cockpit/tools/reset-ai-review.js            shows what would be deleted, deletes nothing
//   node cockpit/tools/reset-ai-review.js --confirm  deletes it
// Deleted: <data>/ai-reviews.json (every pre-entry and post-trade review, correction, decision and research result),
//          <data>/ai-snapshots/ and <data>/ai-work/.
// Never deleted: journal.json and its backup, the nightly reports, approved-settings.json, decisions.json, the candle store,
// the backtest cache, screenshots, anything else. <data> is cockpit/data, or NEXUS_JOURNAL_DIR when it is set.
// Stop the server first (or restart it afterwards): a running server keeps the records it has loaded and would write them back.
const fs = require("fs");
const path = require("path");

const DATA = path.resolve(process.env.NEXUS_JOURNAL_DIR || path.join(__dirname, "..", "data"));
const TARGETS = ["ai-reviews.json", "ai-reviews.json.tmp", "ai-snapshots", "ai-work"];

function plan(dir) {
  return TARGETS.map((name) => path.join(dir, name)).filter((p) => fs.existsSync(p));
}

function main() {
  const confirm = process.argv.includes("--confirm");
  const found = plan(DATA);
  if (!found.length) { console.log(`No AI-review records in ${DATA}. Nothing to do.`); return; }
  console.log(`${confirm ? "Deleting" : "Would delete"} these AI-review records in ${DATA}:`);
  for (const p of found) console.log("  " + path.basename(p) + (fs.statSync(p).isDirectory() ? "/ (folder)" : ""));
  if (!confirm) { console.log("Nothing was deleted. Run again with --confirm to delete them. The journal and everything else stay."); return; }
  for (const p of found) fs.rmSync(p, { recursive: true, force: true });
  console.log("Done. The journal, the nightly reports, the approved settings, the candles and the screenshots were not touched.");
}

if (require.main === module) main();
module.exports = { plan, TARGETS };

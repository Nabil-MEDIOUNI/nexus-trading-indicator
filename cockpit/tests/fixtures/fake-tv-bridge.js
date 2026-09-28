// A stand-in for tools/tradingview.js in serve mode, for the server's bridge tests.
// One JSON request per line on stdin { id, action, payload }, one JSON answer per line on stdout.
//   echo   answers { ok: true, pid, action, payload }
//   crash  ends the process without answering
//   hang   never answers
//   late   first answers with a wrong id (an old call's answer), then the right one
require("readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const req = JSON.parse(line);
  if (req.action === "crash") process.exit(3);
  if (req.action === "hang") return;
  if (req.action === "late") process.stdout.write(JSON.stringify({ id: req.id - 100, ok: true, stale: true }) + "\n");
  process.stdout.write(JSON.stringify({ id: req.id, ok: true, pid: process.pid, action: req.action, payload: req.payload }) + "\n");
});

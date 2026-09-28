// Automatic TradingView drawing of each new setup. Used by the watcher (tools/watcher.js).
//
//   * One job per setup key. The server already keeps a registry of the drawings this app made (data/tv-drawings.json), so a key
//     that is registered is never drawn again: a restart, a retry or two watchers cannot make a duplicate.
//   * Jobs run one at a time, in order (one chart change at a time), and never block the scan: the watcher starts pump() and moves on.
//   * When TradingView is closed or fails, the job waits with exponential backoff and jitter (30 s doubling to 15 minutes) and after
//     6 attempts is marked failed. The setup itself is never affected: it is already in the journal.
//   * Only qualifying setups of the last 6 hours that the Cockpit found itself are drawn: not manual entries, not old trades.
//   * Drawing never places an order and never raises the TradingView window (only the "Show in TradingView" button does that).
//   * Off with --no-draw, or while the file data/tv-autodraw-off exists.
const MAX_ATTEMPTS = 6, BASE_MS = 30000, MAX_MS = 15 * 60000, WINDOW_MS = 6 * 3600000;
const SESSIONS = new Set(["London", "NYAM", "NYPM"]);

const backoffMs = (attempt, random = Math.random) => Math.min(MAX_MS, BASE_MS * 2 ** Math.max(0, attempt - 1)) * (0.8 + 0.4 * random());

// entryAt: the close of the confirmation candle (engine/journal-rules.js entryAt). e: a journal entry.
function eligible(e, entryAt, now) {
  return !!e && e.source === "auto" && e.status === "open" && !e.blockedBy && SESSIONS.has(e.sess) && [e.entry, e.stop, e.target].every(Number.isFinite)
    && Number.isFinite(entryAt) && now - entryAt <= WINDOW_MS && (e.dir === 1 || e.dir === -1);
}

// post(payload) -> resolves with the server answer, rejects on any failure. drawn(): Set of keys the server already drew.
function createQueue({ post, entryAtOf, log = () => {}, now = Date.now, random = Math.random }) {
  const jobs = new Map(); // key -> { payload, attempts, nextAt, status: pending | retry | drawn | failed, error, queuedAt, drawnAt }
  let running = false, pausedUntil = 0;

  function offer(entries, drawnKeys) {
    const t = now();
    for (const e of entries || []) {
      if (jobs.has(e.id) || (drawnKeys && drawnKeys.has(e.id))) continue;
      const at = entryAtOf(e);
      if (!eligible(e, at, t)) continue;
      jobs.set(e.id, { payload: { key: e.id, coin: e.coin, tf: e.tf || "15m", dir: e.dir, entry: e.entry, stop: e.stop, target: e.target, time: at }, attempts: 0, nextAt: 0, status: "pending", error: null, queuedAt: t, detectedAt: e.openedAt ? e.openedAt * 1000 : t });
    }
  }
  const due = (t) => [...jobs.entries()].filter(([, j]) => (j.status === "pending" || j.status === "retry") && j.nextAt <= t).sort((a, b) => a[1].queuedAt - b[1].queuedAt);

  // Runs the due jobs one by one. Returns when nothing is due, or after the first failure (TradingView is probably closed: the
  // rest wait for the backoff instead of each waiting for its own timeout).
  async function pump() {
    if (running) return;
    running = true;
    try {
      while (now() >= pausedUntil) {
        const next = due(now())[0];
        if (!next) break;
        const [key, j] = next, started = now();
        try {
          const res = await post(j.payload);
          j.status = "drawn"; j.drawnAt = now(); j.error = null; j.ms = { queueWaitMs: started - j.queuedAt, drawMs: now() - started, detectionToVisibleMs: now() - j.detectedAt, ok: !!res };
          log(`Drew ${j.payload.coin} ${j.payload.dir === 1 ? "long" : "short"} on TradingView (${key.split("|")[2] || ""}).`);
        } catch (err) {
          j.attempts++; j.error = String((err && err.message) || err).slice(0, 200);
          if (j.attempts >= MAX_ATTEMPTS) { j.status = "failed"; log(`Could not draw ${j.payload.coin} on TradingView after ${j.attempts} tries: ${j.error}. Use the Draw on TradingView button.`); }
          else { j.status = "retry"; j.nextAt = now() + backoffMs(j.attempts, random); pausedUntil = j.nextAt; if (j.attempts === 1) log(`TradingView did not accept ${j.payload.coin} (${j.error}). Trying again later; the setup is saved.`); }
        }
      }
    } finally { running = false; }
  }
  const stats = () => { const s = { pending: 0, retry: 0, drawn: 0, failed: 0 }; for (const j of jobs.values()) s[j.status]++; return s; };
  // forget finished jobs older than the window, so the map stays small
  function prune() { const t = now(); for (const [k, j] of jobs) if ((j.status === "drawn" || j.status === "failed") && t - j.queuedAt > 2 * WINDOW_MS) jobs.delete(k); }
  return { offer, pump, stats, prune, jobs, get running() { return running; } };
}

module.exports = { createQueue, eligible, backoffMs, MAX_ATTEMPTS, WINDOW_MS };

// The Simulator's games, as the page asks the server for them (/api/v1/games, server/simulator_games.py).
// Every write carries its own Idempotency-Key, made once a user action: a retry after a dropped connection sends the same
// key, so a click is never done twice. A change sends the version the page saw (If-Match). A refusal comes back as the
// server's problem details: { ok: false, status, problem: { type, title, detail, errors: [{ pointer, detail }] } }.
(function (root) {
  const newKey = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`);
  const kind = (p) => (p && p.type ? p.type.split("/").pop() : "");

  async function call(method, path, body, { key, version, keepalive, claudeCall, signal } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (key) headers["Idempotency-Key"] = key;
    if (version != null) headers["If-Match"] = `"${version}"`;
    if (claudeCall) headers["X-Claude-Call"] = claudeCall; // a call of Claude the trader can stop (/api/reviews/stop)
    let res, text, tries = 0;
    for (;;) {
      try {
        res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", keepalive: !!keepalive, signal });
        text = await res.text(); // a connection that drops while the answer comes is a dropped request too, never a throw
        break;
      } catch (e) {
        // the network dropped: one retry with the same key (a write the server already did answers its first result)
        if (++tries > 1 || (method !== "GET" && !key)) return { ok: false, status: 0, problem: { type: "network", title: "The server does not answer", detail: "Check that the Cockpit is running, then try again." } };
      }
    }
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!res.ok) return { ok: false, status: res.status, problem: data && data.title ? data : { type: "unknown", title: "The server refused", detail: `It answered ${res.status}.` } };
    return { ok: true, status: res.status, data, replayed: res.headers.get("Idempotent-Replayed") === "true" };
  }

  root.SimulatorApi = {
    newKey,
    kind,
    list: () => call("GET", "/api/v1/games"),
    get: (id) => call("GET", `/api/v1/games/${encodeURIComponent(id)}`),
    create: (name, style, key, mode) => call("POST", "/api/v1/games", mode ? { name, style, mode } : { name, style }, { key }),
    drawings: (id, rid, list, key, keepalive) => call("PUT", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/drawings`, { drawings: list }, { key, keepalive }),
    setPart: (id, part, value, version, key, keepalive) => call("PUT", `/api/v1/games/${encodeURIComponent(id)}/config/${part}`, value, { key, version, keepalive }),
    lock: (id, version, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/lock`, {}, { key, version }),
    archive: (id, version, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/archive`, {}, { key, version }),
    // a game's rounds (docs/simulator-level1-plan.md step 3): dealt, read, moved forward. Never the market or the date while
    // the game hides them
    units: (id) => call("GET", `/api/v1/games/${encodeURIComponent(id)}/units`),
    reading: (id) => call("GET", `/api/v1/games/${encodeURIComponent(id)}/reading`),
    deciding: (id) => call("GET", `/api/v1/games/${encodeURIComponent(id)}/deciding`),
    rounds: (id) => call("GET", `/api/v1/games/${encodeURIComponent(id)}/rounds`),
    round: (id, rid) => call("GET", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}`),
    deal: (id, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds`, { kind: "blind" }, { key }),
    view: (id, rid, stretch, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/views`, stretch, { key }),
    read: (id, rid, mark, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/reads`, mark, { key }),
    lean: (id, rid, read, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/leans`, read, { key }),
    position: (id, rid, pos, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/positions`, pos, { key }),
    talk: (id, rid, body, key, claudeCall, signal) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/talk`, body, { key, claudeCall, signal }),
    talkVersion: (id, rid, body, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/talk/versions`, body, { key }),
    answers: (id, rid, body, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/answers`, body, { key }),
    skip: (id, rid, skip, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/skips`, skip, { key }),
    move: (id, rid, to, key) => call("POST", `/api/v1/games/${encodeURIComponent(id)}/rounds/${encodeURIComponent(rid)}/moves`, { to }, { key }),
  };
})(window);

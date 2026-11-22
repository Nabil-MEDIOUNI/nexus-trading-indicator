// The Simulator's courses, as the page asks the server for them (/api/v1/courses, server/simulator_courses.py).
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
        if (signal && signal.aborted) return { ok: false, status: 0, problem: { type: "stopped", title: "Stopped", detail: "" } };
        // the network dropped: one retry with the same key (a write the server already did answers its first result)
        if (++tries > 1 || (method !== "GET" && !key)) return { ok: false, status: 0, problem: { type: "network", title: "The server does not answer", detail: "Check that the Cockpit is running, then try again." } };
      }
    }
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!res.ok) return { ok: false, status: res.status, problem: data && data.title ? data : { type: "unknown", title: "The server refused", detail: `It answered ${res.status}.` } };
    return { ok: true, status: res.status, data, replayed: res.headers.get("Idempotent-Replayed") === "true" };
  }
  const c = (id) => `/api/v1/courses/${encodeURIComponent(id)}`;
  const r = (id, rid) => `${c(id)}/rounds/${encodeURIComponent(rid)}`;

  root.SimulatorApi = {
    newKey,
    kind,
    list: () => call("GET", "/api/v1/courses"),
    get: (id) => call("GET", c(id)),
    // a course made ready to play in one request (docs/simulator-teach-plan.md): { name, style, sessions }
    create: (o, key) => call("POST", "/api/v1/courses", { name: o.name, style: o.style || "day", ...(o.sessions ? { sessions: o.sessions } : {}) }, { key }),
    archive: (id, version, key) => call("POST", `${c(id)}/archive`, {}, { key, version }),
    // its days: dealt, read, moved forward. Never the market or the date
    rounds: (id) => call("GET", `${c(id)}/rounds`),
    round: (id, rid) => call("GET", r(id, rid)),
    deal: (id, key) => call("POST", `${c(id)}/rounds`, { kind: "blind" }, { key }),
    move: (id, rid, to, key) => call("POST", `${r(id, rid)}/moves`, { to }, { key }),
    drawings: (id, rid, list, key, keepalive) => call("PUT", `${r(id, rid)}/drawings`, { drawings: list }, { key, keepalive }),
    position: (id, rid, pos, key) => call("POST", `${r(id, rid)}/positions`, pos, { key }),
    talk: (id, rid, body, key, claudeCall, signal) => call("POST", `${r(id, rid)}/talk`, body, { key, claudeCall, signal }),
    // what the system knows of his way (docs/simulator-levels-proposal.md), and his answer to what it read of a drawing
    knowledge: (id) => call("GET", `${c(id)}/knowledge`),
    answer: (id, rid, body, key) => call("POST", `${r(id, rid)}/answers`, body, { key }),
    // the review: Claude's recap of what it learned, for his corrections
    reviews: (id) => call("GET", `${c(id)}/reviews`),
    review: (id, key, claudeCall, signal) => call("POST", `${c(id)}/reviews`, {}, { key, claudeCall, signal }),
    correct: (id, rv, body, key) => call("POST", `${c(id)}/reviews/${encodeURIComponent(rv)}/corrections`, body, { key }),
  };
})(window);

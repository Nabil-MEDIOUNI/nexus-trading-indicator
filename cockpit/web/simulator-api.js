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
    days: () => call("GET", "/api/v1/days"), // whether a day can be dealt, and if not why (simulator_rounds.days_state)
    get: (id) => call("GET", c(id)),
    // a simulation made ready to play in one request: { name, style, sessions }
    create: (o, key) => call("POST", "/api/v1/courses", { name: o.name, style: o.style || "day", ...(o.sessions ? { sessions: o.sessions } : {}), ...(o.indicators ? { indicators: o.indicators } : {}), ...(o.markets ? { markets: o.markets } : {}) }, { key }),
    archive: (id, version, key) => call("POST", `${c(id)}/archive`, {}, { key, version }),
    settings: (id, body, key) => call("POST", `${c(id)}/settings`, body || {}, { key }), // windows, style, markets before day 1
    ideas: (id) => call("GET", `${c(id)}/ideas`), // his ideas, each with its newest card (PLAN.md Chapter 3)
    newIdea: (id, window, words, key) => call("POST", `${c(id)}/ideas`, { window, words }, { key }),
    formIdea: (id, body, key) => call("POST", `${c(id)}/ideas/form`, body, { key }), // an idea from the form, no AI (c16-002)
    momentsIdea: (id, moments, key) => call("POST", `${c(id)}/ideas/moments`, { moments }, { key }), // marked moments, "like this"
    searchShapes: (coin, at) => call("POST", "/api/v1/search/shapes", { coin, at }, { key: `shapes-${coin}-${at}` }), // charts like this one (A10)
    searchSpace: () => call("POST", "/api/v1/search", {}, { key: "search-space" }), // the Search page's space (A9)
    importIdea: (id, from, idea, key) => call("POST", `${c(id)}/ideas/import`, { from, idea }, { key }), // an idea carried in
    rewordIdea: (id, idea, words, key) => call("POST", `${c(id)}/ideas/${idea}/words`, { words }, { key }), // his words changed
    drawnIdea: (id, coin, at, key) => call("POST", `${c(id)}/ideas/drawing`, { coin, at }, { key }), // an idea from his drawing (A3)
    missedIdea: (id, idea, coin, at, key) => call("POST", `${c(id)}/ideas/${idea}/missed`, { coin, at }, { key }), // a case it missed
    countIdea: (id, idea, key) => call("POST", `${c(id)}/ideas/${idea}/count`, {}, { key }), // its windows counted by part
    ideaExamples: (id, idea, key) => call("POST", `${c(id)}/ideas/${idea}/examples`, {}, { key }), // its examples from Study
    judgeIdea: (id, idea, verdicts, key) => call("POST", `${c(id)}/ideas/${idea}/verdicts`, { verdicts }, { key }), // his yes or no, with why
    conditionIdea: (id, idea, key) => call("POST", `${c(id)}/ideas/${idea}/condition`, {}, { key }), // its parts read into one condition
    differIdea: (id, idea, key) => call("POST", `${c(id)}/ideas/${idea}/differ`, {}, { key }), // where its two readings disagree
    readBackIdea: (id, idea, reading, key) => call("POST", `${c(id)}/ideas/${idea}/readback`, { reading }, { key }), // he says the reading is what he means
    answerIdea: (id, idea, answers, key) => call("POST", `${c(id)}/ideas/${idea}/answers`, { answers }, { key }),
    addMarkets: (id, markets, key) => call("POST", `${c(id)}/markets/add`, { markets }, { key }), // after the freeze, marked added later
    copy: (id, body, key) => call("POST", `${c(id)}/copy`, body || {}, { key }), // a new simulation with its settings
    life: (id, what, body, key) => call("POST", `${c(id)}/${what}`, body || {}, { key }), // rename, archive, unarchive, delete, restore
    deleted: () => call("GET", "/api/v1/courses?deleted=1"),
    // its days: dealt, read, moved forward. Never the market or the date
    rounds: (id) => call("GET", `${c(id)}/rounds`),
    round: (id, rid) => call("GET", r(id, rid)),
    deal: (id, key) => call("POST", `${c(id)}/rounds`, { kind: "blind" }, { key }),
    dealWindow: (id, idea, key) => call("POST", `${c(id)}/rounds`, { kind: "window", idea }, { key }), // a window of his idea, blind
    move: (id, rid, to, key) => call("POST", `${r(id, rid)}/moves`, { to }, { key }),
    drawings: (id, rid, changed, key, keepalive) => call("PUT", `${r(id, rid)}/drawings`, changed, { key, keepalive }), // changed: { put, drop, ages } (draw-tools.js, box)
    position: (id, rid, pos, key) => call("POST", `${r(id, rid)}/positions`, pos, { key }),
    why: (id, rid, body, key) => call("POST", `${r(id, rid)}/why`, body, { key }), // his why as claims (PLAN.md Chapter 5)
    outcome: (id, rid, body, key) => call("POST", `${r(id, rid)}/outcome`, body, { key }),
    submit: (id, rid, pid, key) => call("POST", `${r(id, rid)}/positions/${pid}/submit`, {}, { key }),
    // a plan changed or cancelled before its fill, a trade seen in hindsight, a timeframe he opened, the day ended
    // (a pass with its reason when no plan was made), a day he knows set aside, a saved day edited
    change: (id, rid, pid, body, key) => call("PUT", `${r(id, rid)}/positions/${pid}`, body, { key }),
    cancel: (id, rid, pid, body, key) => call("POST", `${r(id, rid)}/positions/${pid}/cancel`, body, { key }),
    note: (id, rid, body, key) => call("POST", `${r(id, rid)}/notes`, body, { key }),
    look: (id, rid, body, key) => call("POST", `${r(id, rid)}/looks`, body, { key }),
    end: (id, rid, body, key) => call("POST", `${r(id, rid)}/end`, body, { key }),
    known: (id, rid, key) => call("POST", `${r(id, rid)}/known`, {}, { key }),
    edit: (id, rid, body, key) => call("POST", `${r(id, rid)}/edit`, body, { key }),
    talk: (id, rid, body, key, claudeCall, signal) => call("POST", `${r(id, rid)}/talk`, body, { key, claudeCall, signal }),
    // how you trade (server/simulator_how.py): a trade read into six parts or fixed by him, a trade pointed to a setup,
    // his days read into lines, setups and families, and his word on each. Every answer of these is the whole view
    readTrade: (id, rid, pid, key) => call("POST", `${r(id, rid)}/positions/${pid}/read`, {}, { key }),
    keepParts: (id, rid, pid, parts, key) => call("PUT", `${r(id, rid)}/positions/${pid}/kept`, { parts }, { key }),
    point: (id, rid, pid, to, key) => call("POST", `${r(id, rid)}/positions/${pid}/point`, { to }, { key }),
    how: (id) => call("GET", `${c(id)}/how`),
    account: (id) => call("GET", `${c(id)}/account`), // the bodyguard on history
    graduate: (id, key) => call("POST", `${c(id)}/system`, {}, { key }), // Make it a system
    readDays: (id, key) => call("POST", `${c(id)}/how/read`, {}, { key }),
    // kind: lines, setups or families. what: keep, drop, name, decline, merge, settle, family, or null for a PUT
    howDo: (id, kind, oid, what, body, key) => call(what ? "POST" : "PUT", `${c(id)}/${kind}/${encodeURIComponent(oid)}${what ? `/${what}` : ""}`, body || {}, { key }),
  };
})(window);

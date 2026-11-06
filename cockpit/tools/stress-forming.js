// D166, the trader (2026-10-20): "forming trades, alerts and entering ... they just appear and then disappear ... stress test the
// full flow". The detector replayed every 5 minutes over a span, as the server runs it, on the stored closed candles: each row's
// life (first seen, last seen, the states it went through) and the checks that make Live mean what it shows:
//   gone      a row that left a run and came back later (flicker), or a trade that left the list at all (D176: an ended
//             one, closed or expired with its reason, leaves by design: an unfilled limit order after its keep time)
//   moved     a trade whose entry, stop or target changed after it was first shown (a repaint)
//   ended     a forming or near row that left: why (it became a trade, its window ended, its turn closed and no setup held)
//   squashed  a forming row's planned position no trader would take: a risk under 0.15 percent of price, or a break planned to
//             enter on the wrong side of the level it took (D166, CRV NY midday)
//
//     node cockpit/tools/stress-forming.js [--hours 24] [--to <ms>] [--step 5] [--coins BTC,SOL] [--out file.json]
const D = require("./detect-live.js");
const T = require("./find-setups.js");
const { DatabaseSync } = require("node:sqlite");

const MIN = 60000, M5 = 5 * MIN;
const a = process.argv.slice(2), arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const hours = +arg("--hours", 24), step = +arg("--step", 5) * MIN;
const to = +arg("--to", Date.now() - (Date.now() % M5)), from = to - hours * 3600000;
const coins = arg("--coins") ? arg("--coins").split(",") : T.COINS;
const clock = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(t));
const fam = (s) => String(s || "").replace(/ \((forming|near)\)$/, "").split(", ")[0];

const life = new Map(); // id -> { first, last, seen: [now...], states: [], pos, f }
const problems = { gone: [], moved: [], squashed: [] };
const db = new DatabaseSync(T.HISTORY, { readOnly: true });
const t0 = Date.now();
let runs = 0;
for (let now = from; now <= to; now += step) {
  const ids = new Set();
  for (const coin of coins) {
    let got;
    // D172: with the zones standing from the whole history, as live
    try { got = D.scan(coin, D.candlesOf(db, coin, now), now, undefined, db); } catch (e) { console.error(coin, clock(now), e.message); continue; }
    for (const f of got) {
      ids.add(f.id);
      const st = f.live && f.live.state, L = life.get(f.id) || { first: now, last: now, seen: [], states: [], f };
      if (L.seen.length && L.last !== now - step) problems.gone.push({ id: f.id, setup: f.setup, left: clock(L.last + step), back: clock(now) });
      if (f.entry > 0) {
        const pos = [f.entry, f.stop, f.target].map((x) => +(+x).toPrecision(10)).join(" ");
        if (L.pos && L.pos !== pos && st !== "closed") problems.moved.push({ id: f.id, at: clock(now), was: L.pos, now: pos });
        L.pos = L.pos || pos;
      }
      const pl = f.plan;
      if (st === "forming" && pl && pl.entry > 0) {
        const riskPct = (100 * Math.abs(pl.entry - pl.stop)) / pl.entry, brk = / break \(forming\)$/.test(f.setup), wrong = brk && pl.level > 0 && f.side * (pl.entry - pl.level) < 0;
        if (riskPct < 0.15 || wrong) problems.squashed.push({ id: f.id, at: clock(now), riskPct: +riskPct.toFixed(3), entry: pl.entry, stop: pl.stop, level: pl.level, wrong });
      }
      if (!L.states.length || L.states[L.states.length - 1] !== st) L.states.push(st);
      L.last = now; L.seen.push(now); L.f = f;
      life.set(f.id, L);
    }
  }
  for (const [id, L] of life) if (L.last === now - step && !ids.has(id) && L.f.entry > 0 && !(L.f.live && (L.f.live.state === "closed" || L.f.live.state === "expired"))) problems.gone.push({ id, setup: L.f.setup, left: clock(now), back: null, trade: true });
  runs++;
}
db.close();

// why each forming or near row ended
const ended = [];
for (const [id, L] of life) {
  const f = L.f, st = f.live && f.live.state;
  if (st === "expired") { ended.push({ id, coin: f.coin, family: fam(f.setup), state: "forming", from: clock(L.first), to: clock(f.live.expiredAt || L.last), minutes: ((f.live.expiredAt || L.last) - L.first) / MIN, why: `said: ${f.live.why}` }); continue; }
  if (!(st === "forming" || st === "near") || L.last >= to) continue;
  const end = L.last + step;
  const trade = [...life.values()].find((x) => x.f.entry > 0 && x.f.coin === f.coin && fam(x.f.setup) === fam(f.setup) && x.first <= end + step && x.first >= L.first);
  // D166: a row that leaves when its window ends ended by the setup's rule (the turn must close inside the window): the server
  // keeps it as expired and its page says "Window ended"; only a row that left before its window's end left without a word
  const win = f.endsAt && end >= f.endsAt;
  ended.push({ id, coin: f.coin, family: fam(f.setup), state: st, from: clock(L.first), to: clock(end), minutes: (end - L.first) / MIN, why: trade ? `became a trade (${clock(trade.f.orderAt)})` : win ? "said: the window ended before the turn closed" : "no trade followed" });
}
// D182, the trader: "where a trade is opened and closed fast, we need to make sure that forming appeared with a margin of time so
// I can review and take the trade": each trade's lead, from the first run that showed its setting up row (same coin, take and
// family) to its entry; a trade on a take with none is a fault, a structure break setup has no setting up stage by design
const leads = [];
for (const [id, L] of life) {
  const f = L.f; if (!(f.entry > 0) || /autopsy-(forming|near)/.test(id) || L.first < from + step) continue;
  if (!f.touchAt) { leads.push({ id, coin: f.coin, at: clock(f.orderAt), lead: null, why: "a structure break: no setting up stage" }); continue; }
  const pre = [...life.entries()].filter(([k, x]) => /autopsy-forming/.test(k) && x.f.coin === f.coin && x.f.touchAt === f.touchAt && fam(x.f.setup) === fam(f.setup)).map(([, x]) => x.first);
  const first = pre.length ? Math.min(...pre) : null;
  leads.push({ id, coin: f.coin, family: fam(f.setup), at: clock(f.orderAt), lead: first != null && first < L.first ? Math.round((f.orderAt - first) / MIN) : null });
}
const counts = (xs, k) => xs.reduce((o, x) => ((o[x[k]] = (o[x[k]] || 0) + 1), o), {});
const out = {
  span: `${clock(from)} to ${clock(to)} Berlin, every ${step / MIN} minutes, ${coins.length} coins, ${runs} runs in ${Math.round((Date.now() - t0) / 1000)} s`,
  rows: life.size,
  states: counts([...life.values()].map((L) => ({ s: L.states.join(">") })), "s"),
  gone: problems.gone.length, moved: problems.moved.length, squashed: problems.squashed.length,
  ended: counts(ended.map((e) => ({ k: `${e.state}: ${e.why.startsWith("became") ? "became a trade" : e.why.startsWith("said") ? "no trade, the reason said" : "no trade, left without a word"}` })), "k"),
};
const lead = leads.filter((x) => x.why == null), ok = lead.filter((x) => x.lead != null).map((x) => x.lead).sort((a, b) => a - b);
out.leads = { trades: leads.length, structureBreaks: leads.length - lead.length, withSettingUp: ok.length, without: lead.length - ok.length, minMinutes: ok[0], medianMinutes: ok[Math.floor(ok.length / 2)] };
console.log(JSON.stringify(out, null, 1));
for (const x of lead.filter((x) => x.lead == null).slice(0, 20)) console.log("no setting up", JSON.stringify(x));
for (const x of lead.filter((x) => x.lead != null && x.lead < 10).slice(0, 20)) console.log("short lead", JSON.stringify(x));
for (const g of problems.gone.slice(0, 15)) console.log("gone ", JSON.stringify(g));
for (const m of problems.moved.slice(0, 15)) console.log("moved", JSON.stringify(m));
for (const q of problems.squashed.slice(0, 15)) console.log("squashed", JSON.stringify(q));
for (const e of ended.filter((e) => e.state === "forming").slice(0, 25)) console.log("ended", JSON.stringify(e));
if (arg("--out")) require("fs").writeFileSync(arg("--out"), JSON.stringify({ out, problems, ended, life: [...life].map(([id, L]) => ({ id, first: L.first, last: L.last, states: L.states, setup: L.f.setup, plan: L.f.plan })) }, null, 1));

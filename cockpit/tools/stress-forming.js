// The detector replayed every 5 minutes over a span, as the server runs it, on the stored closed candles: each row's life (first
// seen, last seen, the states it went through) and the checks that make Live mean what it shows:
//   gone      a row that left a run and came back later (flicker), or a trade that left the list at all (an ended one, closed
//             or expired with its reason, leaves by design)
//   moved     a trade whose entry, stop or target changed after it was first shown (a repaint)
//   ended     a forming or near row that left: it became a trade, it said why it ended, or it left without a word
//
//             A stop entry that fills past its order's price (the fill minute opens beyond it) moves its entry and its target
//             to the real fill once, in the step it leaves forming: that is its fill, not a repaint
//
//     node cockpit/tools/stress-forming.js [--hours 24] [--to <ms>] [--step 5] [--coins BTC,SOL] [--out file.json]
const MIN = 60000, M5 = 5 * MIN;

// a row's position seen at one step: the change it made since it was first shown, or null. L is the row's life so far
// (its pos and its states before this step), st its state now
function posMove(L, f, st) {
  if (!(f.entry > 0)) return null;
  const pos = [f.entry, f.stop, f.target].map((x) => +(+x).toPrecision(10)).join(" ");
  const fills = f.stopEntry === true && !L.filled && L.states[L.states.length - 1] === "forming" && st !== "forming";
  const moved = L.pos && L.pos !== pos && st !== "closed" && !fills ? { was: L.pos, now: pos } : null;
  if (fills) { L.pos = pos; L.filled = true; } else L.pos = L.pos || pos;
  return moved;
}

if (require.main === module) main();
module.exports = { posMove };

function main() {
const D = require("./detect-live.js");
const T = require("./history-candles.js");
const { DatabaseSync } = require("node:sqlite");

const a = process.argv.slice(2), arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const hours = +arg("--hours", 24), step = +arg("--step", 5) * MIN;
const to = +arg("--to", Date.now() - (Date.now() % M5)), from = to - hours * 3600000;
const coins = arg("--coins") ? arg("--coins").split(",") : T.COINS;
const clock = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(t));

const setups = D.setupsOf();
const life = new Map(); // id -> { first, last, seen: [now...], states: [], pos, f }
const problems = { gone: [], moved: [] };
const db = new DatabaseSync(T.HISTORY, { readOnly: true });
const t0 = Date.now();
let runs = 0;
for (let now = from; now <= to; now += step) {
  const ids = new Set(), market = D.marketOf(db, now);
  for (const coin of coins) {
    let got;
    try { got = D.scan(coin, market(coin), now, undefined, setups, market); } catch (e) { console.error(coin, clock(now), e.message); continue; }
    for (const f of got) {
      ids.add(f.id);
      const st = f.live && f.live.state, L = life.get(f.id) || { first: now, last: now, seen: [], states: [], f };
      if (L.seen.length && L.last !== now - step) problems.gone.push({ id: f.id, setup: f.setup, left: clock(L.last + step), back: clock(now) });
      const mv = posMove(L, f, st);
      if (mv) problems.moved.push({ id: f.id, at: clock(now), ...mv });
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
  if (st === "expired") { ended.push({ id, coin: f.coin, setup: f.setup, state: "forming", why: `said: ${f.live.why}` }); continue; }
  if (!(st === "forming" || st === "near") || L.last >= to) continue;
  const end = L.last + step;
  const trade = [...life.values()].find((x) => x.f.entry > 0 && x.f.coin === f.coin && x.f.setup === f.setup && x.first <= end + step && x.first >= L.first);
  const win = f.endsAt && end >= f.endsAt;
  ended.push({ id, coin: f.coin, setup: f.setup, state: st, why: trade ? `became a trade (${clock(trade.f.orderAt)})` : win ? "said: the window ended" : "left without a word" });
}
const counts = (xs, k) => xs.reduce((o, x) => ((o[x[k]] = (o[x[k]] || 0) + 1), o), {});
const out = {
  span: `${clock(from)} to ${clock(to)} Berlin, every ${step / MIN} minutes, ${coins.length} coins, ${setups.length} setups, ${runs} runs in ${Math.round((Date.now() - t0) / 1000)} s`,
  rows: life.size,
  states: counts([...life.values()].map((L) => ({ s: L.states.join(">") })), "s"),
  gone: problems.gone.length, moved: problems.moved.length,
  ended: counts(ended.map((e) => ({ k: `${e.state}: ${e.why.startsWith("became") ? "became a trade" : e.why.startsWith("said") ? "no trade, the reason said" : "no trade, left without a word"}` })), "k"),
};
console.log(JSON.stringify(out, null, 1));
for (const g of problems.gone.slice(0, 15)) console.log("gone ", JSON.stringify(g));
for (const m of problems.moved.slice(0, 15)) console.log("moved", JSON.stringify(m));
if (arg("--out")) require("fs").writeFileSync(arg("--out"), JSON.stringify({ out, problems, ended, life: [...life].map(([id, L]) => ({ id, first: L.first, last: L.last, states: L.states, setup: L.f.setup })) }, null, 1));
}

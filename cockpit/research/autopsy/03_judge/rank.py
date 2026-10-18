"""Stage 3 of the autopsy program (D145), the last step: the verified rules of both bases with their trades and baselines
(`04_setups/setups-C.json`, `setups-L.json`) judged by A4 (the random baseline at least 10 points under the rule), folded
across the bases, ranked, and written as `ranked.md` (the counts real against shuffled, the curve, every accepted setup with
its numbers, the rejected ones with the reason), `accepted.json`, `04_setups/setups.json` (what the detector runs) and
`04_setups/found.json` (every accepted trade for the Found list).

    python cockpit/research/autopsy/03_judge/rank.py
"""

import json
import os
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
SETUPS = os.path.join(HERE, "..", "04_setups")
A4_GAP, FOLD = 0.10, 0.70
YEARS = [
    "2022-10 to 2023-10",
    "2023-10 to 2024-10",
    "2024-10 to 2025-10",
    "2025-10 to 2026-10",
]
WIN_OF = {
    "Asia": "Asia",
    "London": "London",
    "Out1": "after London",
    "NYAM": "New York AM",
    "Out2": "New York midday",
    "NYPM": "New York PM",
    "Out3": "after New York PM",
}


def load(name):
    p = os.path.join(HERE, name)
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else None


def pct(x):
    return "-" if x is None else f"{100 * x:.0f}%"


def one_at_a_time(trades):
    """The trades one at a time per coin across setups (the first order wins), for the portfolio's second number."""
    by = defaultdict(list)
    for t in trades:
        by[t["coin"]].append(t)
    out = []
    for coin, lst in by.items():
        lst.sort(key=lambda t: t["orderAt"])
        end = -1
        for t in lst:
            if t["orderAt"] < end:
                continue
            out.append(t)
            end = (t.get("result") or {}).get("at") or t["orderAt"] + 36 * 3600000
    return out


def measure(trades):
    n = len(trades)
    if not n:
        return {"n": 0, "win": None, "avgR": None}
    won = sum(1 for t in trades if (t.get("result") or {}).get("R", 0) > 0)
    return {
        "n": n,
        "win": won / n,
        "avgR": sum((t.get("result") or {}).get("R", 0) for t in trades) / n,
    }


def main():
    rules = {b: load(f"rules_{b}.json") for b in ("C", "L")}
    shuffled = {b: load(f"rules_{b}_shuffled.json") for b in ("C", "L")}
    setups = []
    for b in ("C", "L"):
        p = os.path.join(SETUPS, f"setups-{b}.json")
        if os.path.exists(p):
            setups += json.load(open(p, encoding="utf-8"))["setups"]
    # A4
    accepted, rejected = [], []
    for s in setups:
        bw = (s.get("baseline") or {}).get("win")
        s["keys"] = {f"{t['coin']}|{t['orderAt']}|{t['side']}" for t in s["trades"]}
        if not s["trades"]:
            rejected.append((s, "no trade rebuilt"))
        elif bw is None:
            rejected.append((s, "no baseline"))
        elif s["win"] - bw < A4_GAP:
            rejected.append((s, f"A4: random {pct(bw)} against {pct(s['win'])}"))
        else:
            accepted.append(s)
    # fold across the bases: more than 70 percent of the trades shared with a better one (more trades, then the win rate)
    accepted.sort(key=lambda s: (-len(s["trades"]), -s["win"]))
    kept = []
    for s in accepted:
        same = next(
            (
                k
                for k in kept
                if len(s["keys"] & k["keys"])
                > FOLD * min(len(s["keys"]), len(k["keys"]))
            ),
            None,
        )
        if same:
            same["folded"] = same.get("folded", 0) + 1
            rejected.append((s, f"the same trades as {same['key']}"))
            continue
        kept.append(s)
    kept.sort(key=lambda s: (-s["win"], -len(s["trades"])))
    all_trades = [dict(t, setupKey=s["key"]) for s in kept for t in s["trades"]]
    seen, uniq = set(), []
    for t in all_trades:
        k = f"{t['coin']}|{t['orderAt']}|{t['side']}"
        if k in seen:
            continue
        seen.add(k)
        uniq.append(t)
    oaat = one_at_a_time(uniq)
    # ---- ranked.md
    L = [
        "# The autopsy program, the judge's list (stage 3, D145, D147)",
        "",
        "Written by `rank.py` from the searches of `grow.py` and the setups of `04_setups/found_c.js` and `found_l.js`. Rules: `00_rules.md`. R is R.",
        "",
    ]
    L += [
        "## Real against chance",
        "",
        "The same search on the same base with the outcomes shuffled inside each window, side and year. The counts are rules that passed A1 to A3 on their own trades one at a time per coin, after folding.",
        "",
        "| Base | Candidates | Rules, real | Trades at 60, real | Rules, shuffled | Trades at 60, shuffled | Rules at 65, real | Rules at 65, shuffled |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for b in ("C", "L"):
        r, sh = rules[b], shuffled[b]
        if not r:
            continue
        L.append(
            f"| {'C, every 5m internal event' if b == 'C' else 'L, every level take with a turn'} | {r['rows']} | {r['rules']} | {r['curve']['60']['trades']} | {sh['rules'] if sh else '-'} | {sh['curve']['60']['trades'] if sh else '-'} | {r['curve']['65']['rules']} | {sh['curve']['65']['rules'] if sh else '-'} |"
        )
    L += [
        "",
        "## The curve",
        "",
        "| Bar | Setups accepted (A1 to A5) | Their trades, every detection | One trade per coin at a time across the setups | Won, one at a time |",
        "|---|---|---|---|---|",
    ]
    for bar in (0.60, 0.65, 0.70):
        rs = [
            s for s in kept if s["win"] >= bar and all(w >= bar for _, w in s["years"])
        ]
        tr = (
            [t for t in uniq if any(t["setupKey"] == s["key"] for s in rs)]
            if rs
            else []
        )
        o = one_at_a_time(tr)
        m = measure(o)
        L.append(
            f"| {int(100 * bar)} percent | {len(rs)} | {len(tr)} | {m['n']} | {pct(m['win'])} |"
        )
    L += [
        "",
        f"Against the 65,700 killzone windows of the 4 years: {len(uniq)} trades is one in {65700 / max(len(uniq), 1):.0f} windows, {len(oaat)} one at a time is one in {65700 / max(len(oaat), 1):.0f}.",
        "",
    ]
    m_all, m_o = measure(uniq), measure(oaat)
    L += [
        "## All accepted setups together",
        "",
        "| | Trades | Won | R a trade |",
        "|---|---|---|---|",
        f"| Every detection | {m_all['n']} | {pct(m_all['win'])} | {m_all['avgR'] if m_all['avgR'] is None else f'{m_all['avgR']:+.2f}'} |",
        f"| One trade per coin at a time | {m_o['n']} | {pct(m_o['win'])} | {m_o['avgR'] if m_o['avgR'] is None else f'{m_o['avgR']:+.2f}'} |",
        "",
    ]
    if uniq:
        L += ["By window (every detection):", ""]
        byw = Counter(t["kz"] for t in uniq)
        L += ["| Window | Trades | Won |", "|---|---|---|"]
        for kz, n in byw.most_common():
            L.append(
                f"| {WIN_OF.get(kz, kz)} | {n} | {pct(measure([t for t in uniq if t['kz'] == kz])['win'])} |"
            )
        L.append("")
    L += [
        "## The accepted setups",
        "",
        f"{len(kept)} setups. Each line: the name as Found shows it, its trades one at a time per coin over the 4 years, the win rate, R a trade, each year, both coin groups, the random baseline, and the raw count (every event the rule matched, before one at a time).",
        "",
    ]
    for i, s in enumerate(kept):
        yrs = ", ".join(
            f"{YEARS[j]} {n} at {pct(w)}" for j, (n, w) in enumerate(s["years"])
        )
        g = s["groups"]
        raw = s.get("raw") or {}
        L.append(f"{i + 1}. **{s['name']}**")
        L.append(
            f"   {s['n']} trades, {pct(s['win'])} won, {s['avgR']:+.2f}R a trade. Years: {yrs}. Coin groups: A {g[0][0]} at {pct(g[0][1])}, B {g[1][0]} at {pct(g[1][1])}. Random: {pct(s['baseline']['win'])} on {s['baseline']['n']}. Raw: {raw.get('n', '-')} at {pct(raw.get('win'))}.{' Folded ' + str(s['folded']) + ' near copies.' if s.get('folded') else ''}"
        )
        L.append(f"   Conditions: {'; '.join(s['rule']['words'])}.")
    L += ["", "## Rejected after the search", "", "| Setup | Why |", "|---|---|"]
    for s, why in rejected[:200]:
        L.append(f"| {s['name'][:120]} | {why} |")
    if len(rejected) > 200:
        L.append(f"| ... | {len(rejected) - 200} more |")
    L.append("")
    with open(os.path.join(HERE, "ranked.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(L))
    # the files the app reads: the setups' page (one section per setup, read by the Setups tab), the detector's definitions, Found
    S = [
        "# The setups of the autopsy program (D145)",
        "",
        "Written by `rank.py` on the last 4 years (2022-10-17 to 2026-10-17). Each setup held 60 percent in each of the 4 years on its own trades one at a time per coin, both coin groups above 55 percent, and beat its random baseline by 10 points or more. R is R. Every trade is in Found under the setup's name, and the detector runs every setup live.",
        "",
    ]
    for i, s in enumerate(kept):
        g = s["groups"]
        raw = s.get("raw") or {}
        S += [f"## {i + 1}. {s['name']}", ""]
        S += ["**Rules**", ""]
        if s["base"] == "C":
            w = s["rule"].get("window")
            S += [
                f"1. Window: {'any' if w is None else WIN_OF.get({1: 'Asia', 2: 'London', 3: 'Out1', 4: 'NYAM', 5: 'Out2', 6: 'NYPM', 7: 'Out3'}[w], w)}.",
                "2. The event: a 5m internal change of character or break of structure closes. The trade is on the event's side.",
                f"3. Conditions at that candle: {'; '.join(s['rule']['words']).replace(';', ',')}.",
                f"4. Entry at the candle's close, not in the window's first 30 or last 10 minutes. Stop {'past the swing leg' if s['rule']['stop'] == 'A' else 'past the extreme of the last 6 candles'}. Target {s['rule']['target']}R. Closed after 36 hours at the latest.",
            ]
        else:
            S += [
                f"1. Window: {s['segment']}.",
                "2. The level: the reference session's high or low is the first side the window takes.",
                f"3. The trade: a {'reversal' if s['rule']['kind'] == 1 else 'continuation through the level'}, confirmed by the first closed {'5m' if s['rule']['conf'] == 1 else '15m'} change of character or break of structure the trade's way.",
                f"4. Conditions at the confirmation: {', '.join(s['rule']['words'])}.",
                f"5. Entry at the confirmation's close. Stop past the {s['rule']['stopKind']}. Target {'the next level, at least 1.5R' if s['rule']['target'] == 0 else str(s['rule']['target']) + 'R'}. Closed after 36 hours at the latest.",
            ]
        S += ["", "| | Trades | Won | R a trade |", "|---|---|---|---|"]
        for j, (n, w) in enumerate(s["years"]):
            S.append(f"| {YEARS[j]} | {n} | {pct(w)} | |")
        S += [
            f"| All 4 years, one trade per coin at a time | {s['n']} | {pct(s['win'])} | {s['avgR']:+.2f} |",
            f"| Every detection | {raw.get('n', '-')} | {pct(raw.get('win'))} | |",
            f"| Random candles entered the same way | {s['baseline']['n']} | {pct(s['baseline']['win'])} | |",
            "",
            f"Coin groups: A (BTC ETH SOL XRP DOGE LTC ADA ALGO) {g[0][0]} trades at {pct(g[0][1])}, B (the rest) {g[1][0]} at {pct(g[1][1])}.",
            "",
        ]
    S += [
        f"## All {len(kept)} together",
        "",
        f"Every detection: {m_all['n']} trades, {pct(m_all['win'])} won. One trade per coin at a time across the setups: {m_o['n']} trades, {pct(m_o['win'])} won.",
        "",
    ]
    with open(os.path.join(SETUPS, "setups.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(S))
    slim = [{k: v for k, v in s.items() if k not in ("trades", "keys")} for s in kept]
    with open(os.path.join(HERE, "accepted.json"), "w", encoding="utf-8") as f:
        json.dump(slim, f)
    with open(os.path.join(SETUPS, "setups.json"), "w", encoding="utf-8") as f:
        json.dump({"written": "by rank.py", "setups": slim}, f)
    with open(os.path.join(SETUPS, "found.json"), "w", encoding="utf-8") as f:
        json.dump([{k: v for k, v in t.items() if k != "setupKey"} for t in uniq], f)
    print(
        json.dumps(
            {
                "setups": len(setups),
                "accepted": len(kept),
                "rejected": len(rejected),
                "trades": len(uniq),
                "oneAtATime": len(oaat),
                "won": m_all["win"],
                "wonOneAtATime": m_o["win"],
            }
        )
    )


if __name__ == "__main__":
    main()

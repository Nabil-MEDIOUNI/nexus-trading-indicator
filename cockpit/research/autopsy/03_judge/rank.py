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


PAIRS = [
    "London|Asia",
    "NYAM|London",
    "NYAM|Asia",
    "NYPM|NYAM",
    "NYPM|London",
    "Out1|London",
    "Out1|Asia",
    "Out2|NYAM",
    "Out2|London",
    "Out3|NYPM",
    "Out3|NYAM",
    "London|Asia|early",
    "NYAM|London|early",
    "NYAM|Asia|early",
    "NYPM|NYAM|early",
    "NYPM|London|early",
    "Out1|London|early",
    "Out1|Asia|early",
    "Out2|NYAM|early",
    "Out2|London|early",
    "Out3|NYPM|early",
    "Out3|NYAM|early",
    "Asia|pNYPM",
    "Asia|pNYAM",
    "Asia|pDay",
    "London|pNYPM",
    "London|pNYAM",
    "London|pDay",
    "NYAM|pDay",
    "NYPM|pDay",
    "Asia|pNYPM|early",
    "Asia|pNYAM|early",
    "Asia|pDay|early",
    "London|pNYPM|early",
    "London|pNYAM|early",
    "London|pDay|early",
    "NYAM|pDay|early",
    "NYPM|pDay|early",
    "London|pLondon",
    "NYAM|pNYAM",
    "NYAM|pNYPM",
    "NYPM|pNYPM",
    "NYPM|pNYAM",
    "Out1|pDay",
    "Out2|pDay",
    "Out3|pDay",
    "London|pLondon|early",
    "NYAM|pNYAM|early",
    "NYAM|pNYPM|early",
    "NYPM|pNYPM|early",
    "NYPM|pNYAM|early",
    "Out1|pDay|early",
    "Out2|pDay|early",
    "Out3|pDay|early",
]  # D173 (19.7b): the early takes appended
SHORT = {
    "London": "London",
    "NYAM": "NY AM",
    "NYPM": "NY PM",
    "Out1": "After London",
    "Out2": "NY midday",
    "Out3": "After NY PM",
    "Asia": "Asia",
    "pLondon": "yesterday's London",
    "pNYAM": "yesterday's NY AM",
    "pNYPM": "yesterday's NY PM",
    "pDay": "yesterday",
}
WIN_SHORT = {
    1: "Asia",
    2: "London",
    3: "After London",
    4: "NY AM",
    5: "NY midday",
    6: "NY PM",
    7: "After NY PM",
}


def name_setup(s):
    """The setup's name from its rule alone (the same for both sides of a rule that trades both), and its family: the words
    before the conditions, shared by every variant of the same window, level, kind and event. The trades take the name."""
    r = s["rule"]
    sc = next((int(c["value"]) for c in r["conds"] if c["feature"] == "side"), None)
    words = ", ".join(w for w in r["words"] if w not in ("buy", "sell"))
    if s["base"] == "C":
        w = r.get("window")
        fam = f"{'Any window' if w is None else WIN_SHORT[w]}: 5m structure break"
        side = {1: "buy", -1: "sell"}.get(sc, "buy or sell")
        stop = (
            "stop past the swing leg"
            if r["stop"] == "A"
            else "stop past the last 6 candles"
        )
        name = f"{fam}, {side}, {words}, {stop}, {r['target']:g}R"
    else:
        pair, kind = r.get("pair"), r["kind"]
        if pair is None:
            fam_w, ref = "Any window", "the session"
        else:
            w, ref0, *early = PAIRS[pair].split(
                "|"
            )  # D173: an early take's pair has a third part
            fam_w, ref = (
                SHORT[w],
                SHORT[ref0] + (f" (before {SHORT[w]})" if early else ""),
            )
        first = None if sc is None else (-sc if kind == 1 else sc)
        lvl = {1: "high", -1: "low"}.get(first, "high or low")
        fam = f"{fam_w}: {ref} {lvl} {'reversal' if kind == 1 else 'break'}"
        stop = {
            "sweep": "stop past the sweep" if kind == 1 else "stop past the pullback",
            "zone": "stop past the zone",
            "swing": "stop past the 15m swing",
        }[r["stopKind"]]
        tg = "next level" if r["target"] == 0 else f"{r['target']:g}R"
        name = (
            f"{fam}, {words}, {'5m' if r['conf'] == 1 else '15m'} entry, {stop}, {tg}"
        )
    s["family"], s["name"] = fam, name
    for t in s["trades"]:
        t["setup"] = name


def main():
    rules = {b: load(f"rules_{b}.json") for b in ("C", "L")}
    shuffled = {b: load(f"rules_{b}_shuffled.json") for b in ("C", "L")}
    setups = []
    for b in ("C", "L"):
        p = os.path.join(SETUPS, f"setups-{b}.json")
        if os.path.exists(p):
            setups += json.load(open(p, encoding="utf-8"))["setups"]
    for s in setups:
        name_setup(s)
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
        f"| Every detection | {m_all['n']} | {pct(m_all['win'])} | {m_all['avgR'] if m_all['avgR'] is None else f'{m_all["avgR"]:+.2f}'} |",
        f"| One trade per coin at a time | {m_o['n']} | {pct(m_o['win'])} | {m_o['avgR'] if m_o['avgR'] is None else f'{m_o["avgR"]:+.2f}'} |",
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
    # one section per family: the window, the level and the kind of trade; its variants are the condition sets the search kept
    fams = {}
    for s in kept:
        fams.setdefault(s["family"], []).append(s)
    fam_rows = []
    for fam, vs in fams.items():
        seen_f, tr = set(), []
        for s in vs:
            for t in s["trades"]:
                k = f"{t['coin']}|{t['orderAt']}|{t['side']}"
                if k not in seen_f:
                    seen_f.add(k)
                    tr.append(t)
        fam_rows.append((fam, vs, tr, one_at_a_time(tr)))
    fam_rows.sort(key=lambda x: -len(x[2]))
    S += [
        f"{len(kept)} variants in {len(fam_rows)} families. A family is one window, one level and one kind of trade; its variants are the condition sets the search kept, each judged on its own. The numbers of a family count each trade once.",
        "",
    ]
    for i, (fam, vs, tr, o) in enumerate(fam_rows):
        s0 = vs[0]
        m_f, m_fo = measure(tr), measure(o)
        S += [f"## {i + 1}. {fam}", ""]
        if s0["base"] == "C":
            S += [
                "**The chain.** A 5m internal change of character or break of structure closes in the window. The trade is on the event's side, entered at the candle's close, not in the window's first 30 or last 10 minutes, closed after 36 hours at the latest. Each variant adds its conditions, read at that candle, and names its stop and target.",
                "",
            ]
        else:
            S += [
                f"**The chain.** The window takes the reference session's {'high or low' if 'high or low' in fam else fam.split(' ')[-2]} as its first side. The trade is a {'reversal at the level' if s0['rule']['kind'] == 1 else 'continuation through the level'}, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.",
                "",
            ]
        S += [
            "| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |",
            "|---|---|---|---|---|---|---|---|---|---|",
        ]
        for k, s in enumerate(sorted(vs, key=lambda s: (-s["win"], -s["n"]))):
            r = s["rule"]
            conds = ", ".join(w for w in r["words"] if w not in ("buy", "sell"))
            side = {1: "buy", -1: "sell"}.get(
                next(
                    (int(c["value"]) for c in r["conds"] if c["feature"] == "side"),
                    None,
                ),
                "",
            )
            if s["base"] == "C":
                entry, stop, tg = (
                    "5m",
                    "swing leg" if r["stop"] == "A" else "last 6 candles",
                    f"{r['target']:g}R",
                )
            else:
                entry, stop, tg = (
                    ("5m" if r["conf"] == 1 else "15m"),
                    r["stopKind"],
                    ("next level" if r["target"] == 0 else f"{r['target']:g}R"),
                )
            yrs = " ".join(pct(w) for _, w in s["years"])
            S.append(
                f"| {k + 1}{' ' + side if side else ''} | {conds} | {entry} | {stop} | {tg} | {s['n']} | {pct(s['win'])} | {s['avgR']:+.2f} | {yrs} | {pct(s['baseline']['win'])} |"
            )
        S += [
            "",
            f"All variants together, each trade once: {m_f['n']} trades, {pct(m_f['win'])} won, {m_f['avgR']:+.2f}R a trade. One trade per coin at a time inside the family: {m_fo['n']} trades, {pct(m_fo['win'])} won.",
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

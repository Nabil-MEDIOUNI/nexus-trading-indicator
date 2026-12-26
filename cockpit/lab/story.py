"""A finished chart of the played round of liquidity, told as a video tutorial would (the critic, 26 Dec 2026, plans/critic/2026-12-26-story.md).

  python cockpit/lab/story.py [N]    chart N of the round, the last one without a number

The round is an exam: it plays a stretch, then explains it, so every candle stands on the chart before its first line. Here the chart stops
at each candle that did something and speaks there, and nothing of what comes next is known yet. The reader, the lines and the lights are the
round's own (taken.py). Only the order, the opening and the ending are of this file."""

import re
import sys
import time

import taken as K

G, P, T, B, R, MIN = K.G, K.P, K.T, K.B, K.R, K.MIN
END = 12  # candles the end waits for: did the last V hold
FULL = {
    "P4HH": "the last 4H high (P4HH)",
    "P4HL": "the last 4H low (P4HL)",
    "PDH": "yesterday's high (PDH)",
    "PDL": "yesterday's low (PDL)",
    "PWH": "last week's high (PWH)",
    "PWL": "last week's low (PWL)",
    "EQH": "equal highs (EQH)",
    "EQL": "equal lows (EQL)",
    "CHoCH": "change of character (CHoCH)",
}


def in_full(line, known):
    """A short name is said whole the first time. known: the names said so far. "the older P4HH" keeps its short name: it was said before."""

    def one(m):
        name = m.group(0)
        if name in known:
            return name
        known.add(name)
        whole = FULL[name]
        return whole[0].upper() + whole[1:] if m.start() == 0 or line[m.start() - 2 : m.start()] == ". " else whole  # fmt: skip

    return re.sub(r"(?<!older )\b(?:" + "|".join(FULL) + r")\b", one, line)


def opening(read):
    """The question of the chart, or none when no level stands."""
    near = [K.named(sorted(read[s]["names"])) for s in ("over", "under") if read[s]]
    if not near:
        return ""
    return f"Stops rest behind {' and '.join(near)}.\nWill price take {'one' if len(near) > 1 else 'it'} and come back, or run on?"  # fmt: skip


def answer(read, cs):
    """What became of each level the opening asked about, the last line of every chart (the critic, 26 Dec 2026: 37 of 72 charts never said)."""
    out = []
    for side, s in (("over", 1), ("under", -1)):
        if not read[side]:
            continue
        p, who = read[side]["p"], K.named(sorted(read[side]["names"]))
        far = max(((c[2 if s == 1 else 3] - p) * s for c in cs), default=-1)
        if far < 0:
            was = "not reached"
        elif far == 0:
            was = "touched to the tick"
        else:
            was = "price ran on past it" if (cs[-1][4] - p) * s > 0 else "taken, and price came back"  # fmt: skip
        out.append(f"{who} {p:.2f}: {was}.")
    return "\n".join(out)


def seen_before(c, r, tf, met):
    """A line in front when the candle speaks of a sweep from before the chart: nobody saw it. met: (name, price) of all told so far."""
    met |= {(n, p) for n, _, p in r["did"]}
    took = [(n, p) for n, was, p in r.get("undone", []) if was == "swept"]
    took += [tuple(x) for x in (r["turn"] or {}).get("took") or []]
    old = [x for x in dict.fromkeys(took) if x not in met]
    if not old:
        return None
    met |= set(old)
    return K.lines(c, tf, [(n, "", p) for n, p in old]), f"{K.named(n for n, _ in old)} had been swept before this chart began."  # fmt: skip


def no_v(v):
    """Why a wick is no V, said where the chart stands. The way down to the lower timeframe is kept for a V, or a tutorial goes down half of the
    time to show that nothing is there (the critic, 26 Dec 2026: 61 of 127 wicks)."""
    end, back = ("high", "down") if v["side"] == "over" else ("low", "up")
    why = {
        "failed": f"price went past the {end} again before any turn",
        "no turn": f"no turn {back} came in time",
        "short": f"it turned {back}, but not far enough in time",
        "U": f"price rested at the {end} before it turned {back}",
        "slow back": f"it turned {back} too slowly",
        "slow in": "price went there slowly",
        "wide": f"the way back {back} was wide and flat",
    }[v["word"]]
    return f"A sweep, but no V: on {K.tf_name(v['low'])} {why}."


def broken_v(v, c):
    """A candle after the wick went past its point."""
    return c[0] >= v["back"] and (c[2] > v["point"] if v["side"] == "over" else c[3] < v["point"])  # fmt: skip


def beats(tf, reads, cs):
    """What is told at which candle, in order: (candle's number, kind, what). It looks at no candle after the one it speaks at."""
    out, gone, alive, fresh, met = [], set(), [], False, set()
    # every price a name had so far: once it moved, the line says which one it means (four P4HL in one chart, the critic, 26 Dec 2026)
    told = {(n, x["p"]) for x in (reads[0]["over"], reads[0]["under"]) if x for n in x["names"]}  # fmt: skip
    for i, (c, r) in enumerate(zip(cs, reads[1:], strict=True)):
        lost = [v for v in alive if broken_v(v, c)]
        alive = [v for v in alive if v not in lost]
        out += [(i, "lost", v) for v in lost]
        gone |= {(x[0], x[2]) for x in r.get("undone", [])}
        if old := seen_before(c, r, tf, met):
            out.append((i, "candle", old))
        lines = K.candle_lines(c, {**r, "rest": [*r["rest"], *told]}, tf)
        told |= {(n, p) for n, _, p in r["did"]}
        out += [(i, "candle", x) for x in lines]
        fresh = fresh or any(x[1] in ("swept", "late") for x in r["did"])
        if (t := r["turn"]) and (t["v"] != "no level" or fresh):
            if (t.get("first") or {}).get("again", 0) >= 2:
                t = {
                    **t,
                    "first": None,
                }  # it turned back too often to be the start of this one
            # a turn no sweep came before is on the chart already. It is spoken of only where a sweep just told could mislead
            out.append((i, "turn", (t, K.turn_words(t, True, K.spoken(reads[: i + 2]), gone), K.turn_words(t, False, K.spoken(reads[: i + 2]), gone))))  # fmt: skip
            fresh = False
        dead = {(v["side"], v["back"]) for v in lost}  # its end was told a line ago
        said = [{**v, "broke_later": any(tuple(x) in gone for x in v.get("took", []))} for v in K.wicks([reads[i], r]) if v["word"] != "waiting" and (v["side"], v["back"]) not in dead]  # fmt: skip
        out += [(i, "wick", v) for v in said]
        alive += [v for v in said if v["word"] == "V" and not v.get("lost")]
    return out, alive


def point_of(v):
    """The wick's own end on the chart's timeframe: the thing the line speaks of, not a price on the scale."""
    at = v["at"] - (v["at"] - v["from"]) % v["step"]
    return {"on": "candle", "t": at, "part": K.part(v)}


def last_words(alive, cs, tf):
    """How the last V stands when the chart ends: (candles to play, line)."""
    if not alive:
        return 0, ""
    v = alive[-1]
    end = "high" if v["side"] == "over" else "low"
    for n, c in enumerate(cs[:END], 1):
        if broken_v(v, c):
            return n, f"Price went past the {end} again. The V did not hold."
    n = min(END, len(cs))
    step = G.TF_MIN[tf] * MIN
    since = K.lasted((cs[n - 1][0] + step - v["back"]) // step, tf) if n else ""
    return n, f"{since} after the V the {end} still stands. The V held so far." if n else ""  # fmt: skip


def step_to(w, tf, c):
    w["moment"] = c[0] + G.TF_MIN[tf] * MIN
    P.send_to(w["id"], w["moment"], tf)
    G.shown(w)
    time.sleep(K.PACE)


def tell(one):
    day, tf, stops = one["id"], one["tf"], one["stops"]
    step, begun, end = G.TF_MIN[tf] * MIN, stops[0]["moment"], stops[-1]["moment"]
    cs, known, bad = R.rows(day, tf, begun, end), set(), []
    reads, _, marks = K.ask(day, tf, [begun, *(c[0] + step for c in cs)])
    for x in reads:
        x["vees"] = [v for v in x["vees"] if v["back"] > begun]
    w = {"id": day, "moment": begun, "start": B.start(B.one(day))}
    P.save_skill(day, [])
    T.move(w, {"id": day, "moment": begun, "tf": tf})
    first = reads[0]
    on = [K.light_of(n, first[s]["p"], marks, begun) for s in ("over", "under") if first[s] for n in sorted(first[s]["names"])]  # fmt: skip
    if on:
        T.seen(w, on, in_full(K.words(first, True), known))
        T.seen(w, on, opening(first))
    G.light(w, [])
    P.say(day, "")
    told, alive = beats(tf, reads, cs)
    for i, c in enumerate(cs):
        step_to(w, tf, c)
        mine = [x for x in told if x[0] == i]
        for _, kind, x in mine:
            if kind == "candle":
                T.seen(w, x[0], in_full(x[1], known))
            elif kind == "lost":
                side = "high" if x["side"] == "over" else "low"
                T.seen(w, [{"on": "candle", "t": c[0], "part": side}], f"Price went past the {side} again. The V did not hold.")  # fmt: skip
            elif kind == "turn":
                t, lit, unlit = x
                K.broken(w, c[0], [], [{"on": "candle", "t": c[0], "part": "close"}], in_full(lit, known), in_full(unlit, known))  # fmt: skip
        turns = [(c, x[0]) for _, kind, x in mine if kind == "turn"]
        wicks = [x for _, kind, x in mine if kind == "wick"]
        for v in wicks:
            if v["word"] != "V":
                T.seen(w, [point_of(v)], no_v(v))
        wicks = [v for v in wicks if v["word"] == "V"]
        if turns or wicks:
            bad += K.below(w, tf, wicks, turns)
        if mine:
            G.light(w, [])
            P.say(day, "")
    ahead = R.rows(day, tf, end, end + END * step)
    n, line = last_words(alive, ahead, tf)
    for c in ahead[:n]:
        step_to(w, tf, c)
    if line:
        v = alive[-1]
        T.seen(w, [point_of(v)], line)
    if on:
        whole = [*cs, *ahead[:n]]
        far = {"t": max(begun, w["moment"] - 100 * step)}, {"t": w["moment"] - step}
        lit = [{"on": "path", "near": True, "tag": f"{K.named(sorted(first[s]['names']))} {first[s]['p']:.2f}", "points": [{**x, "p": first[s]["p"]} for x in far]} for s in ("over", "under") if first[s]]  # fmt: skip
        T.seen(w, lit, answer(first, whole))
    G.light(w, [])
    P.say(day, "")
    return bad, T.hidden()


def main(n):
    if not K.done():
        raise SystemExit("No chart is finished yet.")
    open_ = T.kept(K.CHART)
    one = K.done()[n - 1 if n else -1]
    t0 = time.time()
    bad, hidden = tell(one)
    print(f"Told in {time.time() - t0:.0f} seconds. Nexus on the chart: {bad or 'the same'}. Hidden: {hidden or 'nothing'}.")  # fmt: skip
    if open_ and not open_.get("end"):  # back to the chart the reader is at
        T.move({"id": open_["id"], "moment": open_["moment"]}, open_)
        P.say(open_["id"], "I read it again before the script says it.")


if __name__ == "__main__":
    T.desk()
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 0)

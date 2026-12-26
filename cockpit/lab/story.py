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


def broken_v(v, c):
    """A candle after the wick went past its point."""
    return c[0] >= v["back"] and (c[2] > v["point"] if v["side"] == "over" else c[3] < v["point"])  # fmt: skip


def beats(tf, reads, cs):
    """What is told at which candle, in order: (candle's number, kind, what). It looks at no candle after the one it speaks at."""
    out, gone, alive, fresh = [], set(), [], False
    for i, (c, r) in enumerate(zip(cs, reads[1:], strict=True)):
        lost = [v for v in alive if broken_v(v, c)]
        alive = [v for v in alive if v not in lost]
        out += [(i, "lost", v) for v in lost]
        gone |= {(x[0], x[2]) for x in r.get("undone", [])}
        lines = K.candle_lines(c, r, tf)
        out += [(i, "candle", x) for x in lines]
        fresh = fresh or any(x[1] in ("swept", "late") for x in r["did"])
        if (t := r["turn"]) and (t["v"] != "no level" or fresh):
            # a turn no sweep came before is on the chart already. It is spoken of only where a sweep just told could mislead
            out.append((i, "turn", (t, K.turn_words(t, True, K.spoken(reads[: i + 2]), gone), K.turn_words(t, False, K.spoken(reads[: i + 2]), gone))))  # fmt: skip
            fresh = False
        said = [v for v in K.wicks([reads[i], r]) if v["word"] != "waiting"]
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
    return n, f"{K.lasted(n, tf)[0].upper()}{K.lasted(n, tf)[1:]} later the {end} still stands. The V held so far." if n else ""  # fmt: skip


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
        T.seen(w, on, in_full(K.words(first), known))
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

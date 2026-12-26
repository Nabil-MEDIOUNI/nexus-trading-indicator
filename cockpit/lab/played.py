"""The played round of the training: say it, then play it (the trader, 24 Dec 2026: "you say choch down come next but i din't see you hit
the play and see it get drawn"). The plan is in the blind-trial skill, references/how-we-test.md and references/plans/structure.md.

  python cockpit/lab/played.py open          the next chart: the closed candles in numbers. A day gives two,
                                             where a break still rare may come, or anywhere (deal.py)
  python cockpit/lab/played.py say FILE      what the reader says there. It is written down, judged and shown, then the chart plays on to the next stop
  python cockpit/lab/played.py score         the last 20 charts and the situations still open

FILE holds {"did": [["BOS up", LEVEL, "DD HH:MM"], ...], "up": PRICE or null, "down": PRICE or null, "internal": "up|down", "swing": "up|down",
"last": the newest candle read}.
did: the breaks since the last stop, each with the candle that closed past it (UTC, its open), [] for none. up, down: the price the next close
must pass on each side. The chart stops at a wick past a price the READER named, or after six candles, never because of what the code knows.
The script answers every close from the candles up to it. The second reading (concepts-check.js) judges both, then Nexus's own drawing."""

import datetime
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import deal as D  # noqa: E402
import train as T  # noqa: E402

G, B, P, MIN, TFS = T.G, T.B, T.P, T.MIN, T.TFS
MOST, LONG = 6, 8  # candles between two stops, stops of one chart
WORDS = ("BOS up", "BOS down", "CHoCH up", "CHoCH down")
EACH, AHEAD = (
    4,
    14,
)  # each break played on each timeframe, candles looked ahead for one still rare (the critic, 25 Dec 2026)
BLUE = "rgba(41, 98, 255, 1)"  # what price may do, as A and B
PACE = 0.7  # seconds a candle stands before the next one
LINES = ("BOS", "CHoCH", "wick only", "opened past, closed back", "level moved", "equal turn", "nearly equal turn", "past older turns too",
         "CHoCH straight back", "no turn yet", "internal against swing", "swing turns without a break", "missing candles")  # fmt: skip


def rows(day, tf, a, b):
    """The closed candles of a timeframe from a to b."""
    step = G.TF_MIN[tf] * MIN
    return [c[:5] for c in G.bars_at({"id": day, "moment": b}, tf, 1000) if c[0] >= a and c[0] + step <= b]  # fmt: skip


def stop_at(cs, up, down):
    """How many of the candles to come are played: to the first wick past a price the reader named, six at the most."""
    for n, c in enumerate(cs[:MOST], 1):
        if (up is not None and c[2] > up) or (down is not None and c[3] < down):
            return n
    return min(MOST, len(cs))


def readings(day, tf, moments):
    """The script and the second reading at each close, each from the candles up to it."""
    asks = [{"concept": "structure", "tf": tf, "moment": t, "bars": T.bars(day, t), "whole": True} for t in moments]  # fmt: skip
    raw, step = T.judged(day, tf, moments[-1])[tf], G.TF_MIN[tf] * MIN
    # the second reading gets its candles from the raw minutes, cut at each moment
    apart = [{**a, "bars": {**a["bars"], tf: [c for c in raw if c[0] + step <= a["moment"]]}} for a in asks]  # fmt: skip
    return [json.loads(G.ask_node(q, os.path.join("..", "lab", f))) for q, f in ((asks, "concepts.js"), (apart, "concepts-check.js"))]  # fmt: skip


def unread(said, last):
    """Why an answer is not taken yet: a part not said, or the newest candle not read. 24 Dec 2026: the levels of the stop before were
    sent again, five candles with a break in them unread."""
    lack = [k for k in ("did", "up", "down", "internal", "swing", "last") if k not in said]  # fmt: skip
    if lack:
        return f"Say it whole first: {', '.join(lack)}."
    return None if said["last"] == last else f"Read up to the newest candle first. The answer ends at {said['last']}."  # fmt: skip


def misread(off, said, want):
    """What the reader got wrong, in trading words for who watches."""
    out = []
    if "did" in off:
        named = [x[0] for x in said["did"]]
        out += [f"the {x[0]} at {x[1]:.2f}" for x in want["did"] if x[0] not in named] or ["which candle broke"]  # fmt: skip
    out += [f"the {'high' if k == 'up' else 'low'} to break" for k in ("up", "down") if k in off]  # fmt: skip
    return " and ".join(out + [f"the {k}" for k in ("internal", "swing") if k in off])


def fresh(reads, cs):
    """The breaks each close made, as it was read live: [word, level, candle]."""
    out = []
    for r, c in zip(reads, cs, strict=True):
        # by the whole time: the same day and hour come back a month later on the daily and 4H (the critic, 24 Dec 2026)
        out += [[r[f"break {k}"], r[f"level {k}"], stamp(c[0])] for k in (1, 2, 3) if r.get(f"time {k}") == c[0]]  # fmt: skip
    return out


def stamp(t):
    return datetime.datetime.fromtimestamp(t / 1000, datetime.UTC).strftime("%d %H:%M")


def state(r, did):
    return {"did": did, "up": r["next up"], "down": r["next down"], "internal": r["internal"], "swing": r["swing"]}  # fmt: skip


def judge(truth, said, room):
    """What is wrong in an answer. room: how far a price by eye may be off."""

    def near(a, b):
        return a == b or (None not in (a, b) and abs(a - b) <= room + 1e-9)

    out = [k for k in ("internal", "swing") if said.get(k) != truth[k]]
    out += [k for k in ("up", "down") if not near(truth[k], said.get(k))]
    a, b = truth["did"], said.get("did") or []
    if len(a) != len(b) or any(x[0] != y[0] or x[2] != y[2] or not near(x[1], y[1]) for x, y in zip(a, b, strict=True)):  # fmt: skip
        out.append("did")
    return out


def seen_lines(before, reads, cs, old, unit, step):
    """The situations of the plan that these closes held, by the second reading."""
    out, last = set(), before
    past = list(old)
    for r, c in zip(reads, cs, strict=True):
        new = fresh([r], [c])
        for side, k, s in (("up", 2, 1), ("down", 3, -1)):
            p, q = last[f"next {side}"], r[f"next {side}"]
            broke = [b for b in new if b[0].endswith(side)]
            if p is not None and c[k] * s > p * s and not broke:
                out.add(
                    f"{'opened past, closed back' if c[1] * s > p * s else 'wick only'} {side}"
                )
            if p is not None and q is not None and p != q:
                out.add(f"level moved {side}")
            if q is None:
                out.add(f"no turn yet {side}")
            for word, level, _ in broke:
                out.add(f"{word.split()[0]} {side}")
                if word.startswith("CHoCH") and [r[f"break {n}"] for n in (1, 2, 3) if f"break {n}" in r][-2:-1] == [f"CHoCH {'down' if s > 0 else 'up'}"]:  # fmt: skip
                    out.add(f"CHoCH straight back {side}")
                for i in range(1, len(past) - 1):
                    v = past[i][k]
                    if v * s > level * s and v * s < c[4] * s and v * s >= past[i - 1][k] * s and v * s > past[i + 1][k] * s and not any(x[4] * s > v * s for x in past[i + 1 :]):  # fmt: skip
                        out.add(f"past older turns too {side}")
            if q is not None and q != p:
                turn = next((i for i in range(len(past) - 1, 0, -1) if past[i][k] == q), None)  # fmt: skip
                if turn:
                    gap = abs(past[turn][k] - past[turn - 1][k])
                    if gap <= 0.05 * unit:
                        out.add(f"{'equal turn' if gap == 0 else 'nearly equal turn'} {side}")  # fmt: skip
        if r["internal"] != r["swing"]:
            out.add(f"internal against swing {r['internal']}")
        if r["swing"] != last["swing"] and not new:
            out.add(f"swing turns without a break {r['swing']}")
        if past and c[0] - past[-1][0] > step:
            out.add("missing candles")
        past.append(c)
        last = r
    return sorted(out)


# ---- what the trader sees
def word(side, internal):
    return f"{'BOS' if side == internal else 'CHoCH'} {side}"


def free_side(p, side, lines, unit):
    """Over a high and under a low, unless one of Nexus's levels runs through the word there. None: both sides are taken. unit: the price
    of one pixel (24 Dec 2026: a word lay on the line of the last 4H high)."""

    def clear(s):
        return not any(2 * unit < (x - p) * s < 20 * unit for x in lines)

    first = 1 if side == "up" else -1
    way = first if clear(first) else -first if clear(-first) else 0
    return {1: "above", -1: "below", 0: None}[way]


def nexus_lines(w, tf):
    """The last finished 4H, day and week, high and low, and the price of a pixel of the view."""
    out = [x for t in ("4h", "1d", "1w") for c in rows(w["id"], t, 0, w["moment"])[-1:] for x in c[2:4]]  # fmt: skip
    seen = rows(w["id"], tf, 0, w["moment"])[-G.wide(w, tf) :]
    return out, (max(c[2] for c in seen) - min(c[3] for c in seen)) / 420


def levels(w, code, tf, last, step):
    """Both prices a close must pass, each with the word it would make. They stay while price moves towards them. The word lies beside
    the line, over a high and under a low, and the line ends before the names of Nexus's own levels: on yesterday's high the two names
    lay on each other (24 Dec 2026)."""
    lines, unit = nexus_lines(w, tf)
    out, room = [], (6 if tf == "1d" else 18) * step
    for side in ("up", "down"):
        p = code[f"next {side}"]
        if p is None:
            continue
        along = free_side(p, side, lines, unit)
        far = (
            0 if along or tf == "1d" else 9 * step
        )  # past the names of Nexus's levels, where none of its lines reach
        along = along or ("above" if side == "up" else "below")
        for n, a, b, text in ((1, code["at"][side], last + step, ""), (2, last + step + 3 * far, last + room + 3 * far, word(side, code["internal"]))):  # fmt: skip
            # the same drawing at every candle: a new one each time came in and went out again, and the line blinked (24 Dec 2026)
            d = G.made("path", [{"t": a, "p": p}, {"t": b, "p": p}], w["moment"], text, f"skill-{side}{n}", mark=True, seen=w["moment"])  # fmt: skip
            d["style"].update(width=2, color=BLUE, dash=1, **({"along": along} if text else {}))  # fmt: skip
            out.append(d)
    P.save_skill(w["id"], out)


def close_words(code):
    out = []
    for side, where in (("up", "over"), ("down", "under")):
        p = code[f"next {side}"]
        out.append(f"No {'high' if side == 'up' else 'low'} to break yet." if p is None else f"A close {where} {p:.2f}: {word(side, code['internal'])}.")  # fmt: skip
    return " ".join(out)


def no_break(c, p, side, part):
    """What is lit and said of a candle that went past a level and closed back. One that opened past it, after a gap, did it with its body and may
    have no wick at all (24 Dec 2026, chart 21)."""
    s, word = (1, "over") if side == "up" else (-1, "under")
    if c[1] * s > p * s:
        return {}, f"It opened {word} {p:.2f} and closed back. No break."
    return {"part": part}, f"Only a wick {word} {p:.2f}, the close came back. No break."


def faded(did):
    """The breaks of a stretch Nexus may no longer draw at its end: it keeps the last two. The replay steps back to the close of each
    to show it (24 Dec 2026: three breaks in six candles, and the first had left the chart)."""
    return did[:-2]


def tell(w, r, before, code, cs, did, off):
    """The stretch just played, in the light: each wick that broke nothing, each break Nexus drew, then where the levels stand now."""
    # wide again first: a hand may have moved the chart since the last step (26 Dec 2026)
    T.move(w, {**w, "tf": r["tf"]})
    bad = []
    names, old = {b[2]: b for b in did}, faded(did)
    if did:  # the close-up of a break needs the room: the lines step away and come back (24 Dec 2026: it lay on a word)
        P.save_skill(w["id"], [])
    for c in cs:
        b = names.get(stamp(c[0]))
        if b:
            side = b[0].split()[1]
            back = {**w, "moment": c[0] + G.TF_MIN[r["tf"]] * MIN} if b in old else w
            if b in old:
                P.send_to(w["id"], back["moment"], r["tf"])
                G.shown(back)
            told = T.seen(back, [{"on": "break", "t": c[0], "how": True}], f"This candle closed {'over' if side == 'up' else 'under'} {{1.price}}. Nexus draws it: {b[0]}.")  # fmt: skip
            got = told[0]
            if got.get("word") != b[0].split()[0] or got.get("dir") != side or abs(got.get("price", 1e9) - b[1]) > 1e-6:  # fmt: skip
                bad.append(f"Nexus shows {got.get('word')} {got.get('dir')} {got.get('price')}, it was {b}")  # fmt: skip
            if b in old:
                P.send_to(w["id"], w["moment"], r["tf"])
                G.shown(w)
        elif c is cs[-1]:
            for side, k, s, part in (("up", 2, 1, "upper wick"), ("down", 3, -1, "lower wick")):  # fmt: skip
                p = before[f"next {side}"]
                if p is not None and c[k] * s > p * s and c[4] * s <= p * s:
                    # the line stays, its word makes room for the words of the wick
                    P.save_skill(w["id"], [d for d in P.drawings(w["id"])["skill"] if not d["style"].get("text")])  # fmt: skip
                    on, words = no_break(c, p, side, part)
                    T.seen(w, [{"on": "candle", "t": c[0], **on}], words)
    if off:
        G.tell(w, f"I missed {off}. " + close_words(code))
    return bad


def numbers(cs):
    day, out = None, []
    for c in cs:
        d, t = stamp(c[0]).split()
        out.append(f"{d + ' ' if d != day else ''}{t} " + " ".join(f"{round(x, 4):g}" for x in c[2:5]))  # fmt: skip
        day = d
    return "\n".join(" | ".join(out[i : i + 10]) for i in range(0, len(out), 10))


def done():
    try:
        with open(T.path("structure-played.jsonl"), encoding="utf-8") as f:
            return [json.loads(x) for x in f]
    except FileNotFoundError:
        return []


def breaks(got):
    """How often each break closed in play, by timeframe."""
    out = {(tf, w): 0 for tf in TFS for w in WORDS}
    for x in got:
        for s in x["stops"]:
            for d in s["truth"]["did"]:
                out[x["tf"], d[0]] += 1
    return out


def rare(got):
    return {k for k, n in breaks(got).items() if n < EACH}


def pick(day, tf, first, lack):
    """A moment on this day from first on: two times of three where a break still rare closes within the next candles (deal.py)."""
    step = G.TF_MIN[tf] * MIN
    span = {"5m": 150, "15m": 130, "1h": 110, "4h": 100, "1d": 60}[tf]
    cs = rows(day, tf, first, first + (span + AHEAD) * step)
    if len(cs) <= AHEAD + 1:
        return -(-first // step) * step
    ms = [c[0] + step for c in cs]
    read = readings(day, tf, ms)[1]
    new = [{(tf, b[0]) for b in fresh([r], [c])} for r, c in zip(read, cs, strict=True)]  # fmt: skip
    free = ms[: len(ms) - AHEAD]
    # not in the first two candles: a break that comes at once proves little
    held = [set() if new[i + 1] | new[i + 2] else set().union(*new[i + 3 : i + AHEAD + 1]) for i in range(len(free))]  # fmt: skip
    return D.pick(free, held, lack)


def open_chart():
    T.planned("structure")
    r, got = T.kept("structure-chart.json"), done()
    if r and not r.get("end"):
        print("The chart is still being played.")
    else:
        lack = rare(got)
        tfs = [tf for tf in TFS if any(k[0] == tf for k in lack)] or TFS
        tf, same = D.next_tf(got, tfs)
        same = same and bool(r) and G.TF_MIN[tf] >= G.TF_MIN[r["tf"]]
        day = (
            r["id"]
            if same
            else P.day("random", school=True, played={x["id"] for x in got})["id"]
        )
        first = r["moment"] if same else B.start(B.one(day)) + 60 * MIN
        r = {"id": day, "tf": tf, "moment": pick(day, tf, first, lack), "stops": []}
    T.kept("structure-chart.json", r)
    w = {"id": r["id"], "moment": r["moment"], "start": B.start(B.one(r["id"]))}
    P.save_skill(r["id"], [])
    T.move(w, r)
    n = len(done()) + 1
    P.say(r["id"], f"Chart {n}, {G.NAMES.get(r['tf'], r['tf'].upper())}. I look for the two prices the next close has to pass.")  # fmt: skip
    many = 40 if r["tf"] == "1d" else 110
    print(f"Chart {n}, {r['tf']}. Candle (its open, UTC), high, low, close:")
    print(numbers(rows(r["id"], r["tf"], 0, r["moment"])[-many:]))


def say(file):
    r = T.kept("structure-chart.json")
    if not r or r.get("end"):
        raise SystemExit("No chart is open: open.")
    with open(file, encoding="utf-8") as f:
        said = json.load(f)
    if r["stops"] and r["stops"][-1]["moment"] == r["moment"]:
        # a play that broke off goes on with the answer given then: nobody answers twice (the critic, 24 Dec 2026)
        said = r["stops"].pop()["said"]
        print("Answered before: the first answer stands.")
    day, tf, now = r["id"], r["tf"], r["moment"]
    newest = rows(day, tf, now - 5000 * MIN * (G.TF_MIN[tf] // 5), now)[-1]
    last = stamp(newest[0])
    if why := unread(said, last):
        raise SystemExit(why)
    step, start = G.TF_MIN[tf] * MIN, B.start(B.one(day))
    r["said"] = said
    T.kept("structure-chart.json", r)  # written down before anything answers it
    first = not r["stops"]
    begun = r.get("begun", now)
    cs = [] if first else rows(day, tf, begun, now)
    script, truth = readings(day, tf, [begun, *(c[0] + step for c in cs)])
    was, code = (
        script[-2 if cs else 0],
        script[-1],
    )  # a wick is measured at the level that stood just before its candle
    unit = T.average(day, tf, now)
    want = state(truth[-1], fresh(truth[1:], cs))
    got = state(code, fresh(script[1:], cs))
    off, off2 = judge(want, said, T.DIGITS * newest[4]), judge(want, got, 0)
    old = rows(day, tf, 0, begun)[-80:]
    lines = seen_lines(truth[0], truth[1:], cs, old, unit, step)
    w = {"id": day, "moment": now, "start": start}
    one = {"moment": now, "said": said, "script": got, "truth": want, "eye_wrong": off, "script_wrong": off2, "lines": lines, "chart_wrong": []}  # fmt: skip
    r["stops"].append(one)
    T.kept("structure-chart.json", r)  # the verdict is kept before anybody reads it
    print(f"Said: {'right' if not off else 'WRONG ' + ', '.join(f'{k} {said[k]}, it was {want[k]}' for k in off)}. Script: {'right' if not off2 else 'WRONG ' + str(off2)}.")  # fmt: skip
    print("Seen: " + (", ".join(lines) or "nothing yet"))
    over = (want["did"] and len(r["stops"]) > 2) or len(r["stops"]) > LONG
    ahead = [] if over else rows(day, tf, now, now + 40 * step)
    ahead = ahead[: stop_at(ahead, said["up"], said["down"])]
    # the next candles in numbers at once: the reader works while the chart is still showing these
    print("The chart is done." if over else f"Next {len(ahead)}:\n" + numbers(ahead), flush=True)  # fmt: skip
    one["chart_wrong"] = tell(
        w, r, was, code, cs, want["did"], misread(off, said, want)
    )
    if (
        hidden := T.hidden()
    ):  # what the page itself measured (25 Dec 2026: two charts were counted as clean by eye)
        r["fault"] = sorted({*(r.get("fault") or []), *hidden})
        print("DRAWING FAULT: " + ". ".join(hidden))
    print(f"Nexus on the chart: {one['chart_wrong'] or 'the same'}.", flush=True)
    if over:
        r["end"] = True
        T.kept("structure-chart.json", r)
        eye, scr, bad = (any(x[k] for x in r["stops"]) for k in ("eye_wrong", "script_wrong", "chart_wrong"))  # fmt: skip
        with open(T.path("structure-played.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps({**r, "eye": not eye, "script": not scr, "chart": not bad}) + "\n")  # fmt: skip
        return
    G.light(w, [])
    levels(w, code, tf, now - step, step)
    G.tell(w, close_words(code) + " I press play.")
    r["begun"], r["moment"] = now, ahead[-1][0] + step
    reads = dict(zip([c[0] for c in ahead], readings(day, tf, [c[0] + step for c in ahead])[0], strict=True))  # fmt: skip
    told, end = close_words(code), ahead[-1][0]
    for c in ahead:  # a candle at a time, as he would see it close
        then = {**w, "moment": c[0] + step}
        P.send_to(day, then["moment"], tf)
        G.shown(then)
        # the lines move with the candles: a level that had moved stood at its old price until the stop, its word on a candle (24 Dec 2026)
        if (
            c[0] == end
        ):  # nothing of the last candle before the answer (the critic, 25 Dec 2026)
            P.save_skill(day, [])
            P.say(day, "I read it again before the script says it.")
            break
        levels(then, reads[c[0]], tf, c[0], step)
        if (now_said := close_words(reads[c[0]])) != told:
            told = now_said
            P.say(day, told)
        time.sleep(PACE)
    T.kept("structure-chart.json", r)


def score():
    got = done()
    n = breaks(got)
    for tf in TFS:
        print(f"  {tf}: " + ", ".join(f"{w} {n[tf, w]} of {EACH}" for w in WORDS))
    last = got[-20:]
    print(f"Played charts: {len(got)}. The last {len(last)}: eye {sum(x['eye'] for x in last)}, script {sum(x['script'] for x in last)}, Nexus as said {sum(x['chart'] for x in last)}, drawing faults {sum(bool(x.get('fault')) for x in last)}.")  # fmt: skip
    seen = {}
    for x in got:
        for s in x["stops"]:
            for k in s["lines"]:
                seen[k] = seen.get(k, 0) + 1
    for k in LINES:
        print(f"  {k}: " + (f"up {seen.get(k + ' up', 0)}, down {seen.get(k + ' down', 0)}" if k != "missing candles" else str(seen.get(k, 0))))  # fmt: skip


if __name__ == "__main__":
    T.desk()
    do = sys.argv[1] if len(sys.argv) > 1 else ""
    if do == "open":
        open_chart()
    elif do == "say":
        say(sys.argv[2])
    elif do == "score":
        score()
    else:
        raise SystemExit(__doc__)

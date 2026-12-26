"""The played round of the swing (his question 226, 24 Dec 2026: "u only tested internal structure or u did swing as well?"). The plan is in the
blind-trial skill, references/plans/swing.md.

  python cockpit/lab/swings.py open          the next chart: the points Nexus had named before the candles given, then the candles in numbers
  python cockpit/lab/swings.py say FILE      the reader's answer. It is written down, judged and shown, then the chart plays on to the next stop
  python cockpit/lab/swings.py fault N WORDS a drawing fault seen in the screenshots of chart N: it is written into the record
  python cockpit/lab/swings.py score         the last 20 charts, and how often each thing HAPPENED live

FILE holds {"stood": [[NAME, PRICE, "DD HH:MM"], ...], "leg": "up|down", "live": [NAME, PRICE], "turn": PRICE, "past": [PRICE, NAME] or null,
"swing": "up|down", "hour": [NAME, PRICE, "up|down"], "last": the newest candle read}. hour, under 1H only: the solid line there, the 1H's own
running point (its open candle counts) and its swing's way (his word 205).
stood: the points that came to stand since the last stop, each with the candle that made it (UTC, its open), [] for none and at the first stop.
turn: the price that ends the leg once a candle reaches it. past: the price over (or under) which the running point changes its name, and that
name, null when it is past the point before it already. Under 1H all of it is the chart's own swing, the dashed line.
Script and judge are lab/swing.js, the judge on candles from the raw minutes. Then what Nexus shows."""

import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import deal as D  # noqa: E402
import played as R  # noqa: E402
import train as T  # noqa: E402

G, B, P, MIN, TFS = T.G, T.B, T.P, T.MIN, T.TFS
CHART, DONE = "swing-chart.json", "swing-played.jsonl"
MOST, LONG, AHEAD = (
    12,
    7,
    36,
)  # candles between two stops, stops of one chart, candles a pick looks at
NAMES = ("HH", "High", "LH", "HL", "Low", "LL")
NEED = {
    **{f"stands {n}": 5 for n in NAMES},
    "a high stands": 10,
    "a low stands": 10,
    "way up": 10,
    "way down": 10,
    "way turns by a wick only": 3,
    "close to ending the leg, and not": 10,
    "way up, no internal break": 3,
    "way down, no internal break": 3,
    "the 1H's swing moved": 5,
    "the end of the leg reached to the tick": 1,
    "the last point reached to the tick, not past it": 1,
    "one candle past the point that ends its leg": 2,
}
TABLE = {"5m": "5m", "15m": "15m", "1h": "1H", "4h": "4H", "1d": "Daily"}


def readings(day, tf, moments):
    """The script and the judge at each close, each from the candles up to it."""
    step = G.TF_MIN[tf] * MIN
    kept = [c[:5] for c in G.bars_at({"id": day, "moment": moments[-1]}, tf, 1000)]
    ask = {"step": step, "moments": moments, "bars": kept, "minutes": T.judged(day, tf, moments[-1])[tf]}  # fmt: skip
    got = json.loads(G.ask_node(ask, os.path.join("..", "lab", "swing.js")))
    broke = {(t, "up" if d > 0 else "down") for t, d in got["breaks"]}
    for x in got["judge"]:
        x["broke"] = broke
    return got["script"], got["judge"]


def hour_of(day, tf, moment):
    """The 1H's swing at a moment of a chart under 1H, by the script and by the judge: [name, price, way]. None from 1H on."""
    if G.TF_MIN[tf] >= 60:
        return None, None
    hour = {"bars": [c[:5] for c in G.bars_at({"id": day, "moment": moment}, "1h", 1000)], "minutes": T.judged(day, "1h", moment)["1h"]}  # fmt: skip
    ask = {"step": 60 * MIN, "moments": [moment], "bars": hour["bars"], "minutes": hour["minutes"], "hour": hour}  # fmt: skip
    got = json.loads(G.ask_node(ask, os.path.join("..", "lab", "swing.js")))["hour"]
    return tuple([got[k]["live"]["name"], got[k]["live"]["p"], got[k]["swing"]] for k in ("script", "judge"))  # fmt: skip


def stood(read, begun, until):
    """The points that came to stand by a candle opened from begun on: [name, price, candle]."""
    return [[x["name"], x["p"], R.stamp(x["t"])] for x in read["turns"] if begun <= x["made"] < until]  # fmt: skip


def want(read, new):
    v = read["live"]
    past = None if read["past"] is None else [read["past"], read["then"]]
    return {"stood": new, "leg": read["leg"], "live": v and [v["name"], v["p"]], "turn": read["turn"], "past": past, "swing": read["swing"]}  # fmt: skip


def judge(truth, said, room):
    """What is wrong in an answer. room: how far a price by eye may be off."""

    def near(a, b):
        if isinstance(a, list) and isinstance(b, list):
            return len(a) == len(b) and all(near(x, y) for x, y in zip(a, b, strict=True))  # fmt: skip
        if isinstance(a, (int, float)) and isinstance(b, (int, float)):
            return abs(a - b) <= room + 1e-9
        return a == b

    return [k for k in truth if not near(truth[k], said.get(k))]


def stop_at(cs, leg, turn, past):
    """How many candles are played: to the first that reaches a price the READER named, twelve at the most."""
    hi, lo = (2, 3) if leg == "up" else (3, 2)
    s = 1 if leg == "up" else -1
    for n, c in enumerate(cs[:MOST], 1):
        if (turn is not None and c[lo] * s <= turn * s) or (past and c[hi] * s > past[0] * s):  # fmt: skip
            return n
    return min(MOST, len(cs))


def happened(reads, cs, begun, until):
    """What these closes held, by the judge. An answer that stays the same is no practice (his word, 24 Dec 2026)."""
    names = [x[0] for x in stood(reads[-1], begun, until)]
    out = [f"stands {n}" for n in names] + [f"a {'high' if n in NAMES[:3] else 'low'} stands" for n in names]  # fmt: skip
    size = sum(c[2] - c[3] for c in cs) / max(1, len(cs))
    for a, b, c in zip(reads, reads[1:], cs, strict=False):
        up = a["leg"] == "up"
        lo, hi = (c[3], c[2]) if up else (-c[2], -c[3])
        if a["swing"] != b["swing"]:
            out.append(f"way {b['swing']}")
            if (c[0], b["swing"]) not in b.get("broke", ()):
                out.append(f"way {b['swing']}, no internal break")
            past = b["leg"] == a["leg"] and a["past"]
            if past and (c[4] <= past if up else c[4] >= past):
                out.append("way turns by a wick only")
        if a["leg"] == b["leg"] and a["live"] and b["live"] and a["live"]["name"] != b["live"]["name"]:  # fmt: skip
            out.append(f"{a['live']['name']} becomes {b['live']['name']}")
        if a["leg"] == b["leg"] and a["turn"] is not None and 0 < (c[3] - a["turn"] if up else a["turn"] - c[2]) <= size / 4:  # fmt: skip
            out.append("close to ending the leg, and not")
        # the look-alikes that are decided by a hair (the critic, 25 Dec 2026: only the scripts had met them)
        side = 1 if up else -1
        if a["turn"] is not None and lo == a["turn"] * side:
            out.append("the end of the leg reached to the tick")
        if a["past"] is not None and hi == a["past"] * side:
            out.append("the last point reached to the tick, not past it")
        if a["leg"] != b["leg"] and a["live"] and hi > a["live"]["p"] * side:
            out.append("one candle past the point that ends its leg")
    return out


# ---- what he sees
def words(x):
    """The two prices that matter, for who listens."""
    up, v = x["leg"] == "up", x["live"]
    out = [f"The leg runs {x['leg']}. A {'low' if up else 'high'} at {x['turn']:.2f} ends it, then {v['name']} {v['p']:.2f} stands."]  # fmt: skip
    if x["past"] is not None:
        out.append(f"{'Over' if up else 'Under'} {x['past']:.2f} it is a {x['then']}: swing {x['leg']}.")  # fmt: skip
    return " ".join(out)


def draw(w, x, tf, last, step):
    """Both prices as dashed lines to the right, each with what happens there."""
    lines, unit = R.nexus_lines(w, tf)
    up, room, out = x["leg"] == "up", (6 if tf == "1d" else 18) * step, []
    for n, side, p, a, text in (
        (
            1,
            "down" if up else "up",
            x["turn"],
            x["at"]["turn"],
            f"{x['live']['name']} stands",
        ),  # fmt: skip
        (2, "up" if up else "down", x["past"], x["at"]["past"], x["then"]),
    ):
        if p is None:
            continue
        along = R.free_side(p, side, lines, unit)
        far = 0 if along or tf == "1d" else 9 * step
        along = along or ("above" if side == "up" else "below")
        for part, t1, t2, word in ((1, a, last + step, ""), (2, last + step + 3 * far, last + room + 3 * far, text)):  # fmt: skip
            d = G.made("path", [{"t": t1, "p": p}, {"t": t2, "p": p}], w["moment"], word, f"skill-swing{n}{part}", mark=True, seen=w["moment"])  # fmt: skip
            d["style"].update(width=2, color=R.BLUE, dash=1, **({"along": along} if word else {}))  # fmt: skip
            out.append(d)
    P.save_skill(w["id"], out)


def differs(told, name, price, forming):
    """What Nexus shows, held against the reading of the script."""
    ok = told.get("word") == name and abs(told.get("price", 1e9) - price) < 1e-6 and bool(told.get("forming")) == forming  # fmt: skip
    return [] if ok else [f"Nexus shows {told.get('word')} {told.get('price')}, it was {name} {price}"]  # fmt: skip


def tell(w, tf, turns, was, now, hour, off):
    """The points that came to stand, then the running point and the table's swing, each read back from the chart."""
    # wide again first: a hand may have moved the chart since the last step (26 Dec 2026)
    T.move(w, {**w, "tf": tf})
    bad, kind = [], "inner" if G.TF_MIN[tf] < 60 else "swing"
    P.save_skill(w["id"], [])
    for x in turns:
        high = x["name"] in ("HH", "High", "LH")
        line = f"A later candle's {'low is the lowest' if high else 'high is the highest'} of ten, so this {'high' if high else 'low'} stands. Nexus names it {{1.word}} {{1.price}}."  # fmt: skip
        bad += differs(T.seen(w, [{"on": kind, "t": x["t"], "how": True}], line)[0], x["name"], x["p"], False)  # fmt: skip
    if v := now["live"]:
        line = f"The leg {now['leg']} has made {{1.word}} {{1.price}} so far."
        bad += differs(T.seen(w, [{"on": kind}], line)[0], v["name"], v["p"], True)
    if was and was["swing"] != now["swing"]:
        T.seen(w, [{"on": "table", "tf": TABLE[tf], "col": "Swing"}], f"The swing turned {now['swing']}.")  # fmt: skip
    told = T.seen(w, [{"on": "table", "tf": TABLE[tf]}], f"The swing is {now['swing']}.")[0]  # fmt: skip
    if told.get("swing") != now["swing"]:
        bad.append(f"the table says swing {told.get('swing')}, it was {now['swing']}")
    if hour:
        solid, row = T.seen(w, [{"on": "swing"}, {"on": "table", "tf": "1H", "col": "Swing"}], f"The solid line is the 1H's: {{1.word}} {{1.price}}, its swing is {hour[2]}.")  # fmt: skip
        bad += differs(solid, hour[0], hour[1], True)
        if row.get("says") != hour[2]:
            bad.append(f"the table says 1H swing {row.get('says')}, it was {hour[2]}")
    if off:
        G.tell(w, f"I missed {off}.")
    return bad


# ---- the round
def done():
    try:
        with open(T.path(DONE), encoding="utf-8") as f:
            return [json.loads(x) for x in f]
    except FileNotFoundError:
        return []


def pick(day, tf, first, seen):
    """A moment on this day from first on (deal.py)."""
    step = G.TF_MIN[tf] * MIN
    span = {"5m": 150, "15m": 130, "1h": 110, "4h": 100, "1d": 60}[tf]
    cs = R.rows(day, tf, first, first + (span + AHEAD) * step)
    if len(cs) <= AHEAD + 1:
        return -(-first // step) * step
    ms = [c[0] + step for c in cs]
    read, free = readings(day, tf, ms)[1], ms[: len(ms) - AHEAD]
    held = []
    for i, m in enumerate(
        free
    ):  # what happens before the chart ends, at the second point that stands
        n = next((k for k in range(1, AHEAD) if len(stood(read[i + k], m, ms[i + k])) > 1), AHEAD - 1)  # fmt: skip
        held.append(happened(read[i : i + n + 1], cs[i + 1 : i + n + 1], m, ms[i + n]))
    return D.pick(free, held, {k for k, n in NEED.items() if seen.get(k, 0) < n})


def open_chart():
    T.planned("swing")
    r, seen = T.kept(CHART), D.counted(done())
    if r and not r.get("end"):
        print("The chart is still being played.")
    else:
        tf, same = D.next_tf(done(), TFS)
        day = (
            r["id"]
            if r and same
            else P.day("random", school=True, played={x["id"] for x in done()})["id"]
        )
        first = r["moment"] if r and same else B.start(B.one(day)) + 60 * MIN
        r = {"id": day, "tf": tf, "moment": pick(day, tf, first, seen), "stops": []}
    T.kept(CHART, r)
    day, tf, now = r["id"], r["tf"], r["moment"]
    w = {"id": day, "moment": now, "start": B.start(B.one(day))}
    P.save_skill(day, [])
    T.move(w, r)
    n = len(done()) + 1
    P.say(day, f"Chart {n}, {G.NAMES.get(tf, tf.upper())}. I read the swing: which leg runs, and what ends it.")  # fmt: skip
    cs = R.rows(day, tf, 0, now)[-69:]
    early = readings(day, tf, [cs[9][0]])[0][
        0
    ]  # the first nine are only there to find the end of a leg by
    print(f"Chart {n}, {tf}. Up to {R.stamp(cs[9][0])} Nexus had: " + ", ".join(f"{x['name']} {x['p']:g} ({R.stamp(x['t'])})" for x in early["turns"]) + f". The leg ran {early['leg']}, its {early['live']['name']} {early['live']['p']:g}, the swing {early['swing']}.")  # fmt: skip
    print("Candle (its open, UTC), high, low, close:")
    print(R.numbers(cs))
    if G.TF_MIN[tf] < 60:
        hours = [c[:5] for c in G.bars_at(w, "1h", 40)]
        was = readings(
            day, "1h", [hours[9][0]]
        )[
            0
        ][
            0
        ]  # the first nine are there to find the end of a leg by, never read from half a window
        print(f"The 1H up to {R.stamp(hours[9][0])}: " + ", ".join(f"{x['name']} {x['p']:g}" for x in was["turns"]) + f". Its leg ran {was['leg']}, its {was['live']['name']} {was['live']['p']:g}, the swing {was['swing']}. The 1H's, the last one open:")  # fmt: skip
        print(R.numbers(hours))


def say(file):
    r = T.kept(CHART)
    if not r or r.get("end"):
        raise SystemExit("No chart is open: open.")
    with open(file, encoding="utf-8") as f:
        said = json.load(f)
    if r["stops"] and r["stops"][-1]["moment"] == r["moment"]:
        said = r["stops"].pop()["said"]
        print("Answered before: the first answer stands.")
    day, tf, now = r["id"], r["tf"], r["moment"]
    step = G.TF_MIN[tf] * MIN
    lack = [k for k in ("stood", "leg", "live", "turn", "past", "swing", "last") if k not in said]  # fmt: skip
    if G.TF_MIN[tf] < 60 and "hour" not in said:
        lack.append("hour")
    if lack or said["last"] != R.stamp(R.rows(day, tf, now - 1000 * step, now)[-1][0]):
        # an answer sent back leaves its trace (the critic, 25 Dec 2026)
        r.setdefault("sent_back", []).append({"moment": now, "said": said})
        T.kept(CHART, r)
    if lack:
        raise SystemExit(f"Say it whole first: {', '.join(lack)}.")
    if said["last"] != (last := R.stamp(R.rows(day, tf, now - 1000 * step, now)[-1][0])):  # fmt: skip
        raise SystemExit(f"Read up to the newest candle first, {last}. The answer ends at {said['last']}.")  # fmt: skip
    begun = r.get("begun", now)
    cs = R.rows(day, tf, begun, now) if r["stops"] else []
    script, truth = readings(day, tf, [begun, *(c[0] + step for c in cs)])
    right, got = (want(x[-1], stood(x[-1], begun, now) if cs else []) for x in (truth, script))  # fmt: skip
    got["hour"], right["hour"] = hour_of(day, tf, now)
    said.setdefault("hour", None)
    off, off2 = judge(right, said, T.DIGITS * R.rows(day, tf, now - 1000 * step, now)[-1][4]), judge(right, got, 0)  # fmt: skip
    if script[-1]["turns"] != truth[-1]["turns"]:
        off2.append("an older point")
    one = {"moment": now, "said": said, "script": got, "truth": right, "eye_wrong": off, "script_wrong": off2, "happened": happened(truth, cs, begun, now) if cs else [], "chart_wrong": []}  # fmt: skip
    if r["stops"] and right["hour"] and right["hour"] != r["stops"][-1]["truth"].get("hour"):  # fmt: skip
        one["happened"].append("the 1H's swing moved")
    r["stops"].append(one)
    T.kept(CHART, r)  # the verdict is kept before anybody reads it
    print(f"Said: {'right' if not off else 'WRONG ' + ', '.join(f'{k} {said[k]}, it was {right[k]}' for k in off)}. Script: {'right' if not off2 else 'WRONG ' + str(off2)}.")  # fmt: skip
    print("Happened: " + (", ".join(one["happened"]) or "nothing yet"))
    stands = sum(len(s["truth"]["stood"]) for s in r["stops"])
    over = (right["stood"] and stands > 1) or len(r["stops"]) >= LONG
    ahead = [] if over else R.rows(day, tf, now, now + 60 * step)
    ahead = ahead[: stop_at(ahead, said["leg"], said["turn"], said["past"])]
    print("The chart is done." if over else f"Next {len(ahead)}:\n" + R.numbers(ahead), flush=True)  # fmt: skip
    w = {"id": day, "moment": now, "start": B.start(B.one(day))}
    missed = {"stood": "a point that stands", "leg": "the leg", "live": "the running point", "turn": "the price that ends the leg", "past": "the price that changes the name", "swing": "the swing", "hour": "the 1H's swing"}  # fmt: skip
    turns = [x for x in script[-1]["turns"] if begun <= x["made"] < now] if cs else []
    one["chart_wrong"] = tell(w, tf, turns, script[0] if cs else None, script[-1], got["hour"], " and ".join(missed[k] for k in off))  # fmt: skip
    if (
        hidden := T.hidden()
    ):  # what the page itself measured (25 Dec 2026: two charts were counted as clean by eye)
        r["fault"] = sorted({*(r.get("fault") or []), *hidden})
        print("DRAWING FAULT: " + ". ".join(hidden))
    print(f"Nexus on the chart: {one['chart_wrong'] or 'the same'}.", flush=True)
    if over:
        r["end"] = True
        T.kept(CHART, r)
        eye, scr, bad = (any(x[k] for x in r["stops"]) for k in ("eye_wrong", "script_wrong", "chart_wrong"))  # fmt: skip
        with open(T.path(DONE), "a", encoding="utf-8") as f:
            f.write(json.dumps({**r, "eye": not eye, "script": not scr, "chart": not bad}) + "\n")  # fmt: skip
        return
    G.light(w, [])
    draw(w, script[-1], tf, now - step, step)
    G.tell(w, words(script[-1]) + " I press play.")
    r["begun"], r["moment"] = now, ahead[-1][0] + step
    told, end = words(script[-1]), ahead[-1][0]
    for c, x in zip(ahead, readings(day, tf, [c[0] + step for c in ahead])[0], strict=True):  # fmt: skip
        then = {**w, "moment": c[0] + step}
        P.send_to(day, then["moment"], tf)
        G.shown(then)
        if (
            c[0] == end
        ):  # the script says nothing of the last candle before the answer (the critic, 25 Dec 2026: its prices stood on the page)
            P.save_skill(day, [])
            P.say(day, "I read it again before the script says it.")
            break
        draw(then, x, tf, c[0], step)
        if (new := words(x)) != told:
            told = new
            P.say(day, told)
        time.sleep(R.PACE)
    T.kept(CHART, r)


def fault(n, words):
    got = done()
    got[n - 1]["fault"] = sorted({*(got[n - 1].get("fault") or []), words})
    with open(T.path(DONE), "w", encoding="utf-8") as f:
        f.writelines(json.dumps(x) + "\n" for x in got)
    print(f"Chart {n}: {words}.")


def score(since=0):
    D.show(done()[since:], NEED)


if __name__ == "__main__":
    T.desk()
    do = sys.argv[1] if len(sys.argv) > 1 else ""
    if do == "open":
        open_chart()
    elif do == "say":
        say(sys.argv[2])
    elif do == "fault":
        fault(int(sys.argv[2]), " ".join(sys.argv[3:]))
    elif do == "score":
        score(int(sys.argv[2]) if len(sys.argv) > 2 else 0)
    else:
        raise SystemExit(__doc__)

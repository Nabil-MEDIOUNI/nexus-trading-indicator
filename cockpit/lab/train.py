"""The training: one concept at a time, by eye, by script and by the raw minutes (the trader, 24 Dec 2026: "read the chart with your own
eyes first and write your answer down. Only then let the script answer. Then check both against the raw candles").

  python cockpit/lab/train.py deal CONCEPT N      N charts never asked before, the first one on the desk
  python cockpit/lab/train.py look K              chart K of them, bare, it stands until the next is asked
  python cockpit/lab/train.py answer FILE         the answers by eye, a list in the order dealt. Then the script answers, the minutes judge both,
                                                  and each chart comes back with what was read lit on it
  python cockpit/lab/train.py again               the last charts read again by the script and shown, nothing graded
  python cockpit/lab/train.py score               the last 20 of each concept: by eye, by script, faults of the drawings
  python cockpit/lab/train.py fault N WORDS           a drawing fault seen on chart N of the last answers
  python cockpit/lab/train.py stress CONCEPT N    no chart: the script against the minutes at N random moments, hard ones first

Passed: 19 of the last 20 by eye, 19 by script, no drawing fault, all after the last change of a rule. The desk is a training desk
(NEXUS_JOURNAL_DIR), never his. No market and no date is ever said."""

import argparse
import json
import os
import random
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import playground as G  # noqa: E402

P, B, MIN = G.P, G.blind_days, G.MIN
EYE = 0.25  # how far a price by eye may be off, in average candles
TFS = ("5m", "15m", "1h", "4h", "1d")
FORM = {
    "candles": '{"side": "up|down|flat", "kind": "strength|shift up|shift down|indecision|flat", "past": "closed over|closed under|wick over|wick under|both wicks|inside", "word 1": "HH|LH|HL|LL|High|Low", "price 1": PRICE, ... "word 4", "price 4"}  the last four swing points of Nexus, the newest last. Only those on the screen. On 5m and 15m the dashed swings too: "dash 1": "HH|LH|HL|LL|High|Low", "dash price 1": PRICE, ...',
}


def bars(day, moment):
    w = {"id": day, "moment": moment}
    return {tf: [c[:5] for c in G.bars_at(w, tf, 1000)] for tf in TFS}


# ---- the raw minutes, read apart from the script: its own candles, its own words
def minutes(day, a, b):
    out, step = [], 3000 * MIN
    while a < b:
        out += B.candles(day, "1m", a, min(b, a + step) - 1, until=b)["candles"]
        a += step
    return out


def built(day, tf, moment, n):
    """The last n closed candles of a timeframe, put together minute by minute."""
    step = G.TF_MIN[tf] * MIN
    end = moment // step * step
    back = n + 1
    while True:
        box = {}
        for t, o, h, l, c, *_ in minutes(day, end - back * step, end):  # noqa: E741
            k = t - t % step
            if k not in box:
                box[k] = [k, o, h, l, c]
            else:
                x = box[k]
                box[k] = [k, x[1], max(x[2], h), min(x[3], l), c]
        if len(box) >= n or back > 3 * n + 50:
            return [box[k] for k in sorted(box)][-n:]
        back += n  # quiet stretches have no candle at all, so more time holds as many of them


def shape(o, h, l, c):  # noqa: E741
    if h == l:
        return "flat"
    share = {"strength": abs(c - o), "shift down": h - max(o, c), "shift up": min(o, c) - l}  # fmt: skip
    for word in ("strength", "shift up", "shift down"):
        if share[word] / (h - l) >= 0.5:
            return word
    return "indecision"


def swings(day, tf, moment):
    """The swing points of the second build (lab/concepts-check.js)."""
    ask = [{"tf": tf, "moment": moment, "bars": bars(day, moment)}]
    return json.loads(G.ask_node(ask, os.path.join("..", "lab", "concepts-check.js")))[
        0
    ]


def raw_candles(day, tf, moment):
    rows = built(day, tf, moment, 2)
    (_, _, ph, pl, _), (_, o, h, l, c) = rows[-2:]  # noqa: E741
    past = "inside"
    if h > ph:
        past = "wick over"
    if l < pl:
        past = "both wicks" if h > ph else "wick under"
    if c > ph:
        past = "closed over"
    if c < pl:
        past = "closed under"
    return {
        "side": "flat" if c == o else "up" if c > o else "down",
        "kind": shape(o, h, l, c),
        "past": past,
        **swings(day, tf, moment),
    }


RAW = {"candles": raw_candles}


# ---- what the reading looks like on the chart: the flashlight on each thing, and what the light has to say of it
def show_candles(tf, got):
    """Each step: what is lit, the words, and the numbers the chart itself must give back."""
    at = got["at"]
    last, before = ({"on": "candle", "t": at[k]} for k in ("last", "before"))
    side = {"up": "It closed up", "down": "It closed down", "flat": "It closed where it opened"}[got["side"]]  # fmt: skip
    yield [last], f"{G.NAMES.get(tf, tf.upper())}, the last closed candle. {side}, {{1.open}} to {{1.close}}.", {}  # fmt: skip
    part = {"strength": "body", "shift up": "lower wick", "shift down": "upper wick"}.get(got["kind"])  # fmt: skip
    kinds = {"strength": f"Strength {got['side']}: the body is half of it or more.", "shift up": "Pushed down and bought back: the lower wick is half of it or more.", "shift down": "Pushed up and sold back: the upper wick is half of it or more.", "indecision": "Indecision: no part is half of it, no side won.", "flat": "Flat: price did not move."}  # fmt: skip
    yield [{**last, "part": part} if part else last], kinds[got["kind"]], {}
    past = {"closed over": "It closed over the candle before", "closed under": "It closed under the candle before", "wick over": "Only its wick went over the candle before", "wick under": "Only its wick went under the candle before", "both wicks": "Its wicks went past both ends of the candle before", "inside": "It stayed inside the candle before"}  # fmt: skip
    yield [before, last], f"{past[got['past']]}, {{1.low}} to {{1.high}}.", {}
    points = [{"on": "swing", "t": t} for t in got["points"]]
    named = ", ".join(f"{{{k}.word}} {{{k}.price}}" for k in range(1, len(points) + 1))
    whose = (
        "1H swing" if tf in ("5m", "15m") else f"{G.NAMES.get(tf, tf.upper())} swing"
    )
    yield points, f"{whose}, as Nexus names it: {named}.", {k: {"word": got[f"word {k + 1}"], "price": got[f"price {k + 1}"]} for k in range(len(points))}  # fmt: skip
    inner = [{"on": "inner", "t": t} for t in got.get("inner", [])]
    if inner:
        turns = ", ".join(f"{{{k}.word}} {{{k}.price}}" for k in range(1, len(inner) + 1))  # fmt: skip
        yield inner, f"The dashed line is the {tf}'s own swing: {turns}.", {k: {"word": got[f"dash {k + 1}"], "price": got[f"dash price {k + 1}"]} for k in range(len(inner))}  # fmt: skip


SHOW = {"candles": show_candles}


# ---- the round
def path(name):
    return os.path.join(P._dir(), name)


def kept(name, new=None):
    if new is not None:
        with open(path(name), "w", encoding="utf-8") as f:
            json.dump(new, f)
        return new
    try:
        with open(path(name), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def rows():
    try:
        with open(path("trained.jsonl"), encoding="utf-8") as f:
            return [json.loads(line) for line in f]
    except FileNotFoundError:
        return []


def script(items):
    """The script's reading of each {concept, id, tf, moment}."""
    asks = []
    for s in items:
        asks.append({"concept": s["concept"], "tf": s["tf"], "moment": s["moment"], "bars": bars(s["id"], s["moment"])})  # fmt: skip
    return json.loads(G.ask_node(asks, os.path.join("..", "lab", "concepts.js")))


def wrong(truth, said, room=0.0):
    """The parts that are not right. room: how far a price may be off."""
    out = []
    for k, v in truth.items():
        x = said.get(k) if isinstance(said, dict) else None
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            if not isinstance(x, (int, float)) or abs(v - x) > room + 1e-9:
                out.append(k)
        elif x != v:
            out.append(k)
    # a point named that is not there is wrong too: a daily has as many as its 40 candles show
    more = said if isinstance(said, dict) else {}
    return out + [k for k in more if k.startswith(("word ", "price ", "dash ")) and k not in truth]  # fmt: skip


def average(day, tf, moment):
    return G.averages(G.bars_at({"id": day, "moment": moment}, tf, 200))[-1]


def desk():
    if not os.environ.get("NEXUS_JOURNAL_DIR"):
        raise SystemExit("Only on a training desk: set NEXUS_JOURNAL_DIR. Without it this is his chart.")  # fmt: skip


def deal(concept, n):
    if kept("round.json") and not kept("round.json").get("done"):
        raise SystemExit("The last charts wait for their answers: answer FILE.")
    rnd = random.SystemRandom()
    asked = {r["id"] for r in rows()}
    had = [r["tf"] for r in rows() if r["concept"] == concept]
    items = []
    for _ in range(n):
        tf = min(TFS, key=lambda x: (had.count(x), rnd.random()))
        had.append(tf)
        while True:
            day = P.day("random", school=True)["id"]
            if day not in asked:
                break
        asked.add(day)
        at = B.start(B.one(day)) + rnd.randrange(8 * 12, 22 * 12) * 5 * MIN
        items.append({"concept": concept, "id": day, "tf": tf, "moment": at})
    kept("round.json", {"items": items, "at": G.desk_clock.now_ms()})
    print(FORM[concept])
    for i, s in enumerate(items, 1):
        print(f"{i}. {s['tf']}, {G.clock(s['moment'], B.start(B.one(s['id'])))}")
    look(1)


def look(k):
    """Chart k of the round as it is, for the eye: nothing drawn, wide, and it stands until the next one is asked."""
    items = kept("round.json")["items"]
    s = items[k - 1]
    w = {"id": s["id"], "moment": s["moment"], "start": B.start(B.one(s["id"]))}
    G.P.save_skill(s["id"], [])
    move(w, s)
    G.tell(w, f"Chart {k} of {len(items)}. I read it by eye first.")


def move(w, s):
    # the words after the way there: a page that opens another day leaves out what was said before it
    P.send_to(s["id"], s["moment"], s["tf"], G.wide(w, s["tf"]) * G.TF_MIN[s["tf"]] * MIN)  # fmt: skip
    G.shown(w)


def seen(w, on, words, wait=20):
    """The light's answer. A page still on its way to the day has not answered yet: waited for, never taken for a wrong chart (24 Dec 2026)."""
    end = time.time() + wait
    while (told := G.light(w, on, words)) is None:
        if time.time() > end:
            raise SystemExit("No page of the training desk is open on this day, so nothing was checked.")  # fmt: skip
        time.sleep(0.5)
    return told


def show(items, stand):
    """Each chart again, the reading pointed at a step at a time. The chart's own numbers are held against the raw minutes."""
    for i, s in enumerate(items, 1):
        w = {"id": s["id"], "moment": s["moment"], "start": B.start(B.one(s["id"]))}
        G.P.save_skill(s["id"], [])
        move(w, s)
        off = []
        for on, words, must in SHOW[s["concept"]](s["tf"], s["script"]):
            told = seen(w, on, words)
            for n, facts in must.items():
                it = told[n] if n < len(told) else {}
                off += [f"{k} {it.get(k)}, it was {v}" for k, v in facts.items() if (abs(it.get(k, 1e9) - v) > 1e-6 if isinstance(v, float) else it.get(k) != v)]  # fmt: skip
        print(f"{i}. shown" + (f", WRONG on the chart: {'. '.join(off)}" if off else ""), flush=True)  # fmt: skip
        if off:
            fault(i, "the light: " + ". ".join(off))
        if i < len(items):  # the last one stays lit: he looks at it and says yes or no
            time.sleep(stand)
            G.light(w, [])


def answer(file, stand):
    r = kept("round.json")
    if not r or r.get("done"):
        raise SystemExit("Nothing waits for an answer: deal.")
    with open(file, encoding="utf-8") as f:
        said = json.load(f)
    items = r["items"]
    if len(said) != len(items):
        raise SystemExit(f"{len(items)} charts were dealt, {len(said)} answers came.")
    # the eye is written down before anything answers it
    kept("round.json", {**r, "eye": said})
    out = []
    for i, (s, eye, code) in enumerate(zip(items, said, script(items), strict=True), 1):
        truth, unit = (
            RAW[s["concept"]](s["id"], s["tf"], s["moment"]),
            average(s["id"], s["tf"], s["moment"]),
        )
        row = {**s, "at": G.desk_clock.now_ms(), "eye": eye, "script": code, "truth": truth, "unit": unit,
               "eye_wrong": wrong(truth, eye, EYE * unit), "script_wrong": wrong(truth, code)}  # fmt: skip
        out.append(row)
        print(f"{i}. {s['tf']}: eye {'right' if not row['eye_wrong'] else 'WRONG'}, script {'right' if not row['script_wrong'] else 'WRONG'}")  # fmt: skip
        for who, bad in (("eye", row["eye_wrong"]), ("script", row["script_wrong"])):
            for k in bad:
                print(f"     {who}: {k} {row[who].get(k)}, it was {truth.get(k)}")
    with open(path("trained.jsonl"), "a", encoding="utf-8") as f:
        f.writelines(json.dumps(x) + "\n" for x in out)
    kept("round.json", {"items": out, "done": True})
    show(out, stand)


def fault(n, words):
    """A fault of a drawing, written beside its chart."""
    s = kept("round.json")["items"][n - 1]
    all_ = rows()
    for x in all_:
        if x["id"] == s["id"] and x["concept"] == s["concept"]:
            x["fault"] = words
    with open(path("trained.jsonl"), "w", encoding="utf-8") as f:
        f.writelines(json.dumps(x) + "\n" for x in all_)


def score():
    got = rows()
    for c in dict.fromkeys(r["concept"] for r in got):
        l = [r for r in got if r["concept"] == c]  # noqa: E741
        last = l[-20:]
        eye, code = (sum(not r[k] for r in last) for k in ("eye_wrong", "script_wrong"))
        bad = sum(bool(r.get("fault")) for r in last)
        done = len(last) == 20 and eye >= 19 and code >= 19 and not bad
        print(f"{c}: {len(l)} charts. The last {len(last)}: eye {eye}, script {code}, drawing faults {bad}. {'PASSED' if done else 'Not passed.'}")  # fmt: skip


def hard(day):
    """The moments of a day where a candle is easy to get wrong: the opens of a day, a week, a 4H, and a minute beside them."""
    s = B.start(B.one(day))
    week = G.opened(s, 10080 * MIN)
    for t in (week, week + 7 * 1440 * MIN, s + 60 * MIN, s + 120 * MIN, s + 600 * MIN):
        yield from (t - MIN, t, t + MIN, t + 7 * MIN)


def stress(concept, n):
    """The script against the minutes, no chart. One value in each hundred is spoilt on purpose and must be found."""
    rnd = random.Random(7)
    days = [d for d in B.rows() if G.may_look(d)]
    rnd.shuffle(days)
    items = []
    for day in days:
        s = B.start(B.one(day))
        at = [*hard(day)][:: rnd.choice((1, 2, 3))] + [s + rnd.randrange(1440) * MIN for _ in range(6)]  # fmt: skip
        items += [{"concept": concept, "id": day, "tf": rnd.choice(TFS), "moment": t} for t in at]  # fmt: skip
        if len(items) >= n:
            break
    items, bad, spoilt, found = items[:n], 0, 0, 0
    t0 = time.monotonic()
    for i, (s, code) in enumerate(zip(items, script(items), strict=True)):
        truth = RAW[concept](s["id"], s["tf"], s["moment"])
        off = wrong(truth, code)
        if off:
            bad += 1
            if bad < 6:
                print(s["tf"], G.clock(s["moment"], B.start(B.one(s["id"]))), {k: (code.get(k), truth[k]) for k in off})  # fmt: skip
        if i % 10 == 0:
            k = rnd.choice(list(truth))
            v = truth[k]
            spoilt += 1
            found += wrong({**truth, k: v + 0.01 if isinstance(v, float) else "x"}, code) != off  # fmt: skip
    print(f"{concept}: {len(items)} moments, {bad} differ. {found} of {spoilt} spoilt ones found. {time.monotonic() - t0:.0f} s")  # fmt: skip
    return bad == 0 and found == spoilt


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)  # fmt: skip
    sub = a.add_subparsers(dest="do", required=True)
    p = sub.add_parser("deal")
    p.add_argument("concept", choices=FORM)
    p.add_argument("n", type=int)
    p = sub.add_parser("look")
    p.add_argument("k", type=int)
    p = sub.add_parser("answer")
    p.add_argument("file")
    p.add_argument("--stand", type=float, default=5)
    p = sub.add_parser("again")
    p.add_argument("--stand", type=float, default=5)
    sub.add_parser("score")
    p = sub.add_parser("fault")
    p.add_argument("n", type=int)
    p.add_argument("words")
    p = sub.add_parser("stress")
    p.add_argument("concept", choices=FORM)
    p.add_argument("n", type=int)
    a = a.parse_args(argv)
    desk()
    if a.do == "deal":
        deal(a.concept, a.n)
    elif a.do == "answer":
        answer(a.file, a.stand)
    elif a.do == "look":
        look(a.k)
    elif a.do == "again":
        items = kept("round.json")[
            "items"
        ]  # read again: a rule he corrected shows at once
        show([{**s, "script": x} for s, x in zip(items, script(items), strict=True)], a.stand)  # fmt: skip
    elif a.do == "fault":
        fault(a.n, a.words)
    elif a.do == "stress":
        sys.exit(0 if stress(a.concept, a.n) else 1)
    else:
        score()


if __name__ == "__main__":
    main()

"""How the played rounds (swings.py, levels.py) deal their charts and count them. The critic, 25 December 2026: twenty charts of four days are no
twenty tries, and an answer that stays the same proves nothing. So a day gives two charts, a chart starts where something still rare is
close two times of three and anywhere one time of three, the reader is never told which, and the score counts what happened live."""

import random
import time


def next_tf(got, cycle, day_charts=2):
    """The timeframe of the next chart, and whether it still belongs to the day of the last one."""
    n = len(got)
    same = 0
    for x in reversed(got):
        if x["id"] != got[-1]["id"]:
            break
        same += 1
    return cycle[n % len(cycle)], bool(got) and same < day_charts


def thin(got, tfs, of=20, least=2):
    """The timeframes the last charts hardly hold. The critic, 25 December 2026: twenty clean charts without a 1H and a 4H among them say nothing
    of those two."""
    last = [x["tf"] for x in got[-(of - 1) :]]
    return [x for x in tfs if last.count(x) < least]


def weekday(start):
    """0 for Monday, of a shown day's Berlin midnight."""
    return time.gmtime(start / 1000 + 43200).tm_wday


def rare_day(seen, deal, start, tries=4, spare=()):
    """A day of a weekday the charts hold least. seen: the starts of the days played so far. deal() gives a day, start(day) its midnight.
    spare: the days dealt before and never opened. They come first, and one passed over here is one of them the next time."""
    n = [sum(weekday(s) == w for s in seen) for w in range(5)]
    rare = lambda day: n[weekday(start(day))] <= sorted(n)[1]  # noqa: E731
    spare = random.SystemRandom().sample(list(spare), len(spare))
    for day in spare:
        if rare(day):
            return day
    if spare:
        return spare[0]
    for _ in range(tries):
        day = deal()
        if rare(day):
            break
    return day


def pick(free, held, lack, rnd=None):
    """One of the moments. held: what the stretch after each holds. lack: what was still seen too rarely."""
    rnd = rnd or random.SystemRandom()
    if rnd.random() < 1 / 3:
        return rnd.choice(free)
    best = {}
    for m, h in zip(free, held, strict=True):
        best.setdefault(len(lack & set(h)), []).append(m)
    return rnd.choice(best[max(best)])


def counted(got, key="happened"):
    out = {}
    for x in got:
        for s in x["stops"]:
            for k in s.get(key) or []:
                out[k] = out.get(k, 0) + 1
    return out


def show(got, need, of=20, tfs=(), seen=None):
    """The last charts, then what happened live. A stop where nothing happened stands apart: who only repeats the answer before is right there."""
    last = got[-of:]
    print(f"Charts: {len(got)} of {len({x['id'] for x in got})} days. The last {len(last)}: eye {sum(x['eye'] for x in last)}, script {sum(x['script'] for x in last)}, Nexus as said {sum(x['chart'] for x in last)}, drawing faults {sum(bool(x.get('fault')) for x in last)}.")  # fmt: skip
    if n := sum(
        bool(x.get("again")) for x in last
    ):  # the critic, 25 Dec 2026: such a day is counted apart
        print(f"Of these {n} on a day another concept had, turned over: eye {sum(x['eye'] for x in last if x.get('again'))}.")  # fmt: skip
    stops = [s for x in got for s in x["stops"]]
    live = [s for s in stops if s.get("happened")]
    print(f"Stops: {len(stops)}. Something happened at {len(live)}, read right at {sum(not s['eye_wrong'] for s in live)}. Nothing at {len(stops) - len(live)}, read right at {sum(not s['eye_wrong'] for s in stops if not s.get('happened'))}.")  # fmt: skip
    seen = seen or counted(got)
    lack = [k for k, n in need.items() if seen.get(k, 0) < n]
    for x in tfs:
        n = sum(g["tf"] == x for g in last)
        lack += [f"{x} charts among the last {of}"] if n < 2 else []
        print(f"  {x} among the last {len(last)}: {n} of 2")
    for k, n in need.items():
        print(f"  {k}: {seen.get(k, 0)} of {n}")
    for k in sorted(set(seen) - set(need)):
        print(f"  {k}: {seen[k]}")
    print("Still too rare: " + (", ".join(lack) or "nothing") + ".")

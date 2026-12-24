"""How the played rounds (swings.py, levels.py) deal their charts and count them. The critic, 25 December 2026: twenty charts of four days are no
twenty tries, and an answer that stays the same proves nothing. So a day gives two charts, a chart starts where something still rare is
close two times of three and anywhere one time of three, the reader is never told which, and the score counts what happened live."""

import random


def next_tf(got, cycle, day_charts=2):
    """The timeframe of the next chart, and whether it still belongs to the day of the last one."""
    n = len(got)
    same = 0
    for x in reversed(got):
        if x["id"] != got[-1]["id"]:
            break
        same += 1
    return cycle[n % len(cycle)], bool(got) and same < day_charts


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


def show(got, need, of=20):
    """The last charts, then what happened live. A stop where nothing happened stands apart: who only repeats the answer before is right there."""
    last = got[-of:]
    print(f"Charts: {len(got)} of {len({x['id'] for x in got})} days. The last {len(last)}: eye {sum(x['eye'] for x in last)}, script {sum(x['script'] for x in last)}, Nexus as said {sum(x['chart'] for x in last)}, drawing faults {sum(bool(x.get('fault')) for x in last)}.")  # fmt: skip
    stops = [s for x in got for s in x["stops"]]
    live = [s for s in stops if s.get("happened")]
    print(f"Stops: {len(stops)}. Something happened at {len(live)}, read right at {sum(not s['eye_wrong'] for s in live)}. Nothing at {len(stops) - len(live)}, read right at {sum(not s['eye_wrong'] for s in stops if not s.get('happened'))}.")  # fmt: skip
    seen = counted(got)
    lack = [k for k, n in need.items() if seen.get(k, 0) < n]
    for k, n in need.items():
        print(f"  {k}: {seen.get(k, 0)} of {n}")
    for k in sorted(set(seen) - set(need)):
        print(f"  {k}: {seen[k]}")
    print("Still too rare: " + (", ".join(lack) or "nothing") + ".")

"""The trades the trader showed, held against the reader after every change: python cockpit/lab/shown.py

Why (the trader, 24 Dec 2026): "without breaking anything you learned and verified". A long talk loses what was said early
(https://trychroma.com/research/context-rot, https://arxiv.org/abs/2505.06120), so what he taught is asked again from a file.
The key is his data: <data>/playground/key/shown.json, a row a trade: name, dir, t, order [entry, stop, target], bars, expect.
expect says how near the reader stands today: "same" (its order fills near his), or the words of what is still open. It exits 1
when a trade that was found is lost.

  shown.py add NAME ID DIR MOMENT ENTRY STOP TARGET EXPECT   a trade of a blind day, MOMENT in minutes from its 00:00"""

import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "server"))
import blind_days  # noqa: E402
import reader_count  # noqa: E402

KEY = os.path.join(HERE, "..", "data", "playground", "key", "shown.json")
MIN, H = 60000, 3600000


def rows():
    try:
        with open(KEY, encoding="utf-8") as f:
            return json.load(f)
    except OSError:
        return []


def save(all_rows):
    os.makedirs(os.path.dirname(KEY), exist_ok=True)
    with open(KEY + ".new", "w", encoding="utf-8") as f:
        json.dump(all_rows, f)
    os.replace(KEY + ".new", KEY)


def add(name, day, side, minute, entry, stop, target, expect):
    start = blind_days.start(blind_days.one(day))
    t = start + int(minute) * MIN
    until, bars = t + 4 * H, {}
    for tf, m in (("1w", 10080), ("1d", 1440), ("4h", 240), ("1h", 60), ("15m", 15), ("5m", 5)):  # fmt: skip
        ms = m * MIN
        got = blind_days.candles(day, tf, t - 1000 * ms, until, until=until)["candles"]
        bars[tf] = [c[:5] for c in got if c[0] + ms <= until]
    row = {"name": name, "dir": 1 if side == "long" else -1, "t": t, "order": [float(entry), float(stop), float(target)], "bars": bars, "expect": expect}  # fmt: skip
    save([r for r in rows() if r["name"] != name] + [row])


def found(row, story):
    """The reader's order is his: the same side, and an entry within a quarter of his own risk of his."""
    o, (entry, stop, _) = story["order"], row["order"]
    return bool(o) and abs(o["entry"] - entry) <= 0.25 * abs(entry - stop)


def main():
    key = rows()
    if not key:
        raise SystemExit("No key on this computer.")
    out = subprocess.run([reader_count.node_path.node(), os.path.join(HERE, "shown.js")], input=json.dumps(key), capture_output=True, text=True, check=True, creationflags=reader_count.no_window.flags(0)).stdout  # fmt: skip
    lost = []
    for row, line in zip(key, out.splitlines(), strict=True):
        stories = json.loads(line)["stories"]
        same = [x for x in stories if found(row, x)]
        print(f"{'FOUND' if same else 'not found':9} {row['name']}: his {row['order']}. Known until now: {row['expect']}")  # fmt: skip
        for x in same or stories:
            o = x["order"]
            says = f"{o['entry']:.3f} / {o['stop']:.3f} / {o['target']:.3f}, {o['r']:.2f}R at the {o['at']}{' with ' + ' and '.join(o['with']) if o['with'] else ''}" if o else x["why"]  # fmt: skip
            print(f"    {x['tf']} {(x['t'] - row['t']) // MIN:+d} min, turn {x['v']}, line {x['line']:.3f}, taken {x['taken'] or 'nothing'}, missing {x['missing'] or 'nothing'}, {len(x['good'])} of 3: {says}")  # fmt: skip
        if row["expect"] == "same" and not same:
            lost.append(row["name"])
    if lost:
        print("LOST:", ", ".join(lost))
        sys.exit(1)


if __name__ == "__main__":
    add(*sys.argv[2:]) if sys.argv[1:2] == ["add"] else main()

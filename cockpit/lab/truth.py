"""The script's words held against Nexus on random Study weeks of the trader's 7 markets (lab/truth.js says what is asked).

python cockpit/lab/truth.py [WEEKS] [SEED]     WEEKS a market, 8 without one. It prints each difference and the count"""

import collections
import concurrent.futures
import json
import os
import random
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import reader_count  # noqa: E402


def market(coin, weeks):
    run = subprocess.run(
        [reader_count.node_path.node(), os.path.join(HERE, "truth.js"), coin],
        input=json.dumps(weeks), capture_output=True, text=True, check=True, creationflags=reader_count.no_window.flags(0),
    )  # fmt: skip
    return [json.loads(line) for line in run.stdout.splitlines()]


def main():
    many = int(sys.argv[1]) if len(sys.argv) > 1 else 8
    rnd = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
    asked = {c: rnd.sample(list(reader_count.study_weeks()), many) for c in reader_count.COINS}  # fmt: skip
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        rows = [r for got in pool.map(market, asked, asked.values()) for r in got]
    total = {k: sum(r[k] for r in rows) for k in ("turns", "named", "orders", "apart")}
    wrong = collections.Counter(x["what"] for r in rows for x in r["wrong"])
    print(f"{len(rows)} weeks, {total['turns']} turns, {total['orders']} orders. Nexus wrote a CHoCH or BOS at {total['named']} of them, {total['apart']} at another level than the script's line.")  # fmt: skip
    print(f"Wrong: {sum(wrong.values())} {dict(wrong)}")
    for r in rows:
        for x in r["wrong"][:2]:
            print(" ", r["coin"], r["week"], json.dumps(x)[:300])


if __name__ == "__main__":
    main()

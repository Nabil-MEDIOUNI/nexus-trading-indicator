"""The order blocks of reviews_eyes are the engine's (engine/order-blocks.js findOrderBlocks and annotate): the same zones on
the same candles, on saved real candles and on random ones. Run with: npm run test:server"""

import json
import os
import random
import subprocess
import unittest

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import reviews_eyes as E

HERE = os.path.dirname(os.path.abspath(__file__))
ENGINE = os.path.join(HERE, "..", "engine", "order-blocks.js").replace("\\", "/")
JS = """
const OB = require(process.argv[1]);
let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
  const { bars, ms } = JSON.parse(s);
  const b = bars.map((x) => ({ time: x[0], open: x[1], high: x[2], low: x[3], close: x[4] }));
  const z = OB.annotate(OB.findOrderBlocks(b, ms), b, ms);
  console.log(JSON.stringify(z.map((x) => [x.dir, x.lo, x.hi, b[x.firstIdx].time, x.formedTime, x.closedThroughTime])));
});
"""


def engine(bars, ms):
    r = subprocess.run(
        ["node", "-e", JS, ENGINE],
        input=json.dumps({"bars": bars, "ms": ms}),
        capture_output=True,
        text=True,
        check=True,
    )
    return [tuple(x) for x in json.loads(r.stdout)]


def mine(bars, ms):
    return [
        (z["dir"], z["lo"], z["hi"], z["start"], z["known"], z["closedAt"])
        for z in E.order_blocks(bars, ms)
    ]


class OrderBlocks(unittest.TestCase):
    def test_the_same_zones_as_the_engine_on_random_candles(self):
        rnd = random.Random(7)
        for run in range(5):
            p, bars = 100.0, []
            for k in range(400):
                o = p
                c = o * (1 + rnd.gauss(0, 0.004) * (3 if rnd.random() < 0.1 else 1))
                bars.append(
                    [
                        k * 300000,
                        round(o, 4),
                        round(max(o, c) * (1 + abs(rnd.gauss(0, 0.001))), 4),
                        round(min(o, c) * (1 - abs(rnd.gauss(0, 0.001))), 4),
                        round(c, 4),
                    ]
                )
                p = c
            got, want = mine(bars, 300000), engine(bars, 300000)
            self.assertGreater(len(want), 5)
            self.assertEqual(got, want, f"run {run}")

    def test_flat_candles_and_a_doji_make_no_zone(self):
        bars = [[k * 60000, 1.0, 1.0, 1.0, 1.0] for k in range(30)]
        self.assertEqual(mine(bars, 60000), engine(bars, 60000))
        self.assertEqual(mine(bars, 60000), [])
        self.assertEqual(E.order_blocks([], 60000), [])


if __name__ == "__main__":
    unittest.main()

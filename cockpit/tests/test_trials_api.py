"""The Trials page's routes (server/trials_api.py): a Blind Trial's folder read as the runner wrote it, his answers saved
through the runner itself (tools/trial.js answer), the paths only once he answered, never a date in them, the trades in
date order and the Check's only once the Check ran. Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import json
import os
import shutil
import subprocess
import tempfile

import trials_api

TOOL = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "tools", "trial.js"
)
CARD = {
    "name": "The marker",
    "said": "Buy when the Asia low is taken in London.",
    "why": "The stops under the Asia low are taken.",
    "setup": {
        "side": "long",
        "bind": {"windows": ["London"], "weekdays": [1, 2, 3, 4, 5]},
        "steps": [
            {
                "checks": [
                    {
                        "ref": {
                            "tf": "5m",
                            "fact": "taken",
                            "where": {"key": "Asia", "side": "low"},
                        },
                        "exists": True,
                    }
                ]
            }
        ],
        "entry": {"at": "close"},
        "stop": {"ref": {"fact": "price"}, "pct": -0.3},
        "target": {"r": 2},
        "cancel": [],
    },
}
BAR = {
    "rules": {
        "oneAtATime": True,
        "dayStopR": 1,
        "maxDay": 5,
        "maxSide": 3,
        "hours": {"from": "08:00", "to": "22:00"},
    }
}


def trade(t, r):
    return {
        "coin": "BTC",
        "side": "long",
        "formed": t,
        "filled": t,
        "entry": 100,
        "stop": 99,
        "target": 102,
        "exit": "target" if r > 0 else "stop",
        "R": r,
        "at": t + 60000,
    }


class TrialsRoutes(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.dir = tempfile.mkdtemp(prefix="nexus-trials-")
        self.was = os.environ.get("NEXUS_TRIALS_DIR")
        os.environ["NEXUS_TRIALS_DIR"] = self.dir
        for name, body in (("card.json", CARD), ("bar.json", BAR)):
            with open(os.path.join(self.dir, name), "w", encoding="utf8") as f:
                json.dump(body, f)
        self.node("new", "m1", os.path.join(self.dir, "card.json"))
        self.node("bar", "m1", os.path.join(self.dir, "bar.json"))
        self.t = os.path.join(self.dir, "m1")
        self.put(
            "examples.json",
            {
                "list": [
                    {"n": 1, "coin": "BTC", "t": 1767690000000, "kind": "clear"},
                    {"n": 2, "coin": "ETH", "t": 1767776400000, "kind": "hard"},
                ]
            },
        )

    def tearDown(self):
        if self.was is None:
            os.environ.pop("NEXUS_TRIALS_DIR", None)
        else:
            os.environ["NEXUS_TRIALS_DIR"] = self.was
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_an_example_is_blind_and_cut_on_the_desk(self):
        import blind_helper

        week = 7 * 86400000
        blind_helper.day(
            "BTC",
            "2026-01-06",
            "abcdef0001",
            shift=-1200 * week,
            cut=1767690000000,
            key="trial:m1:1",
        )
        status, body = self.api.call("GET", "/api/trials/m1")
        self.assertEqual(status, 200)
        one, two = body["examples"]
        self.assertEqual(sorted(one), ["href", "kind", "n", "t"])
        self.assertEqual(one["t"], 1767690000000 - 1200 * week)
        self.assertRegex(
            one["href"],
            r"^/chart/BLIND/5m\?at=\S+Z&from=\S+Z&cut=\S+Z&b=abcdef0001&trial=m1&n=1$",
        )
        self.assertNotIn("2026", one["href"])
        # no history here: the second has no address, and still names nothing
        self.assertEqual(two, {"n": 2, "kind": "hard", "t": None, "href": None})

    def node(self, *args):
        r = subprocess.run(
            ["node", "--no-warnings", TOOL, *args],
            capture_output=True,
            text=True,
            env={**os.environ},
        )
        self.assertEqual(r.returncode, 0, r.stderr)

    def put(self, name, body):
        with open(os.path.join(self.t, name), "w", encoding="utf8") as f:
            json.dump(body, f)

    def test_the_list_and_one_trial_as_the_runner_wrote_them(self):
        status, got = self.api.call("GET", "/api/trials")
        self.assertEqual(status, 200)
        self.assertEqual(
            [(t["id"], t["step"], t["state"]) for t in got["trials"]],
            [("m1", "examples", "waiting")],
        )
        status, got = self.api.call("GET", "/api/trials/m1")
        self.assertEqual(status, 200)
        self.assertEqual(got["card"]["said"], CARD["said"])
        self.assertTrue(
            got["readBack"].startswith("Step 1") or len(got["readBack"]) > 20,
            got["readBack"],
        )
        self.assertEqual(len(got["bar"]["hash"]), 64)
        self.assertEqual([s["step"] for s in got["steps"]], list(trials_api.STEPS))
        self.assertEqual(got["steps"][3]["state"], "not run")
        self.assertEqual(self.api.call("GET", "/api/trials/nope")[0], 404)
        self.assertEqual(self.api.call("GET", "/api/trials/Bad%20Name")[0], 400)

    def test_an_answer_goes_through_the_runner_and_the_paths_wait_for_it(self):
        self.assertEqual(self.api.call("GET", "/api/trials/m1/paths?n=1")[0], 409)
        status, got = self.api.call(
            "POST",
            "/api/trials/m1/answer",
            {"n": 1, "answer": "yes", "why": "The low was taken at the open."},
        )
        self.assertEqual(status, 200, got)
        self.assertEqual((got["answer"], got["answered"], got["of"]), ("yes", 1, 2))
        with open(os.path.join(self.t, "answers.json"), encoding="utf8") as f:
            self.assertEqual(json.load(f)["1"]["why"], "The low was taken at the open.")
        self.assertEqual(
            self.api.call("GET", "/api/trials/m1/paths?n=1")[1],
            {"n": 1, "ready": False},
        )
        fan = [
            {
                "i": 0,
                "n": 40,
                "p10": -0.5,
                "p25": -0.2,
                "p50": 0.0,
                "p75": 0.3,
                "p90": 0.6,
            }
        ]
        self.put(
            "paths.json",
            {
                "yardstick": "Asia range",
                "examples": {
                    "1": {
                        "mine": {"cases": 40, "days": 30, "fan": fan},
                        "random": {"cases": 40, "days": 30, "fan": fan},
                    }
                },
            },
        )
        status, got = self.api.call("GET", "/api/trials/m1/paths?n=1")
        self.assertEqual((status, got["mine"]["cases"], got["ready"]), (200, 40, True))
        self.assertNotIn(
            "t", json.dumps(got["mine"]["fan"][0]).replace('"p', "")
        )  # no moment in a fan
        # refused by the runner's walls, said plainly
        status, got = self.api.call(
            "POST", "/api/trials/m1/answer", {"n": 9, "answer": "yes"}
        )
        self.assertEqual(
            (status, got["code"] if "code" in got else got.get("error")),
            (409, "refused"),
        )
        self.assertEqual(
            self.api.call("POST", "/api/trials/m1/answer", {"n": 1, "answer": "maybe"})[
                0
            ],
            400,
        )
        self.assertEqual(
            self.api.call("POST", "/api/trials/m1/answer", {"n": "1", "answer": "yes"})[
                0
            ],
            400,
        )

    def test_the_trades_keep_their_date_order_and_the_check_shows_once_it_ran(self):
        t0 = 1767690000000
        rows = [trade(t0, 2.0), trade(t0 + 3600000, -1.0), trade(t0 + 7200000, 2.0)]
        self.put("count.json", {"passed": True, "windows": 3, "reasons": []})
        self.put(
            "study.json",
            {"passed": True, "trades": 3, "R": 1.0, "list": rows, "reasons": []},
        )
        status, got = self.api.call("GET", "/api/trials/m1")
        self.assertEqual(
            [t["formed"] for t in got["trades"]["study"]], [r["formed"] for r in rows]
        )
        self.assertNotIn("check", got["trades"])
        self.assertNotIn("list", got["study"])
        self.put(
            "check.json",
            {
                "passed": False,
                "trades": 0,
                "list": [],
                "reasons": ["No trade on the Check weeks. Nothing to judge."],
            },
        )
        status, got = self.api.call("GET", "/api/trials/m1")
        self.assertEqual(got["trades"]["check"], [])
        self.assertEqual(got["steps"][5]["state"], "failed")

    def test_a_page_of_another_site_is_refused(self):
        import urllib.request

        req = urllib.request.Request(
            self.api.base + "/api/trials", headers={"Origin": "http://evil.example"}
        )
        try:
            urllib.request.urlopen(req, timeout=10)
            code = 200
        except urllib.error.HTTPError as e:
            with e:
                code = e.code
        self.assertEqual(code, 403)

    def test_the_pages_answer_with_the_app(self):
        for p in ("/trials", "/trials/m1"):
            status, body = self.api.call("GET", p)
            self.assertEqual(status, 200, p)

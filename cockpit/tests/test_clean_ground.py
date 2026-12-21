"""The ground is clear (the old plan (git 118643b9^), phase 1): the four levels and the rules written as code are gone, no
file that is kept still names them, and what the new design builds on is still there and still answers.

Run with: npm run test:server"""

import os
import re
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_courses as TC
import test_simulator_positions as TP

COCKPIT = os.path.normpath(os.path.join(os.path.dirname(__file__), ".."))

# the files of the levels and of the generated rules
GONE = [
    "server/simulator_path.py",
    "server/system_rules.py",
    "tools/rule-run.js",
    "tools/rule-child.js",
    "tools/rule-host.js",
    "tools/rule-lock.js",
    "tests/test_simulator_path.py",
    "tests/test_system_rules.py",
    "tests/rule-run.test.js",
    "e2e/simulator-path.spec.js",
]
# what the design keeps and builds on
KEPT = [
    "server/simulator_courses.py",
    "server/simulator_rounds.py",
    "server/simulator_blind.py",
    "server/simulator_talk.py",
    "server/simulator_events.py",
    "server/position_result.py",
    "server/trader_book.py",
    "server/reviews_api.py",
    "server/reviews_store.py",
    "tools/rule-kit.js",
    "tools/fact-catalogue.js",
    "tools/detect-live.js",
    "web/simulator-view.js",
    "web/simulator-day.js",
    "web/reviews-trade.js",
    "web/reviews-story.js",
    "web/chart-view.js",
]
# names of the removed parts: none may be left in a file that is kept
NAMES = [
    r"simulator_path",
    r"system_rules",
    r"rule-run",
    r"rule-child",
    r"rule-host",
    r"rule-lock",
    r"/setups/draft",
    r"/reasons/read",
    r"/graduate\b",
    r"/rules/",
    r"can_graduate",
    r"trade\.explained",
    r"trade\.checked",
    r"setup\.written",
    r"setup\.retired",
    r"course\.reopened",
    r"simulator-path",
    r"seed-rising",
    r"/reasons\b",
    r"/checks\b",
    r"setup-needed",
    r"reasons_prompt",
    r"setups_prompt",
    r"After graduation",
    r"NEXUS_SYSTEMS_DIR",
    r"\bsd-why\b(?!s)",  # the removed sd-why, never sd-whys (his whys of a position, Update 1)
    r"\bsim-rule",
    r"\bsim-setup",
    r"rule module",
]
# the levels in words. "level" alone is also a price level and a fib level, so only the Simulator's phrases
LEVELS = [
    r"\b[Ll]evel [1-4]\b",
    r"\blast level\b",
    r"\bits levels\b",
    r"\bevery level\b",
    r"\bLevel \$\{",
    r"the levels of before",
]
SPEAKS = (
    "simulator",
    "system",
    "settings-view",
    "main.js",
    "index.html",
    "speed.spec",
    "style-screens",
    "fake-claude",
)
# routes of the levels and of the rules: each must be unknown to the server now
DEAD_ROUTES = [
    ("GET", "/api/v1/courses/{cid}/path"),
    ("GET", "/api/v1/courses/{cid}/setups"),
    ("POST", "/api/v1/courses/{cid}/setups/draft"),
    ("POST", "/api/v1/courses/{cid}/graduate"),
    ("POST", "/api/v1/courses/{cid}/setups"),
    ("POST", "/api/v1/courses/{cid}/setups/sabcd1234/retire"),
]
# asked of a day that is there
DEAD_DAY_ROUTES = [
    ("POST", "/api/v1/courses/{cid}/rounds/{rid}/reasons"),
    ("POST", "/api/v1/courses/{cid}/rounds/{rid}/checks"),
]
# asked of a simulation that is a system: the old build answered them only there
DEAD_SYSTEM_ROUTES = [
    ("GET", "/api/v1/systems/{cid}/rules"),
    ("GET", "/api/v1/systems/{cid}/backtest"),
]


def files(folder, ends):
    for root, _, names in os.walk(os.path.join(COCKPIT, folder)):
        if "node_modules" in root or "__pycache__" in root or ".tmp" in root:
            continue
        for n in names:
            if n.endswith(ends):
                yield os.path.join(root, n)


class CleanGround(TC.CoursesBase):
    def test_the_levels_and_the_generated_rules_are_gone(self):
        left = [f for f in GONE if os.path.exists(os.path.join(COCKPIT, f))]
        self.assertEqual(left, [], "these files belong to what was removed")

    def test_what_the_design_builds_on_is_still_there(self):
        missing = [f for f in KEPT if not os.path.exists(os.path.join(COCKPIT, f))]
        self.assertEqual(missing, [])

    def test_no_kept_file_names_a_removed_part(self):
        found = []
        me = os.path.abspath(__file__)
        for folder, ends in (
            ("server", ".py"),
            ("tools", (".js", ".py")),
            ("web", (".js", ".html", ".css")),
            ("tests", (".py", ".js")),
            ("e2e", (".js", ".py")),
        ):
            for path in files(folder, ends):
                if os.path.abspath(path) == me:
                    continue
                with open(path, encoding="utf-8", errors="replace") as f:
                    text = f.read()
                # a level is also a price level and a fib level in the chart's and the Reviews' files: the levels in
                # words are looked for where the Simulator is spoken of
                base = os.path.basename(path)
                mine = any(k in base for k in SPEAKS)
                for name in NAMES + (LEVELS if mine else []):
                    m = re.search(name, text)
                    if m:
                        line = text.count(chr(10), 0, m.start()) + 1
                        found.append(
                            f"{os.path.relpath(path, COCKPIT)}:{line} {m.group(0)}"
                        )
        self.assertEqual(found, [], "a kept file still names a removed part")

    def test_the_first_page_is_served_with_every_script_and_stylesheet_it_names(self):
        import urllib.request

        with urllib.request.urlopen(self.api.base + "/", timeout=15) as res:
            self.assertEqual(res.status, 200)
            html = res.read().decode("utf-8")
        named = re.findall(r'<script[^>]+src="/?([^"?]+)', html) + re.findall(
            r'<link[^>]+rel="stylesheet"[^>]+href="/?([^"?]+)', html
        )
        self.assertGreater(len(named), 20, "the page names its scripts")
        missing = [
            n
            for n in named
            if "//" not in n
            and n
            != "desk.js"  # made by the server (desk_mode.py), tested in test_desk_mode.py
            and not os.path.isfile(os.path.join(COCKPIT, "web", n))
            and not os.path.isfile(
                os.path.join(COCKPIT, n)
            )  # the engine's files are served from their own folder
        ]
        self.assertEqual(missing, [], "the page names a file that is not there")

    def test_the_removed_routes_are_unknown_and_the_kept_ones_answer(self):
        c = self.create("Clean ground")[0]
        for method, route in DEAD_ROUTES:
            url = route.replace("{cid}", c["id"])
            st, _, _ = self.req(method, url, {} if method == "POST" else None, key="k")
            self.assertIn(st, (404, 405), f"{method} {route}")
        st, _, body = self.req("GET", "/api/v1/courses")
        self.assertEqual(st, 200)
        self.assertEqual([x["name"] for x in body["courses"]], ["Clean ground"])
        st, _, one = self.req("GET", f"/api/v1/courses/{c['id']}")
        self.assertEqual((st, one["status"]), (200, "locked"))


class StillPlays(TP.DayBase):
    """With the made up days the day tests use: a blind day opens, and a system is still a system."""

    def test_a_blind_day_still_opens_and_a_system_is_still_a_system(self):
        c = self.create("Still plays")[0]
        day = self.deal_one(c)
        self.assertNotIn("coin", day, "the market stays hidden")
        for method, route in DEAD_DAY_ROUTES:
            url = route.replace("{cid}", c["id"]).replace("{rid}", day["id"])
            self.assertIn(self.req(method, url, {}, key="k")[0], (404, 405), route)
        # a system is a simulation whose log holds its graduation, as the browser tests seed theirs
        import simulator_courses as C

        C._write(c["id"], "made-a-system", "course.graduated", {})
        st, _, got = self.req("GET", f"/api/v1/systems/{c['id']}")
        self.assertEqual((st, got["status"]), (200, "graduated"))
        for method, route in DEAD_SYSTEM_ROUTES:
            st, _, _ = self.req(method, route.replace("{cid}", c["id"]))
            self.assertEqual(st, 404, f"{method} {route}")


class FromBefore(TP.DayBase):
    """A simulation an earlier build made: its log holds the level events this code no longer knows. It still opens, it
    is read only, it says it is from before, and nothing of its file is lost."""

    def old_log(self, c, r):
        import json

        import simulator_courses as C

        path = os.path.join(C.ROOT, c["id"], "events.jsonl")
        with open(path, encoding="utf-8") as f:
            n = len(f.read().splitlines())
        old = [
            (
                "setup.written",
                {"id": "sabcd1234", "name": "A", "parts": {}, "trades": []},
            ),
            (
                "trade.checked",
                {
                    "round": r["id"],
                    "at": r["moment"],
                    "setup": "sabcd1234",
                    "follows": True,
                    "note": "",
                    "by": "him",
                },
            ),
        ]
        with open(path, "a", encoding="utf-8", newline="\n") as f:
            for i, (t, d) in enumerate(old):
                k = n + 1 + i
                f.write(
                    json.dumps(
                        {
                            "n": k,
                            "id": f"e{k}_old00000",
                            "type": t,
                            "v": 1,
                            "at": 1700000000000 + k,
                            "berlin": "2026-11-20T12:00:00+01:00",
                            "key": f"old-{k}",
                            "data": d,
                        }
                    )
                    + "\n"
                )
        with open(path, encoding="utf-8") as f:
            return path, f.read()

    def test_it_opens_read_only_says_so_and_keeps_its_file(self):
        c = self.create("Made before")[0]
        r = self.deal_one(c)
        # a position placed and the day moved to its end with no result written: the state a stopped server leaves
        self.assertEqual(self.place(c, r, "p0")[0], 201)
        import simulator_courses as C

        C._write(
            c["id"], "to-the-end", "round.moved", {"round": r["id"], "to": r["end"]}
        )
        path, text = self.old_log(c, r)
        st, _, one = self.req("GET", f"/api/v1/courses/{c['id']}")
        self.assertEqual((st, one["status"]), (200, "before"))
        st, _, body = self.req("GET", "/api/v1/courses")
        self.assertEqual(
            [(x["name"], x["status"], x["rounds"]) for x in body["courses"]],
            [("Made before", "before", 1)],
        )
        st, _, day = self.req("GET", f"/api/v1/courses/{c['id']}/rounds/{r['id']}")
        self.assertEqual(st, 200, "its days are still read")
        # every write is refused, in plain words
        st, _, body = self.req(
            "POST", f"/api/v1/courses/{c['id']}/rounds", {"kind": "blind"}, key="d2"
        )
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (409, "course-not-locked")
        )
        st, _, body = self.place(c, r, "p1")
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (409, "course-not-locked")
        )
        st, _, body = self.move(c, r, r["end"], "m9")
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (409, "course-not-locked")
        )
        st, _, body = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/archive",
            key="a1",
            match=f'"{one["version"]}"',
        )
        # no dead end (the old plan (git 118643b9^), phase 10): it can be archived, and its earlier log stays as it was
        self.assertEqual((st, body["status"]), (200, "archived"), body)
        with open(path, encoding="utf-8") as f:
            self.assertTrue(
                f.read().startswith(text), "not a byte of its earlier log changed"
            )

    def test_a_system_from_before_is_from_before_too(self):
        import simulator_courses as C

        c = self.create("A system of before")[0]
        r = self.deal_one(c)
        C._write(c["id"], "made-a-system", "course.graduated", {})
        self.old_log(c, r)
        st, _, one = self.req("GET", f"/api/v1/courses/{c['id']}")
        self.assertEqual((st, one["status"]), (200, "before"))
        self.assertEqual(self.req("GET", f"/api/v1/systems/{c['id']}")[0], 404)

    def test_a_broken_line_that_only_quotes_the_words_is_not_from_before(self):
        import simulator_courses as C

        c = self.create("Quoted")[0]
        path = os.path.join(C.ROOT, c["id"], "events.jsonl")
        with open(path, "a", encoding="utf-8", newline=chr(10)) as f:
            f.write(
                '{"n": 2, "type": "round.moved", "v": "an event type this code does not know", "data": {}}'
                + chr(10)
            )
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{c['id']}")[2]["status"], "locked"
        )

    def test_a_simulation_of_today_is_not_from_before(self):
        c = self.create("Made today")[0]
        self.deal_one(c)
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{c['id']}")[2]["status"], "locked"
        )


if __name__ == "__main__":
    unittest.main()

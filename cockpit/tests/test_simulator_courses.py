"""The Simulator's courses API (/api/v1/courses, cockpit/server/simulator_courses.py, docs/simulator.md).

A course is made ready to play in one request, archived, never deleted. Every write carries an Idempotency-Key. A change
from a tab that has not seen the latest version is refused (If-Match). Every refusal answers in one shape, RFC 9457 problem
details. Run with: npm run test:server"""

import json
import os
import shutil
import threading
import time
import urllib.error
import urllib.request

import test_server as base

import simulator_courses as C
import simulator_events as E
import simulator_rounds as S

PROBLEM = "application/problem+json"


class CoursesBase(base.ServerCase):
    """The helpers: a request with its headers, a new course, a problem checked. No test of its own. A round's times are
    shown at their true values here (no shift), so a test of the play, the path or the talk reads the times it wrote.
    test_simulator_times.py holds every route to the shift (SHIFTED)."""

    SHIFTED = False
    DAY_FROM = 7

    def setUp(self):
        super().setUp()
        self._shift_saved = S.shift_of
        # the tests written before the day became the whole Berlin day keep the day from 07:00, the setting a simulation
        # made before has. test_simulator_plan.py plays the day from 00:00
        self._day_from_saved, C.DAY_FROM = C.DAY_FROM, self.DAY_FROM
        if not self.SHIFTED:
            S.shift_of = lambda cid, rid, date: 0
        shutil.rmtree(
            C.ROOT, ignore_errors=True
        )  # each test starts with no course (the base clears files only)
        E._STATE.clear()
        C._FOLD.clear()

    def tearDown(self):
        S.shift_of = self._shift_saved
        C.DAY_FROM = self._day_from_saved
        super().tearDown()

    def req(self, method, path, body=None, key=None, match=None, raw=None):
        h = {"Content-Type": "application/json"}
        if key:
            h["Idempotency-Key"] = key
        if match:
            h["If-Match"] = match
        data = (
            raw
            if raw is not None
            else (json.dumps(body).encode() if body is not None else None)
        )
        r = urllib.request.Request(
            self.api.base + path, data=data, method=method, headers=h
        )
        try:
            with urllib.request.urlopen(r, timeout=15) as res:
                return res.status, dict(res.headers), json.loads(res.read() or b"null")
        except urllib.error.HTTPError as err:
            with err:
                text = err.read()
            return err.code, dict(err.headers), json.loads(text or b"null")

    def create(self, name="Day trading v1", key=None, **more):
        st, h, c = self.req(
            "POST",
            "/api/v1/courses",
            {"name": name, "style": "day", **more},
            key=key or f"new-{name}-{time.time_ns()}",
        )
        self.assertEqual(st, 201, c)
        return c, h

    def made(self, name="Dealt", **parts):
        """A course made with some parts other than the defaults: no route sets them (a course is made with its name, style
        and sessions only), so its created event is written the way the server writes it."""
        key = f"made-{name}-{time.time_ns()}"
        cid = C._id_of(key)
        data = C.first_course(name)
        for part, value in parts.items():
            data["config"][part] = {**data["config"][part], **value}
        C._write(cid, key, "course.created", data)
        return self.req("GET", f"/api/v1/courses/{cid}")[2]

    def problem(self, res, status, kind):
        st, h, body = res
        self.assertEqual(st, status, body)
        self.assertTrue(
            h.get("Content-Type", "").startswith(PROBLEM), h.get("Content-Type")
        )
        self.assertEqual(body["status"], status)
        self.assertTrue(body["type"].endswith("/" + kind), body["type"])
        self.assertTrue(body["title"] and body["detail"])
        return body


class Courses(CoursesBase):
    # ---- creating
    def test_a_new_course_is_ready_to_play_with_the_first_settings_and_its_address(
        self,
    ):
        c, h = self.create()
        self.assertRegex(c["id"], C.COURSE_ID)
        self.assertEqual(c["status"], "locked")
        self.assertEqual(
            c["config"]["goal"], {"name": "Day trading v1", "style": "day"}
        )
        self.assertEqual(
            c["config"]["days"],
            {
                "readable_pct": 80,
                "sealed_months": 12,
                "watched_live_from": None,
                "weekends": False,
                "day_from": 7,  # these tests keep the day of before (CoursesBase.DAY_FROM)
            },
        )
        self.assertEqual(c["config"]["windows"]["checkpoints"], C.WINDOWS)
        self.assertEqual(sorted(c["config"]), sorted(C.PARTS))
        self.assertEqual(c["version"], 1)  # one event: made and ready
        self.assertEqual(h["Location"], f"/api/v1/courses/{c['id']}")
        self.assertEqual(h["ETag"], f'"{c["version"]}"')

    def test_a_write_without_its_idempotency_key_is_refused(self):
        self.problem(
            self.req("POST", "/api/v1/courses", {"name": "A", "style": "day"}),
            400,
            "idempotency-key-missing",
        )
        self.assertEqual(self.req("GET", "/api/v1/courses")[2]["courses"], [])

    def test_a_double_click_and_a_retry_make_one_course_and_a_reused_key_for_another_course_is_refused(
        self,
    ):
        out = []
        ts = [
            threading.Thread(
                target=lambda: out.append(
                    self.req(
                        "POST",
                        "/api/v1/courses",
                        {"name": "A", "style": "day"},
                        key="click",
                    )
                )
            )
            for _ in range(5)
        ]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        self.assertEqual({r[0] for r in out}, {201})
        self.assertEqual(len({r[2]["id"] for r in out}), 1)
        self.assertEqual(len(self.req("GET", "/api/v1/courses")[2]["courses"]), 1)
        self.assertEqual(
            sum(1 for r in out if r[1].get("Idempotent-Replayed") == "true"), 4
        )
        self.problem(
            self.req(
                "POST", "/api/v1/courses", {"name": "B", "style": "day"}, key="click"
            ),
            422,
            "idempotency-key-reused",
        )

    def test_a_name_is_1_to_28_characters_its_spaces_trimmed_and_not_the_name_of_another_active_course(
        self,
    ):
        for bad in ["", "   ", "x" * 29, None, 5]:
            p = self.problem(
                self.req(
                    "POST",
                    "/api/v1/courses",
                    {"name": bad, "style": "day"},
                    key=f"n{bad!r}",
                ),
                422,
                "invalid",
            )
            self.assertEqual(p["errors"][0]["pointer"], "/name")
        c, _ = self.create("  Day trading v1  ")
        self.assertEqual(c["config"]["goal"]["name"], "Day trading v1")
        self.problem(
            self.req(
                "POST",
                "/api/v1/courses",
                {"name": "day trading V1", "style": "day"},
                key="dup",
            ),
            409,
            "name-taken",
        )
        self.problem(
            self.req(
                "POST", "/api/v1/courses", {"name": "A", "style": "lazy"}, key="st"
            ),
            422,
            "invalid",
        )

    def test_the_sessions_he_trades_are_picked_when_the_course_is_made(self):
        body = {"name": "Picked", "style": "scalp", "sessions": ["london", "ny_am"]}
        st, _, c = self.req("POST", "/api/v1/courses", body, key="picked")
        self.assertEqual(st, 201, c)
        self.assertEqual(c["config"]["windows"]["checkpoints"], ["london", "ny_am"])
        self.assertEqual(c["config"]["goal"]["style"], "scalp")
        for bad, pointer in (
            ([], "/checkpoints"),
            (["tokyo"], "/checkpoints/0"),
            ("london", "/checkpoints"),
            (["london", "london"], "/checkpoints/1"),
        ):
            p = self.problem(
                self.req(
                    "POST",
                    "/api/v1/courses",
                    {**body, "name": f"Bad {len(str(bad))}", "sessions": bad},
                    key=f"bad-{bad}",
                ),
                422,
                "invalid",
            )
            self.assertEqual(p["errors"][0]["pointer"], pointer, bad)

    def test_a_body_that_is_not_json_and_an_unknown_course_are_refused(self):
        self.problem(
            self.req("POST", "/api/v1/courses", raw=b"{nope", key="x"),
            400,
            "body-not-json",
        )
        self.problem(
            self.req("GET", "/api/v1/courses/c_nothere00"), 404, "course-not-found"
        )
        self.problem(
            self.req("GET", "/api/v1/courses/..%2F..%2Fsettings"),
            404,
            "course-not-found",
        )
        self.problem(
            self.req("POST", "/api/v1/courses/c_nothere00/archive", {}, key="na"),
            404,
            "course-not-found",
        )
        self.problem(self.req("GET", "/api/v1/nothing"), 404, "not-found")

    # ---- the list
    def test_the_list_holds_every_course_in_the_order_made_with_its_status(self):
        a, _ = self.create("A")
        self.create("B")
        self.req(
            "POST",
            f"/api/v1/courses/{a['id']}/archive",
            {},
            key="ar",
            match=f'"{a["version"]}"',
        )
        courses = self.req("GET", "/api/v1/courses")[2]["courses"]
        self.assertEqual(
            [(x["name"], x["status"], x["rounds"]) for x in courses],
            [("A", "archived", 0), ("B", "locked", 0)],
        )
        self.assertNotIn(
            "config", courses[0]
        )  # the list is light: the parts come with one course

    def test_an_archived_course_is_read_never_changed_and_its_name_is_free_again(self):
        c, _ = self.create("A")
        st, _, ar = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/archive",
            {},
            key="a1",
            match=f'"{c["version"]}"',
        )
        self.assertEqual((st, ar["status"]), (200, "archived"))
        v = f'"{ar["version"]}"'
        self.problem(
            self.req(
                "POST", f"/api/v1/courses/{c['id']}/archive", {}, key="a4", match=v
            ),
            409,
            "course-archived",
        )
        self.problem(
            self.req(
                "POST",
                f"/api/v1/courses/{c['id']}/rounds",
                {"kind": "blind"},
                key="a5",
            ),
            409,
            "course-not-locked",
        )
        self.problem(
            self.req("DELETE", f"/api/v1/courses/{c['id']}"), 405, "method-not-allowed"
        )
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{c['id']}")[2]["status"], "archived"
        )
        self.create("A")  # the name of an archived course is free

    def test_an_archive_from_a_tab_that_has_not_seen_the_latest_version_is_refused(
        self,
    ):
        c, _ = self.create("A")
        self.problem(
            self.req(
                "POST",
                f"/api/v1/courses/{c['id']}/archive",
                {},
                key="old",
                match='"0"',
            ),
            412,
            "version-changed",
        )
        ok = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/archive",
            {},
            key="lst",
            match=f'"0", "{c["version"]}"',
        )
        self.assertEqual(ok[0], 200)  # a list of versions matches when one does

    def test_a_retried_archive_answers_the_first(self):
        c, _ = self.create()
        one = self.req("POST", f"/api/v1/courses/{c['id']}/archive", {}, key="same")
        two = self.req("POST", f"/api/v1/courses/{c['id']}/archive", {}, key="same")
        self.assertEqual(
            (one[0], two[0], two[1].get("Idempotent-Replayed")), (200, 200, "true")
        )
        self.assertEqual(two[2]["version"], one[2]["version"])
        events = E.EventLog(C.ROOT).read(c["id"])["events"]
        self.assertEqual([e["type"] for e in events].count("course.archived"), 1)

    # ---- speed
    def test_fifty_courses_list_fast(self):
        for i in range(50):
            self.create(f"G{i}")
        self.req("GET", "/api/v1/courses")
        t0 = time.perf_counter()
        for _ in range(10):
            st, _, body = self.req("GET", "/api/v1/courses")
        took = (time.perf_counter() - t0) / 10
        self.assertEqual(len(body["courses"]), 50)
        self.assertLess(took, 0.15, f"{took * 1000:.0f} ms a list of 50 courses")


class CoursesAfterTheReview(CoursesBase):
    """2026-11-20, a fresh review of the API: each finding with its test."""

    def test_a_body_sent_with_an_archive_never_spoils_the_next_request_on_the_connection(
        self,
    ):
        import http.client

        c, _ = self.create()
        host, port = self.api.base.replace("http://", "").split(":")
        conn = http.client.HTTPConnection(host, int(port), timeout=10)
        try:
            conn.request(
                "POST",
                f"/api/v1/courses/{c['id']}/archive",
                body=b'{"x": 1}',
                headers={
                    "Content-Type": "application/json",
                    "Idempotency-Key": "ar1",
                    "If-Match": f'"{c["version"]}"',
                },
            )
            r = conn.getresponse()
            r.read()
            self.assertEqual(r.status, 200)
            conn.request("GET", "/api/v1/courses")
            r = conn.getresponse()
            body = r.read()
            self.assertEqual(
                (r.status, r.getheader("Content-Type")), (200, "application/json")
            )
            self.assertEqual(json.loads(body)["courses"][0]["status"], "archived")
        finally:
            conn.close()

    def test_one_name_is_never_taken_twice_at_once(self):
        for trial in range(6):
            name = f"Same {trial}"
            out = []
            jobs = [
                lambda k=k: out.append(
                    self.req(
                        "POST",
                        "/api/v1/courses",
                        {"name": name, "style": "day"},
                        key=f"r{k}{trial}",
                    )[0]
                )
                for k in "abc"
            ]
            ts = [threading.Thread(target=j) for j in jobs]
            for t in ts:
                t.start()
            for t in ts:
                t.join()
            self.assertEqual(sorted(out), [201, 409, 409], (trial, out))
            names = [
                x["name"] for x in self.req("GET", "/api/v1/courses")[2]["courses"]
            ]
            self.assertEqual(names.count(name), 1, names)

    def test_one_odd_event_never_breaks_the_list_or_its_course(self):
        c, _ = self.create("A")
        self.create("B")
        E.EventLog(C.ROOT).append(
            c["id"], "round.moved", {"to": 1}, key="odd"
        )  # a move of no round
        with open(os.path.join(C.ROOT, c["id"], "events.jsonl"), "a") as f:
            line = {
                "n": 9,
                "id": "x",
                "type": "round.leaned",  # a type of the events of before
                "v": 1,
                "at": 1,
                "berlin": "",
                "key": None,
                "data": {},
            }
            f.write(json.dumps(line) + "\n")
        st, _, body = self.req("GET", "/api/v1/courses")
        self.assertEqual(st, 200)
        self.assertEqual(sorted(x["name"] for x in body["courses"]), ["A", "B"])
        self.assertEqual(self.req("GET", f"/api/v1/courses/{c['id']}")[0], 200)

    def test_a_name_that_is_not_valid_unicode_is_a_refused_name(self):
        p = self.problem(
            self.req(
                "POST",
                "/api/v1/courses",
                raw=b'{"name": "\ud800x", "style": "day"}',
                key="sur",
            ),
            422,
            "invalid",
        )
        self.assertEqual(p["errors"][0]["pointer"], "/name")

    def test_a_body_nested_too_deep_is_a_400_problem(self):
        self.problem(
            self.req("POST", "/api/v1/courses", raw=b"[" * 100000, key="deep"),
            400,
            "body-not-json",
        )

    def test_every_refusal_of_the_api_is_a_problem_even_the_ones_the_server_makes_before_it(
        self,
    ):
        self.problem(self.req("GET", "/api/v1"), 404, "not-found")
        self.problem(
            self.req("PATCH", "/api/v1/courses", {}, key="p"),
            405,
            "method-not-allowed",
        )
        # a body over the limit: refused by its size before it is read (the server closes the connection after)
        import http.client

        host, port = self.api.base.replace("http://", "").split(":")
        conn = http.client.HTTPConnection(host, int(port), timeout=10)
        try:
            conn.putrequest("POST", "/api/v1/courses")
            conn.putheader("Content-Type", "application/json")
            conn.putheader("Idempotency-Key", "big")
            conn.putheader("Content-Length", str(13 * 1024 * 1024))
            conn.endheaders()
            r = conn.getresponse()
            self.assertEqual(
                (r.status, (r.getheader("Content-Type") or "")[: len(PROBLEM)]),
                (413, PROBLEM),
            )
            r.read()
        finally:
            conn.close()
        r = urllib.request.Request(self.api.base + "/api/v1/courses", method="HEAD")
        with urllib.request.urlopen(r, timeout=10) as res:
            self.assertEqual(
                (res.status, res.headers.get("Content-Type")), (200, "application/json")
            )

    def test_a_field_name_in_a_pointer_is_escaped(self):
        p = self.problem(
            self.req(
                "POST",
                "/api/v1/courses",
                {"name": "A", "style": "day", "a/b~c": 1},
                key="esc",
            ),
            422,
            "invalid",
        )
        self.assertEqual(p["errors"][0]["pointer"], "/a~1b~0c")


class CoursesAfterTheSecondReview(CoursesBase):
    """2026-11-20, a second fresh review of the API: each finding with its test."""

    def odd(self, cid, line):
        path = os.path.join(C.ROOT, cid, "events.jsonl")
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(line) + "\n")

    def test_no_hand_edited_event_ever_breaks_the_list_or_create(self):
        c, _ = self.create("A")
        n = c["version"]
        for d in [
            {"type": "game.configured", "data": {"part": "goal", "value": {}}},
            {
                "type": "course.created",
                "data": {"config": {"goal": {"name": "Z", "style": "day"}}},
            },
            {"type": "round.dealt", "data": {"kind": "repeat", "coin": "BTC"}},
        ]:
            n += 1
            self.odd(
                c["id"],
                {
                    "n": n,
                    "id": f"h{n}",
                    "v": 1,
                    "at": 1,
                    "berlin": "",
                    "key": None,
                    **d,
                },
            )
        os.makedirs(os.path.join(C.ROOT, "c_handmade00"))
        self.odd(
            "c_handmade00",
            {
                "n": 1,
                "id": "h",
                "type": "course.created",
                "v": 1,
                "at": "soon",
                "berlin": "",
                "key": None,
                "data": C.first_course("Hand"),
            },
        )
        st, _, body = self.req("GET", "/api/v1/courses")
        self.assertEqual(st, 200, body)
        self.assertEqual([x["name"] for x in body["courses"]], ["A"])
        got = self.req("GET", f"/api/v1/courses/{c['id']}")[2]
        self.assertEqual((got["name"], got["rounds"]), ("A", 0))
        self.create("B")
        # the passed over events never move the course's version
        self.assertEqual(got["version"], c["version"])

    def test_a_second_created_event_never_starts_a_course_over(self):
        c, _ = self.create("A")
        self.req("POST", f"/api/v1/courses/{c['id']}/archive", {}, key="ar")
        self.odd(
            c["id"],
            {
                "n": 3,
                "id": "x",
                "type": "course.created",
                "v": 1,
                "at": 5,
                "berlin": "",
                "key": None,
                "data": C.first_course("A"),
            },
        )
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{c['id']}")[2]["status"], "archived"
        )

    def test_options_and_an_unknown_method_answer_as_problems(self):
        self.problem(self.req("OPTIONS", "/api/v1/courses"), 405, "method-not-allowed")
        self.problem(self.req("FOO", "/api/v1/courses"), 501, "method-not-known")

    def test_a_refusal_never_echoes_a_huge_value_or_lists_without_end(self):
        st, _, body = self.req(
            "POST",
            "/api/v1/courses",
            {"name": "A", "style": "day", "sessions": ["x" * 5000] + ["NOPE"] * 5000},
            key="huge",
        )
        self.assertEqual(st, 422)
        self.assertLessEqual(len(body["errors"]), 20)
        self.assertLess(len(json.dumps(body)), 4000)

    def test_more_values_checked(self):
        for i, bad in enumerate(["​", "a\x00b", "a\nb", "‮"]):
            p = self.problem(
                self.req(
                    "POST",
                    "/api/v1/courses",
                    {"name": bad, "style": "day"},
                    key=f"bad{i}",
                ),
                422,
                "invalid",
            )
            self.assertEqual(p["errors"][0]["pointer"], "/name")
        for field in ("Style", "mode"):  # one kind of course: a mode is not a field
            p = self.problem(
                self.req(
                    "POST",
                    "/api/v1/courses",
                    {"name": "C", field: "scalp"},
                    key=f"unk-{field}",
                ),
                422,
                "invalid",
            )
            self.assertEqual(p["errors"][0]["pointer"], f"/{field}")
        c, _ = self.create("A")
        self.assertEqual(c["config"]["windows"]["context"], ["asia"])

    def test_a_write_from_another_site_and_a_crash_are_problems(self):
        r = urllib.request.Request(
            self.api.base + "/api/v1/courses",
            data=b"{}",
            method="POST",
            headers={
                "Origin": "https://evil.example",
                "Idempotency-Key": "o",
                "Content-Type": "application/json",
            },
        )
        try:
            urllib.request.urlopen(r, timeout=10)
            self.fail("a write from another site was taken")
        except urllib.error.HTTPError as err:
            with err:
                self.assertEqual(
                    (err.code, err.headers.get("Content-Type")), (403, PROBLEM)
                )
        real = C.light_list  # the list's reader
        C.light_list = lambda *a: 1 / 0
        try:
            self.problem(self.req("GET", "/api/v1/courses"), 500, "internal")
        finally:
            C.light_list = real


class Systems(CoursesBase):
    """A course that graduated is a system, read at /api/v1/systems. No route writes the graduation: the tests write its
    event the way the course will."""

    def graduate(self, cid):
        C._write(cid, f"grad-{cid}", "course.graduated", {})

    def test_a_course_that_graduates_is_a_system_and_only_it_is_listed(self):
        a, _ = self.create("A")
        self.create("B")
        self.assertEqual(self.req("GET", "/api/v1/systems")[2], {"systems": []})
        self.graduate(a["id"])
        c = self.req("GET", f"/api/v1/courses/{a['id']}")[2]
        self.assertEqual(c["status"], "graduated")
        self.assertTrue(c["graduated_at"])
        st, _, body = self.req("GET", "/api/v1/systems")
        self.assertEqual(st, 200)
        self.assertEqual([s["id"] for s in body["systems"]], [a["id"]])
        st, _, one = self.req("GET", f"/api/v1/systems/{a['id']}")
        self.assertEqual((st, one["name"]), (200, "A"))

    def test_an_archived_course_never_graduates_and_a_graduated_course_deals_no_day(
        self,
    ):
        d, _ = self.create("Gone")
        self.req("POST", f"/api/v1/courses/{d['id']}/archive", {}, key="ar")
        self.graduate(d["id"])  # an event out of order is passed over
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{d['id']}")[2]["status"], "archived"
        )
        self.problem(
            self.req("GET", f"/api/v1/systems/{d['id']}"), 404, "system-not-found"
        )
        self.problem(
            self.req("GET", "/api/v1/systems/c_nosuchone"), 404, "system-not-found"
        )
        a, _ = self.create("Grad")
        self.graduate(a["id"])
        self.problem(
            self.req(
                "POST",
                f"/api/v1/courses/{a['id']}/rounds",
                {"kind": "blind"},
                key="g3",
            ),
            409,
            "course-not-locked",
        )
        self.problem(
            self.req("POST", "/api/v1/systems", {}, key="g4"), 405, "method-not-allowed"
        )


class TheFrame(base.ServerCase):
    """Step 6: the Simulator is home, the system pages live under /systems/<id>/, their old addresses lead to the Simulator."""

    def get(self, path):
        r = urllib.request.Request(self.api.base + path, method="GET")

        class NoFollow(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *a, **k):
                return None

        try:
            with urllib.request.build_opener(NoFollow).open(r, timeout=15) as res:
                return res.status, dict(res.headers)
        except urllib.error.HTTPError as err:
            with err:
                return err.code, dict(err.headers)

    def test_the_old_addresses_lead_to_the_simulator_with_their_query(self):
        for p in [
            "/live",
            "/forward",
            "/backtest",
            "/reviews",
            "/statistics",
            "/improve",
            "/accounts",
            "/stats",
            "/review",
            "/backtest/found",
            "/live/trade/x1",
            "/trade/x2",
            "/review/x3",
            "/forward/trade/x4",
            "/backtest/trade/x5",
            "/statistics/x6",
            "/accounts/x7",
            "/systems",  # no system named
            "/systems/",
            "/systems/abc/live",  # an id of another shape (in capitals it is first written small: test_server_http)
        ]:
            st, h = self.get(p + "?asof=1")
            self.assertEqual((p, st), (p, 302))
            self.assertEqual(h["Location"], "/simulator?asof=1")

    def test_the_home_the_simulator_the_chart_and_a_systems_pages_are_the_app(self):
        for p in [
            "/",
            "/simulator",
            "/chart",
            "/settings",
            "/help",
            "/systems/c_abcdef12/live",
            "/systems/c_abcdef12/backtest/trade/x",
        ]:
            self.assertEqual((p, self.get(p)[0]), (p, 200))


class HistoryStatus(base.ServerCase):
    """Step 6: the footer says how current the Kraken history is (/api/history/status)."""

    def setUp(self):
        super().setUp()
        import market_candles as M

        self.M = M
        self.saved = (M.has_history, M.candles, dict(M._status))
        M._status.update(at=0.0, answer=None)

    def tearDown(self):
        self.M.has_history, self.M.candles = self.saved[0], self.saved[1]
        self.M._status.clear()
        self.M._status.update(self.saved[2])
        super().tearDown()

    def fake(self, ends):
        class Local:
            def covered_until(self, coin):
                return ends.get(coin)

        class Store:
            local = Local()

        self.M.has_history = lambda: True
        self.M.candles = lambda: Store()

    def test_without_the_history_it_says_so(self):
        self.M.has_history = lambda: False
        with urllib.request.urlopen(self.api.base + "/api/history/status") as r:
            got = json.loads(r.read())
        # the fields of before keep their meaning, beside the line's own of master (history_state.answer, block E)
        self.assertEqual(
            {k: got[k] for k in ("available", "until", "behind")},
            {"available": False, "until": None, "behind": []},
        )
        self.assertTrue(got["text"])

    def test_the_slowest_market_bounds_it_and_the_ones_behind_are_named(self):
        import kraken_history

        now = 1_800_000_000_000
        coins = list(kraken_history.PAIRS)
        ends = {c: now - 60000 for c in coins}
        ends[coins[1]] = now - 3 * 3600000  # three hours behind
        ends[coins[2]] = None  # no history yet
        self.fake(ends)
        got = self.M.history_status(now_ms=now)
        self.assertTrue(got["available"])
        self.assertEqual(got["until"], now - 3 * 3600000)
        self.assertEqual(got["behind"], sorted([coins[1], coins[2]]))
        self.assertEqual(got["markets"], len(coins))
        ends[coins[1]] = now  # caught up, but the answer is kept a minute
        self.assertEqual(self.M.history_status(now_ms=now)["until"], now - 3 * 3600000)


class SpeedBudgets(CoursesBase):
    """The goal sheet's check 8, with the budgets written before the first measurement (ledger, 2026-11-21): the list of 50
    courses cold 400 ms and cached 60 ms, one course of 20,000 events cold 1,500 ms and cached 60 ms. Cold: every cache
    cleared."""

    def cold(self):
        E._STATE.clear()
        C._FOLD.clear()

    def timed(self, path):
        t0 = time.perf_counter()
        st, _, body = self.req("GET", path)
        self.assertEqual(st, 200)
        return (time.perf_counter() - t0) * 1000, body

    def test_fifty_courses_and_one_of_twenty_thousand_events_within_their_budgets(
        self,
    ):
        ids = [self.create(f"Speed {i}")[0]["id"] for i in range(50)]
        big = ids[0]
        path = os.path.join(C.ROOT, big, "events.jsonl")
        line = {"id": "d1", "tool": "horzray", "style": {}}
        # a long played course: a day, then 19,999 changes of its drawings, each a whole event line
        with open(path, "a", encoding="utf-8") as f:
            for n in range(2, 20002):
                if n == 2:
                    t, data = (
                        "round.dealt",
                        {"kind": "blind", "coin": "BTC", "date": "2024-01-15"},
                    )
                else:
                    drawn = {**line, "points": [{"t": n, "p": 99.5}]}
                    t, data = "round.drawn", {"round": "r2", "drawings": [drawn]}
                ev = {
                    "n": n,
                    "id": f"e{n}_speed000",
                    "type": t,
                    "v": 1,
                    "at": 1_800_000_000_000 + n,
                    "berlin": "2027-01-15T09:00:00+01:00",
                    "key": f"speed-{n}",
                    "data": data,
                }
                f.write(json.dumps(ev) + "\n")
        # the first list after the events changed reads them all and leaves each simulation's summary beside its events:
        # it gives the same list as the summaries do
        self.cold()
        _, first = self.timed("/api/v1/courses")
        # then a restart (the memory emptied, the files kept): the list reads 50 summaries, not 20,000 events
        self.cold()
        ms, body = self.timed("/api/v1/courses")
        self.assertEqual(body, first)
        self.assertEqual(len(body["courses"]), 50)
        self.assertLess(ms, 400, f"the list of 50 courses, cold: {ms:.0f} ms")
        ms, _ = self.timed("/api/v1/courses")
        self.assertLess(ms, 60, f"the list of 50 courses, cached: {ms:.0f} ms")
        self.cold()
        ms, c = self.timed(f"/api/v1/courses/{big}")
        self.assertEqual(c["version"], 20001)
        self.assertLess(ms, 1500, f"a course of 20,000 events, cold: {ms:.0f} ms")
        ms, _ = self.timed(f"/api/v1/courses/{big}")
        self.assertLess(ms, 60, f"a course of 20,000 events, cached: {ms:.0f} ms")
        drawn = C.course(big)["rounds"]["r2"]["drawings"]
        self.assertEqual(drawn[0]["points"][0]["t"], 20001)


class TheListsSummary(CoursesBase):
    """The list's summary beside the simulations (list-summary.json): a write and then a read gives the new value, a
    summary of other events or other code is never used, and a broken one is read past."""

    def summary(self, cid):
        with open(os.path.join(C.ROOT, "list-summary.json"), encoding="utf-8") as f:
            return json.load(f)[cid]

    def restart(self):
        """The memory emptied, the files kept: the summary is written by the first list after a start."""
        E._STATE.clear()
        C._FOLD.clear()

    def listed(self):
        st, _, body = self.req("GET", "/api/v1/courses")
        self.assertEqual(st, 200)
        return {c["id"]: c for c in body["courses"]}

    def test_a_rename_is_on_the_next_list_after_a_restart(self):
        c = self.create("Before")[0]
        self.restart()
        self.listed()
        self.assertEqual(self.summary(c["id"])["light"]["name"], "Before")
        st, _, _ = self.req(
            "POST", f"/api/v1/courses/{c['id']}/rename", {"name": "After"}, key="rn"
        )
        self.assertEqual(st, 200)
        E._STATE.clear()
        C._FOLD.clear()  # a restart: only the files are left
        self.assertEqual(self.listed()[c["id"]]["name"], "After")
        self.assertEqual(self.summary(c["id"])["light"]["name"], "After")

    def test_a_summary_of_other_events_or_other_code_is_not_used(self):
        c = self.create("Real")[0]
        self.restart()
        self.listed()
        path = os.path.join(C.ROOT, "list-summary.json")
        for spoil in ("stat", "code"):
            got = self.summary(c["id"])
            got["light"]["name"] = "Not from the events"
            got[spoil] = [0, 0] if spoil == "stat" else "another build"
            with open(path, "w", encoding="utf-8") as f:
                json.dump({c["id"]: got}, f)
            E._STATE.clear()
            C._FOLD.clear()
            self.assertEqual(self.listed()[c["id"]]["name"], "Real", spoil)

    def test_a_broken_summary_is_read_past(self):
        c = self.create("Whole")[0]
        self.restart()
        self.listed()
        with open(
            os.path.join(C.ROOT, "list-summary.json"), "w", encoding="utf-8"
        ) as f:
            f.write('{"c_x": {"stat": [1, ')
        E._STATE.clear()
        C._FOLD.clear()
        self.assertEqual(self.listed()[c["id"]]["name"], "Whole")


class AfterTheSpeedReview(CoursesBase):
    """2026-11-21, a fresh review of the speed change: the cache of keys shared the created event with the fold, so a later
    change wrote into it and a retried create was refused."""

    def test_a_create_retried_after_the_course_changed_is_still_its_first_answer(
        self,
    ):
        st, _, c = self.req(
            "POST", "/api/v1/courses", {"name": "Alpha", "style": "day"}, key="K1"
        )
        self.assertEqual(st, 201)
        st, _, _ = self.req("POST", f"/api/v1/courses/{c['id']}/archive", {}, key="K2")
        self.assertEqual(st, 200)
        st, h, again = self.req(
            "POST", "/api/v1/courses", {"name": "Alpha", "style": "day"}, key="K1"
        )
        self.assertIn(st, (200, 201), again)
        self.assertEqual(h.get("Idempotent-Replayed"), "true")
        self.assertEqual(again["id"], c["id"])
        self.assertEqual(again["config"], c["config"])

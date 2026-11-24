"""The Simulator built for teaching freely (docs/simulator.md). A course is made ready in one request and deals
days where he places positions from the first day, with nothing asked before, and his drawings kept with the day."""

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP

M = 60000
LINE = {
    "id": "d1",
    "tool": "horzray",
    "points": [{"t": 1705298400000, "p": 99.5}],
    "style": {"color": "rgba(247, 82, 95, 1)"},
}


class Teach(TP.DayBase):
    def test_a_day_takes_a_position_at_once_and_asks_nothing(self):
        c = self.course()
        r = self.deal_one(c)
        self.assertEqual(r["positions"], [])
        st, _, body = self.place(c, r, "p")  # nothing asked first
        self.assertEqual(st, 201, body)
        self.assertEqual(
            sorted(body["positions"][0]),
            [
                "at",
                "earlier",
                "entry",
                "fill",
                "filled_at",
                "filled_r",
                "from",
                "grade",
                "id",
                "kept",
                "lesson",
                "plan",
                "result",
                "review",
                "setup",
                "side",
                "stop",
                "submitted",
                "target",
                "target_r",
            ],
        )
        self.assertEqual(self.move(c, r, r["moment"] + 5 * M, "m")[0], 200)

    def test_his_drawings_are_kept_with_the_day(self):
        c = self.course()
        r = self.deal_one(c)
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/drawings"
        st, _, body = self.req("PUT", url, {"drawings": [LINE]}, key="dr1")
        self.assertEqual(st, 200, body)
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{c['id']}/rounds/{r['id']}")[2][
                "drawings"
            ],
            [LINE],
        )
        for bad in (
            [{**LINE, "tool": "laser"}],
            [{**LINE, "points": []}],
            [LINE] * 501,
            "lines",
        ):
            self.assertEqual(
                self.req("PUT", url, {"drawings": bad}, key=f"bad-{len(str(bad))}")[0],
                422,
                bad,
            )
        st, _, body = self.req("PUT", url, {"drawings": []}, key="dr2")
        self.assertEqual((st, body["drawings"]), (200, []))

    def test_drawings_the_api_would_refuse_are_passed_over_by_the_fold(self):
        c = self.course()
        r = self.deal_one(c)
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/drawings"
        self.assertEqual(self.req("PUT", url, {"drawings": [LINE]}, key="ok")[0], 200)
        before = self.req("GET", f"/api/v1/courses/{c['id']}")[2]["version"]
        TP.C._write(
            c["id"],
            "odd",
            "round.drawn",
            {"round": r["id"], "drawings": [{**LINE, "tool": "laser"}]},
        )
        got = self.req("GET", f"/api/v1/courses/{c['id']}/rounds/{r['id']}")[2]
        self.assertEqual(got["drawings"], [LINE])  # the last list that passes
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{c['id']}")[2]["version"], before
        )  # a passed over event never moves the version

    def test_a_course_is_made_ready_in_one_step_and_a_retry_is_one_course(self):
        body = {"name": "One step", "style": "day"}
        st, _, c = self.req("POST", "/api/v1/courses", body, key="one")
        self.assertEqual((st, c["status"]), (201, "locked"))
        st, _, again = self.req("POST", "/api/v1/courses", body, key="one")
        self.assertEqual((again["id"], again["status"]), (c["id"], "locked"))
        names = [x["name"] for x in self.req("GET", "/api/v1/courses")[2]["courses"]]
        self.assertEqual(names.count("One step"), 1)
        self.deal_one(c)
        listed = [
            x
            for x in self.req("GET", "/api/v1/courses")[2]["courses"]
            if x["id"] == c["id"]
        ][0]
        self.assertEqual(listed["rounds"], 1)

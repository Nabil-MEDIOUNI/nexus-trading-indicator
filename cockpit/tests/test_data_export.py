"""Settings, Your data (the trader, 2026-11-22: Settings current with the Simulator). Export everything holds the
Simulator's courses, each course's events as its log keeps them: his days, drawings, positions and words are his data.
Delete everything leaves the courses, as Settings says: a course is archived, never deleted."""

import json
import os

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_rounds as TR

import simulator_courses as C


class Export(TR.RoundsBase):
    def test_export_holds_every_course_with_its_events(self):
        a = self.made("Exported one")
        b = self.made("Exported two")
        st, _, body = self.req("GET", "/api/data/export")
        self.assertEqual(st, 200, body)
        courses = body["simulator"]["courses"]
        self.assertEqual(sorted(courses), sorted([a["id"], b["id"]]))
        with open(os.path.join(C.ROOT, a["id"], "events.jsonl"), encoding="utf-8") as f:
            logged = [json.loads(x) for x in f if x.strip()]
        self.assertEqual(courses[a["id"]], logged)  # as the log keeps them, every one
        self.assertEqual(len(logged), 1)  # made, ready to play

    def test_a_line_cut_in_half_a_character_is_left_out_never_the_export(self):
        """A review of 1c, N9: a crash mid write can cut a line inside a character. Read as text it broke the export."""
        course = self.made("Cut")
        path = os.path.join(C.ROOT, course["id"], "events.jsonl")
        with open(path, "ab") as f:
            # "caf" and the first of the two bytes of an e with an accent in UTF-8: a line cut inside a character
            f.write(b'{"type": "lesson.said", "data": {"words": "caf' + bytes([0xC3]))
        st, _, body = self.req("GET", "/api/data/export")
        self.assertEqual(st, 200, body)
        self.assertTrue(
            len(body["simulator"]["courses"][course["id"]]) == 1
        )  # the line before it is there

    def test_delete_everything_leaves_the_courses(self):
        course = self.made("Kept")
        st, _, body = self.req("POST", "/api/data/delete", {"confirm": "DELETE"})
        self.assertEqual(st, 200, body)
        self.assertEqual(self.req("GET", f"/api/v1/courses/{course['id']}")[0], 200)

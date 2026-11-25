"""What he can do to a whole simulation (the old plan (git 118643b9^), phase 10: no dead ends). Rename it, archive it and take it
out again, delete it and restore it. A delete keeps every event on disk: the simulation leaves the list and Settings brings
it back. A simulation from an earlier build is no dead end either: it is archived, renamed or deleted like any other.
Run with: npm run test:server"""

import json
import os

import test_simulator_courses as T

import simulator_courses as C


class Lifecycle(T.CoursesBase):
    def act(self, cid, what, key, body=None):
        return self.req("POST", f"/api/v1/courses/{cid}/{what}", body or {}, key=key)

    def names(self, deleted=False):
        q = "?deleted=1" if deleted else ""
        return [x["name"] for x in self.req("GET", "/api/v1/courses" + q)[2]["courses"]]

    def test_rename_archive_unarchive_delete_and_restore(self):
        c, _ = self.create("First")
        self.create("Second")
        cid = c["id"]
        st, _, got = self.act(cid, "rename", "rn1", {"name": "  London mornings "})
        self.assertEqual((st, got["name"]), (200, "London mornings"))
        self.problem(
            self.act(cid, "rename", "rn2", {"name": "second"}), 409, "name-taken"
        )
        self.problem(self.act(cid, "rename", "rn3", {"name": ""}), 422, "invalid")
        st, _, got = self.act(cid, "archive", "ar1")
        self.assertEqual((st, got["status"]), (200, "archived"))
        self.problem(
            self.req(
                "POST", f"/api/v1/courses/{cid}/rounds", {"kind": "blind"}, key="d1"
            ),
            409,
            "course-not-locked",
        )
        st, _, got = self.act(cid, "unarchive", "un1")
        self.assertEqual((st, got["status"]), (200, "locked"), "back to what it was")
        self.problem(self.act(cid, "unarchive", "un2"), 409, "course-unarchive")
        st, _, got = self.act(cid, "delete", "del1")
        self.assertEqual((st, got["status"]), (200, "deleted"))
        self.assertEqual(self.names(), ["Second"], "out of the list")
        self.assertEqual(self.names(True), ["London mornings"], "Settings lists it")
        self.assertTrue(
            os.path.exists(os.path.join(C.ROOT, cid, "events.jsonl")),
            "its events kept on disk",
        )
        # a retry of the same key answers as it did
        st, h, _ = self.act(cid, "delete", "del1")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        st, _, got = self.act(cid, "restore", "rs1")
        self.assertEqual((st, got["status"]), (200, "locked"))
        self.assertEqual(sorted(self.names()), ["London mornings", "Second"])

    def test_a_name_differing_only_by_case_or_by_spaces_at_its_ends(self):
        """DECISIONS.md 2026-11-25: "London " and "london" are one name."""
        self.create("london")
        c, _ = self.create("Other")
        cid = c["id"]
        for i, name in enumerate(["London ", " LONDON", "london", "  lONDON  "]):
            self.problem(
                self.act(cid, "rename", f"case{i}", {"name": name}), 409, "name-taken"
            )
        # a tab, a new line or a zero width space is refused as a new name is: never a second "london"
        for i, name in enumerate(["\tLondon\n", "Lon​don"]):
            self.problem(
                self.act(cid, "rename", f"ctl{i}", {"name": name}), 422, "invalid"
            )
        # caseless as Unicode says: the German sharp s is "ss", an accent as one letter or as two is one name
        self.create("Straße")
        self.problem(
            self.act(cid, "rename", "sharp", {"name": "STRASSE"}), 409, "name-taken"
        )
        self.create("Café")
        self.problem(
            self.act(cid, "rename", "accent", {"name": "CAFÉ"}), 409, "name-taken"
        )
        # its own name in another case, with spaces at its ends, is its own: kept trimmed
        st, _, got = self.act(cid, "rename", "own", {"name": " OTHER  "})
        self.assertEqual((st, got["name"]), (200, "OTHER"))
        self.assertEqual(sorted(self.names()), ["Café", "OTHER", "Straße", "london"])

    def test_an_earlier_builds_name_kept_with_spaces_at_its_ends_is_the_same_name(self):
        """A name an earlier build kept untrimmed still holds its name against another case."""
        old, _ = self.create("Old")
        with open(os.path.join(C.ROOT, old["id"], "events.jsonl"), "a") as f:
            line = {
                "n": 2,
                "id": "x",
                "type": "course.renamed",
                "v": 1,
                "at": 1,
                "berlin": "",
                "key": None,
                "data": {"name": " Tokyo "},
            }
            f.write(json.dumps(line) + "\n")
        self.assertIn(" Tokyo ", self.names())
        c, _ = self.create("Other")
        self.problem(
            self.act(c["id"], "rename", "tk", {"name": "tokyo"}), 409, "name-taken"
        )
        # a restore asks for its name the same way, in another case
        self.act(c["id"], "delete", "d1")
        self.create("OTHER ")
        self.problem(self.act(c["id"], "restore", "r1"), 409, "name-taken")

    def test_a_restore_whose_name_was_taken_meanwhile_is_refused(self):
        c, _ = self.create("Mine")
        self.act(c["id"], "delete", "d1")
        self.create("mine")
        self.problem(self.act(c["id"], "restore", "r1"), 409, "name-taken")

    def test_a_deleted_simulations_name_is_used_again_and_its_restore_says_the_way_out(
        self,
    ):
        # DECISIONS.md, 2026-11-25: a deleted name is free, as an archived one is. Coming back asks for the name again
        old, _ = self.create("Mine")
        self.act(old["id"], "delete", "d1")
        new, _ = self.create("mine")
        self.assertEqual(new["name"], "mine", "the deleted one's name is free")
        st, _, got = self.act(old["id"], "restore", "r1")
        self.problem((st, _, got), 409, "name-taken")
        self.assertIn(
            "Rename that one first", got["detail"], "a deleted one cannot be renamed"
        )
        self.act(new["id"], "rename", "rn1", {"name": "Mine again"})
        st, _, got = self.act(old["id"], "restore", "r2")
        self.assertEqual((st, got["status"]), (200, "locked"))
        self.assertEqual(sorted(self.names()), ["Mine", "Mine again"])

    def test_taking_one_out_of_the_archive_asks_for_its_name_too(self):
        old, _ = self.create("Kept")
        self.act(old["id"], "archive", "a1")
        new, _ = self.create("kept")
        res = self.act(old["id"], "unarchive", "u1")
        self.problem(res, 409, "name-taken")
        self.assertIn("Rename this one or that one first", res[2]["detail"])
        self.assertEqual(C.course(old["id"])["status"], "archived", "left as it was")
        self.act(old["id"], "rename", "rn1", {"name": "Kept before"})
        st, _, got = self.act(old["id"], "unarchive", "u2")
        self.assertEqual((st, got["status"]), (200, "locked"))

    def test_a_simulation_from_an_earlier_build_is_archived_renamed_and_deleted(self):
        c, _ = self.create("Old")
        cid = c["id"]
        with open(os.path.join(C.ROOT, cid, "events.jsonl"), "a") as f:
            line = {
                "n": 2,
                "id": "x",
                "type": "round.leaned",
                "v": 1,
                "at": 1,
                "berlin": "",
                "key": None,
                "data": {},
            }
            f.write(json.dumps(line) + "\n")
        C._FOLD.clear()
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{cid}")[2]["status"], "before"
        )
        st, _, got = self.act(cid, "rename", "o1", {"name": "Old, earlier build"})
        self.assertEqual(
            (st, got["status"], got["name"]), (200, "before", "Old, earlier build")
        )
        st, _, got = self.act(cid, "archive", "o2")
        self.assertEqual((st, got["status"]), (200, "archived"))
        st, _, got = self.act(cid, "unarchive", "o3")
        self.assertEqual(
            got["status"], "before", "still from its build once out of the archive"
        )
        st, _, got = self.act(cid, "delete", "o4")
        self.assertEqual((st, got["status"]), (200, "deleted"))
        st, _, got = self.act(cid, "restore", "o5")
        self.assertEqual(got["status"], "before")


if __name__ == "__main__":
    import unittest

    unittest.main()

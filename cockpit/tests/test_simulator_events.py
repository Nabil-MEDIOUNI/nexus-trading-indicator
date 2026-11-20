"""The Simulator's event log (cockpit/server/simulator_events.py, docs/simulator-plan.md step 2): one append only file of
events a game. An event is written once and never changed. A request repeated with its idempotency key writes once. A crash in
the middle of a line loses nothing whole. An event of an older schema version still reads. Run with: npm run test:server"""

import calendar
import json
import os
import shutil
import tempfile
import threading
import time
import unittest

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import simulator_events as E


def raw(path, mode="rb"):
    with open(path, mode, **({} if "b" in mode else {"encoding": "utf-8"})) as f:
        return f.read()


def utc(*a):
    return calendar.timegm(a + (0,) * (6 - len(a))) * 1000


class EventLog(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.now = utc(2026, 11, 20, 17, 30)
        self.log = E.EventLog(self.dir, clock=lambda: self.now)
        self.g = "g_abc123"

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def path(self):
        return os.path.join(self.dir, self.g, "events.jsonl")

    def test_an_event_reads_back_as_it_was_written_numbered_in_order(self):
        a = self.log.append(
            self.g, "game.created", {"name": "Day trading v1"}, key="k1"
        )
        b = self.log.append(
            self.g, "game.configured", {"part": "markets", "value": ["BTC"]}, key="k2"
        )
        got = self.log.read(self.g)
        self.assertEqual(got["problems"], [])
        self.assertEqual(got["events"], [a, b])
        self.assertEqual([e["n"] for e in got["events"]], [1, 2])
        self.assertEqual(a["type"], "game.created")
        self.assertEqual(a["data"], {"name": "Day trading v1"})
        self.assertEqual(a["v"], E.VERSIONS["game.created"])
        self.assertEqual(a["at"], self.now)
        self.assertEqual(a["key"], "k1")
        self.assertNotEqual(a["id"], b["id"])

    def test_the_time_is_written_in_berlin_time_summer_and_winter(self):
        self.now = utc(2026, 7, 1, 10, 0)
        self.assertEqual(
            self.log.append(self.g, "game.created", {"name": "x"})["berlin"],
            "2026-07-01T12:00:00+02:00",
        )
        self.now = utc(2026, 12, 1, 10, 0)
        self.assertEqual(
            self.log.append(self.g, "game.archived", {})["berlin"],
            "2026-12-01T11:00:00+01:00",
        )

    def test_a_request_repeated_with_its_key_writes_once_and_answers_the_first_event(
        self,
    ):
        a = self.log.append(
            self.g, "game.created", {"name": "Day trading v1"}, key="same"
        )
        self.now += 5000
        b = self.log.append(
            self.g, "game.created", {"name": "Day trading v1"}, key="same"
        )
        self.assertEqual(b["n"], a["n"])
        self.assertEqual(b["at"], a["at"])
        self.assertTrue(b.get("replayed"))
        self.assertEqual(len(self.log.read(self.g)["events"]), 1)

    def test_a_key_used_again_for_another_request_is_refused_and_writes_nothing(self):
        self.log.append(self.g, "game.created", {"name": "A"}, key="same")
        with self.assertRaises(E.KeyConflict):
            self.log.append(self.g, "game.created", {"name": "B"}, key="same")
        with self.assertRaises(E.KeyConflict):
            self.log.append(self.g, "game.archived", {}, key="same")
        self.assertEqual(len(self.log.read(self.g)["events"]), 1)

    def test_a_line_cut_by_a_crash_is_reported_every_whole_line_reads_and_the_next_event_starts_on_its_own_line(
        self,
    ):
        self.log.append(self.g, "game.created", {"name": "A"})
        self.log.append(self.g, "game.configured", {"part": "days", "value": 80})
        with open(self.path(), "ab") as f:
            f.write(
                b'{"n": 3, "type": "game.configured", "da'
            )  # the power went out here
        got = self.log.read(self.g)
        self.assertEqual([e["n"] for e in got["events"]], [1, 2])
        self.assertEqual(len(got["problems"]), 1)
        self.assertIn("line 3", got["problems"][0])
        before = raw(self.path())
        c = self.log.append(self.g, "game.locked", {})
        self.assertEqual(c["n"], 3)  # the next number after the whole events
        after = raw(self.path())
        self.assertTrue(
            after.startswith(before)
        )  # nothing written before is changed, the cut line stays as it was
        got = self.log.read(self.g)
        self.assertEqual(
            [e["type"] for e in got["events"]],
            ["game.created", "game.configured", "game.locked"],
        )
        self.assertEqual(len(got["problems"]), 1)

    def test_a_broken_line_in_the_middle_is_reported_and_the_others_read(self):
        self.log.append(self.g, "game.created", {"name": "A"})
        with open(self.path(), "ab") as f:
            f.write(b"not json at all\n")
        self.log.append(self.g, "game.locked", {})
        got = self.log.read(self.g)
        self.assertEqual(
            [e["type"] for e in got["events"]], ["game.created", "game.locked"]
        )
        self.assertEqual(len(got["problems"]), 1)

    def test_an_event_of_an_older_schema_version_reads_as_the_current_one_and_its_line_is_left_as_written(
        self,
    ):
        os.makedirs(os.path.dirname(self.path()), exist_ok=True)
        old = {
            "n": 1,
            "id": "old1",
            "type": "test.renamed",
            "v": 1,
            "at": self.now,
            "berlin": "x",
            "key": None,
            "data": {"title": "A"},
        }
        with open(self.path(), "w", encoding="utf-8") as f:
            f.write(json.dumps(old) + "\n")
        real_v, real_up = dict(E.VERSIONS), dict(E.UPGRADES)
        E.VERSIONS["test.renamed"] = 2
        E.UPGRADES[("test.renamed", 1)] = lambda d: {"name": d["title"]}
        try:
            got = self.log.read(self.g)
        finally:
            E.VERSIONS.clear(), E.VERSIONS.update(real_v)
            E.UPGRADES.clear(), E.UPGRADES.update(real_up)
        self.assertEqual(got["events"][0]["v"], 2)
        self.assertEqual(got["events"][0]["data"], {"name": "A"})
        self.assertEqual(json.loads(raw(self.path(), "r"))["data"], {"title": "A"})

    def test_an_event_of_a_newer_version_than_this_code_knows_is_reported_not_guessed(
        self,
    ):
        os.makedirs(os.path.dirname(self.path()), exist_ok=True)
        with open(self.path(), "w", encoding="utf-8") as f:
            f.write(
                json.dumps(
                    {
                        "n": 1,
                        "id": "x",
                        "type": "game.created",
                        "v": 99,
                        "at": 0,
                        "berlin": "",
                        "key": None,
                        "data": {},
                    }
                )
                + "\n"
            )
        got = self.log.read(self.g)
        self.assertEqual(got["events"], [])
        self.assertIn("version 99", got["problems"][0])

    def test_writes_at_the_same_time_all_land_whole_and_numbered_once(self):
        def write(t):
            for i in range(150):
                self.log.append(
                    self.g,
                    "game.configured",
                    {"part": f"t{t}", "value": i},
                    key=f"{t}-{i}",
                )

        ts = [threading.Thread(target=write, args=(t,)) for t in range(4)]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        got = self.log.read(self.g)
        self.assertEqual(got["problems"], [])
        self.assertEqual(sorted(e["n"] for e in got["events"]), list(range(1, 601)))
        self.assertEqual(len({e["id"] for e in got["events"]}), 600)

    def test_a_game_of_thousands_of_events_reads_fast(self):
        os.makedirs(os.path.dirname(self.path()), exist_ok=True)
        with open(self.path(), "w", encoding="utf-8") as f:
            for i in range(1, 20001):
                f.write(
                    json.dumps(
                        {
                            "n": i,
                            "id": f"e{i}",
                            "type": "game.configured",
                            "v": 1,
                            "at": self.now,
                            "berlin": "",
                            "key": f"k{i}",
                            "data": {"part": "x", "value": i},
                        }
                    )
                    + "\n"
                )
        t0 = time.perf_counter()
        got = self.log.read(self.g)
        took = time.perf_counter() - t0
        self.assertEqual(len(got["events"]), 20000)
        self.assertLess(took, 1.0, f"{took:.2f} s for 20000 events")
        t0 = time.perf_counter()
        self.log.append(
            self.g, "game.locked", {}, key="k20001"
        )  # the first write of this process reads the file once, the next does not
        self.log.append(self.g, "game.archived", {}, key="k20002")
        self.assertLess(time.perf_counter() - t0, 1.0)

    def test_a_game_id_or_a_type_outside_its_pattern_is_refused_and_nothing_is_written_outside_the_folder(
        self,
    ):
        for bad in [
            "../evil",
            "g_ABC",
            "g_",
            "",
            "g_abc/../../x",
            "g_" + "a" * 40,
            None,
        ]:
            with self.assertRaises(ValueError, msg=repr(bad)):
                self.log.append(bad, "game.created", {})
        for bad in ["", "Game.Created", "game created", "x" * 80, None]:
            with self.assertRaises(ValueError, msg=repr(bad)):
                self.log.append(self.g, bad, {})
        with self.assertRaises(ValueError):
            self.log.append(self.g, "game.created", "not a dict")
        with self.assertRaises(ValueError):
            self.log.append(self.g, "game.created", {"x": float("nan")})
        self.assertEqual(os.listdir(self.dir), [])

    def test_a_game_with_no_events_reads_empty(self):
        self.assertEqual(self.log.read(self.g), {"events": [], "problems": []})

    def test_the_log_knows_its_games(self):
        self.log.append("g_one111", "game.created", {"name": "A"})
        self.log.append("g_two222", "game.created", {"name": "B"})
        os.makedirs(os.path.join(self.dir, "not a game"))
        self.assertEqual(self.log.games(), ["g_one111", "g_two222"])

    def test_new_ids_are_short_random_and_never_repeat(self):
        ids = {E.new_game_id() for _ in range(2000)}
        self.assertEqual(len(ids), 2000)
        for i in list(ids)[:50]:
            self.assertRegex(i, E.GAME_ID)


class AfterItsReview(unittest.TestCase):
    """2026-11-20, a fresh review of step 2: each finding with its test."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.now = utc(2026, 11, 20, 17, 30)
        self.log = E.EventLog(self.dir, clock=lambda: self.now)
        self.g = "g_abc123"
        self.file = os.path.join(self.dir, self.g, "events.jsonl")

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def line(self, d):
        os.makedirs(os.path.dirname(self.file), exist_ok=True)
        with open(self.file, "a", encoding="utf-8") as f:
            f.write(json.dumps(d) + "\n")

    def test_two_logs_on_one_folder_lose_nothing_and_number_once(self):
        other = E.EventLog(self.dir, clock=lambda: self.now)

        def write(log, t):
            for i in range(100):
                log.append(
                    self.g,
                    "game.configured",
                    {"part": f"t{t}", "value": i},
                    key=f"{t}-{i}",
                )

        ts = [
            threading.Thread(target=write, args=(self.log if t % 2 else other, t))
            for t in range(4)
        ]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        got = self.log.read(self.g)
        self.assertEqual(got["problems"], [])
        self.assertEqual(sorted(e["n"] for e in got["events"]), list(range(1, 401)))

    def test_a_line_the_reader_skips_still_counts_for_the_next_number_and_its_key(self):
        self.log.append(self.g, "game.created", {"name": "A"})
        self.line(
            {
                "n": 2,
                "id": "f",
                "type": "game.future",
                "v": 1,
                "at": 0,
                "berlin": "",
                "key": "k2",
                "data": {},
            }
        )
        self.line(
            {
                "n": 3,
                "id": "g",
                "type": "game.created",
                "v": 99,
                "at": 0,
                "berlin": "",
                "key": "k3",
                "data": {},
            }
        )
        self.assertEqual(self.log.append(self.g, "game.locked", {})["n"], 4)
        for k in ("k2", "k3"):
            with self.assertRaises(E.KeyConflict, msg=k):
                self.log.append(self.g, "game.archived", {}, key=k)

    def test_an_upgrade_that_fails_is_reported_for_its_line_and_the_game_still_reads_and_writes(
        self,
    ):
        self.line(
            {
                "n": 1,
                "id": "o",
                "type": "game.created",
                "v": 1,
                "at": 0,
                "berlin": "",
                "key": None,
                "data": {},
            }
        )
        real_v, real_up = dict(E.VERSIONS), dict(E.UPGRADES)
        E.VERSIONS["game.created"] = 2
        E.UPGRADES[("game.created", 1)] = lambda d: d["missing"]
        try:
            got = self.log.read(self.g)
            self.assertEqual(got["events"], [])
            self.assertIn("line 1", got["problems"][0])
            self.assertEqual(self.log.append(self.g, "game.locked", {})["n"], 2)
        finally:
            E.VERSIONS.clear(), E.VERSIONS.update(real_v)
            E.UPGRADES.clear(), E.UPGRADES.update(real_up)

    def test_a_caller_changing_what_it_got_back_changes_nothing_the_log_keeps(self):
        ev = self.log.append(
            self.g, "game.created", {"name": "A", "tags": ["x"]}, key="k"
        )
        ev["data"]["name"] = "changed"
        ev["data"]["tags"].append("y")
        again = self.log.append(
            self.g, "game.created", {"name": "A", "tags": ["x"]}, key="k"
        )
        self.assertTrue(again["replayed"])
        again["data"]["tags"].append("z")
        self.assertEqual(
            self.log.append(
                self.g, "game.created", {"name": "A", "tags": ["x"]}, key="k"
            )["data"],
            {"name": "A", "tags": ["x"]},
        )

    def test_a_hand_edited_line_with_a_wrong_number_or_key_is_reported_and_writes_go_on(
        self,
    ):
        self.line(
            {
                "n": True,
                "id": "a",
                "type": "game.created",
                "v": 1,
                "at": 0,
                "berlin": "",
                "key": None,
                "data": {},
            }
        )
        self.line(
            {
                "n": 2,
                "id": "b",
                "type": "game.created",
                "v": 1,
                "at": 0,
                "berlin": "",
                "key": ["a", "list"],
                "data": {},
            }
        )
        self.line(
            {
                "n": 3,
                "id": "c",
                "type": "game.created",
                "v": True,
                "at": 0,
                "berlin": "",
                "key": None,
                "data": {},
            }
        )
        got = self.log.read(self.g)
        self.assertEqual(got["events"], [])
        self.assertEqual(len(got["problems"]), 3)
        self.assertEqual(
            self.log.append(self.g, "game.locked", {}, key="ok")["n"], 4
        )  # line 3's number counts, its version does not read

    def test_a_game_id_with_a_trailing_newline_is_refused(self):
        with self.assertRaises(ValueError):
            self.log.append("g_abc123\n", "game.created", {})

    def test_text_that_is_not_valid_unicode_is_refused_as_not_plain_json(self):
        with self.assertRaises(ValueError) as ctx:
            self.log.append(self.g, "game.created", {"x": "\ud800"})
        self.assertIn("plain JSON", str(ctx.exception))
        self.assertFalse(os.path.exists(self.file))

    def test_a_write_after_the_first_reads_the_file_again_only_when_it_changed(self):
        self.log.append(self.g, "game.created", {"name": "A"})
        calls = []
        real = E.EventLog._parse
        E.EventLog._parse = lambda me, path: (calls.append(path), real(me, path))[1]
        try:
            self.log.append(self.g, "game.locked", {})
            self.assertEqual(calls, [])
            self.line(
                {
                    "n": 3,
                    "id": "h",
                    "type": "game.archived",
                    "v": 1,
                    "at": 0,
                    "berlin": "",
                    "key": None,
                    "data": {},
                }
            )
            self.assertEqual(
                self.log.append(self.g, "game.archived", {})["n"], 4
            )  # another hand changed it: read again
            self.assertEqual(len(calls), 1)
        finally:
            E.EventLog._parse = real

    def test_an_empty_file_a_last_whole_line_without_its_newline_and_a_cut_character(
        self,
    ):
        os.makedirs(os.path.dirname(self.file), exist_ok=True)
        open(self.file, "wb").close()
        self.assertEqual(self.log.read(self.g), {"events": [], "problems": []})
        self.assertEqual(self.log.append(self.g, "game.created", {"name": "é"})["n"], 1)
        with open(self.file, "ab") as f:
            f.write(
                json.dumps(
                    {
                        "n": 2,
                        "id": "w",
                        "type": "game.locked",
                        "v": 1,
                        "at": 0,
                        "berlin": "",
                        "key": None,
                        "data": {},
                    }
                ).encode()
            )
        self.assertEqual([e["n"] for e in self.log.read(self.g)["events"]], [1, 2])
        self.assertEqual(self.log.append(self.g, "game.archived", {})["n"], 3)
        with open(self.file, "ab") as f:
            f.write(
                '{"n": 4, "type": "game.locked", "data": {"x": "é'.encode()[:-1]
            )  # cut inside the é
        got = self.log.read(self.g)
        self.assertEqual([e["n"] for e in got["events"]], [1, 2, 3])
        self.assertEqual(len(got["problems"]), 1)

    def test_a_retry_after_a_restart_answers_the_first_event(self):
        a = self.log.append(self.g, "game.created", {"name": "A"}, key="k")
        again = E.EventLog(self.dir, clock=lambda: self.now + 9000).append(
            self.g, "game.created", {"name": "A"}, key="k"
        )
        self.assertEqual(
            (again["n"], again["at"], again["replayed"]), (a["n"], a["at"], True)
        )


class RetryAfterARestart(unittest.TestCase):
    """2026-11-20, a second fresh review: a retry after a restart, with data a JSON round trip changes (number keys) or keeps
    (nested keys in another order, unicode, floats, big numbers), answers the first event."""

    def test_the_same_request_after_a_restart_answers_the_first_event(self):
        d = tempfile.mkdtemp()
        try:
            data = {
                "b": {"y": 1, "x": [1, 2]},
                "a": "é😀",
                "f": 0.1,
                "big": 2**80,
                10: "ten",
                2: "two",
            }
            first = E.EventLog(d).append("g_abc123", "game.created", data, key="k")
            E._STATE.clear()  # the server restarted
            again = E.EventLog(d).append(
                "g_abc123",
                "game.created",
                {
                    "a": "é😀",
                    2: "two",
                    10: "ten",
                    "f": 0.1,
                    "big": 2**80,
                    "b": {"x": [1, 2], "y": 1},
                },
                key="k",
            )
            self.assertEqual((again["n"], again["replayed"]), (first["n"], True))
        finally:
            shutil.rmtree(d, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()

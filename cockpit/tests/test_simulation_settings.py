"""A simulation's settings (PLAN.md Chapter 2, c2-004): its markets from his list unless he chose, a copy of his account's
rules and the gate numbers kept with it, its windows, style and markets changed while no window was served, and frozen
once one was. Run with: npm run test:server"""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_rounds as TR

import markets
import settings_store
import simulator_courses as C


class Settings(TR.RoundsBase):
    def settings(self, cid, body, key):
        return self.req("POST", f"/api/v1/courses/{cid}/settings", body, key=key)

    def test_a_new_simulation_trades_his_markets_and_keeps_a_copy_of_his_rules(self):
        st, _, c = self.req(
            "POST", "/api/v1/courses", {"name": "Fresh", "style": "day"}, key="fresh-1"
        )
        self.assertEqual(st, 201, c)
        got = C.course(c["id"])
        self.assertEqual(
            got["markets"],
            list(markets.COINS),
            "his list in Settings is empty: every market",
        )
        rules = settings_store.load_settings()
        self.assertEqual(got["rules"]["riskPct"], rules["riskPct"])
        self.assertEqual(got["rules"]["passPct"], rules["account"]["passPct"])
        self.assertEqual(
            got["gates"]["gate4"], {"r_a_trade": 0.2, "trades": 300, "days": 150}
        )

    def test_a_setting_changed_later_never_rewrites_the_copy_it_was_made_with(self):
        c = self.made()
        before = C.course(c["id"])["rules"]
        cur = settings_store.load_settings()["riskPct"]
        st, _, got = self.req(
            "POST", "/api/settings", {"riskPct": cur / 2}
        )  # his Settings, changed the way he changes them
        self.assertEqual(st, 200, got)
        self.assertEqual(
            settings_store.load_settings()["riskPct"], cur / 2, "Settings did change"
        )
        self.assertEqual(
            C.course(c["id"])["rules"],
            before,
            "the simulation keeps the copy it was made with",
        )

    def test_windows_style_and_markets_change_until_the_first_window_then_freeze(self):
        self.days("ETH", ["2024-01-09", "2024-01-10"])
        self.days("BTC", ["2024-01-09", "2024-01-10"])
        c = self.made()
        st, _, got = self.settings(
            c["id"],
            {"style": "swing", "markets": ["ETH"], "sessions": ["london"]},
            "set1",
        )
        self.assertEqual(st, 200, got)
        now = C.course(c["id"])
        self.assertEqual(
            (now["config"]["goal"]["style"], now["markets"]), ("swing", ["ETH"])
        )
        self.assertEqual(now["config"]["windows"]["checkpoints"], ["london"])
        # its markets are the only ones dealt
        st, _, r = self.deal(c["id"], "d1")
        self.assertEqual(st, 201, r)
        self.assertEqual(self.dealt(c["id"])[0], "ETH")
        # a window served: every setting frozen, the simulation as it was
        for i, body in enumerate(
            ({"style": "day"}, {"markets": ["BTC"]}, {"sessions": ["ny_am"]})
        ):
            st, _, got = self.settings(c["id"], body, f"set-after-{i}")
            self.assertEqual(
                (st, got["type"].rsplit("/", 1)[-1]), (409, "frozen"), body
            )
            self.assertIn("Copy the simulation", got["detail"])
        after = C.course(c["id"])
        self.assertEqual(
            (after["config"]["goal"]["style"], after["markets"]), ("swing", ["ETH"])
        )

    def test_a_change_written_after_the_first_window_is_not_taken_by_the_fold(self):
        self.days("ETH", ["2024-01-09"])
        c = self.made()
        st, _, r = self.deal(c["id"], "d1")
        self.assertEqual(st, 201, r)
        # past the route: an event written by hand, or replayed from an older log
        C._write(
            c["id"],
            "by-hand",
            "course.configured",
            {"style": "scalp", "markets": ["ETH"]},
        )
        got = C.course(c["id"])
        self.assertEqual(
            (got["config"]["goal"]["style"], got["markets"]),
            ("day", None),
        )

    def test_a_market_not_on_his_list_or_an_unknown_setting_is_refused(self):
        c = self.made()
        for body in (
            {"markets": ["NOTACOIN"]},
            {"markets": []},
            {"markets": ["ETH", "ETH"]},
            {"colour": "red"},
            {},
        ):
            st, _, got = self.settings(
                c["id"], body, f"bad-{len(str(body))}-{list(body)}"
            )
            self.assertEqual(st, 422, (body, got))
        st, _, got = self.req(
            "POST",
            "/api/v1/courses",
            {"name": "Only ETH", "style": "day", "markets": ["ETH"]},
            key="mk-eth",
        )
        self.assertEqual(st, 201, got)
        self.assertEqual(C.course(got["id"])["markets"], ["ETH"])

    def test_a_simulation_made_before_still_opens_and_trades_every_market(self):
        c = self.made()
        path = C.os.path.join(C.ROOT, c["id"], "events.jsonl")
        import json

        with open(path, encoding="utf-8") as f:
            lines = [json.loads(x) for x in f if x.strip()]
        for e in lines:
            if e["type"] == "course.created":
                for k in ("markets", "rules", "gates"):
                    e["data"].pop(k, None)
        with open(path, "w", encoding="utf-8") as f:
            f.write("".join(json.dumps(e) + "\n" for e in lines))
        C._FOLD.clear()
        C.E._STATE.clear()
        got = C.course(c["id"])
        self.assertIsNotNone(got)
        self.assertIsNone(got["markets"], "made before: every market")


class AddedLater(TR.RoundsBase):
    def add(self, cid, markets, key):
        return self.req(
            "POST", f"/api/v1/courses/{cid}/markets/add", {"markets": markets}, key=key
        )

    def test_a_market_added_after_the_freeze_has_its_days_marked_once_they_are_done(
        self,
    ):
        self.days("ETH", ["2024-01-09"])
        self.days("BTC", ["2024-01-10"])
        st, _, c = self.req(
            "POST",
            "/api/v1/courses",
            {"name": "Grows", "style": "day", "markets": ["ETH"]},
            key="grow-new",
        )
        self.assertEqual(st, 201, c)
        self.problem(
            self.add(c["id"], ["BTC"], "a0"), 409, "not-frozen"
        )  # before day 1: its settings
        st, _, r = self.deal(c["id"], "d1")
        self.assertEqual((st, self.dealt(c["id"])), (201, ("ETH", "2024-01-09")), r)
        self.problem(self.add(c["id"], ["ETH"], "a1"), 422, "invalid")  # traded already
        st, _, got = self.add(c["id"], ["BTC"], "a2")
        self.assertEqual(st, 200, got)
        self.assertEqual(got["markets"], ["BTC", "ETH"])
        self.assertEqual(list(got["added_later"]), ["BTC"])
        # its next day comes from the market added: marked, and said only once the day is done
        st, _, r = self.deal(c["id"], "d2")
        self.assertEqual(st, 201, r)
        self.assertEqual(self.dealt(c["id"]), ("BTC", "2024-01-10"))
        self.assertNotIn(
            "added_later", r, "an open blind day never hints at its market"
        )
        rid = r["id"]
        self.assertTrue(C.course(c["id"])["rounds"][rid]["added_later"])
        st, _, ended = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/rounds/{rid}/end",
            {"why": "Ended by the test."},
            key="end-d2",
        )
        self.assertEqual(st, 200, ended)
        st, _, done = self.req("GET", f"/api/v1/courses/{c['id']}/rounds/{rid}")
        self.assertEqual((done["coin"], done.get("added_later")), ("BTC", True))
        # the day of the market it had from the start is never marked
        first = next(k for k in C.course(c["id"])["rounds"] if k != rid)
        self.assertNotIn("added_later", C.course(c["id"])["rounds"][first])


class PauseAndCopy(TR.RoundsBase):
    def life(self, cid, what, key):
        return self.req("POST", f"/api/v1/courses/{cid}/{what}", {}, key=key)

    def test_a_paused_simulation_deals_no_day_until_resumed(self):
        self.days("BTC", ["2024-01-09", "2024-01-10"])
        c = self.made()
        st, _, got = self.life(c["id"], "pause", "p1")
        self.assertEqual((st, got["paused"]), (200, True), got)
        self.problem(self.life(c["id"], "pause", "p2"), 409, "course-pause")
        self.problem(self.deal(c["id"], "d-paused"), 409, "course-paused")
        lines = {x["id"]: x for x in self.req("GET", "/api/v1/courses")[2]["courses"]}
        self.assertTrue(lines[c["id"]]["paused"], "the list says it is paused")
        st, _, got = self.life(c["id"], "resume", "r1")
        self.assertEqual((st, got["paused"]), (200, False), got)
        st, _, r = self.deal(c["id"], "d-resumed")
        self.assertEqual(st, 201, r)

    def test_a_copy_keeps_the_settings_and_none_of_the_days_and_is_not_frozen(self):
        self.days("ETH", ["2024-01-09", "2024-01-10"])
        st, _, src = self.req(
            "POST",
            "/api/v1/courses",
            {
                "name": "First",
                "style": "swing",
                "sessions": ["london"],
                "markets": ["ETH"],
            },
            key="src-1",
        )
        self.assertEqual(st, 201, src)
        st, _, r = self.deal(src["id"], "d1")
        self.assertEqual(st, 201, r)
        st, _, cp = self.req(
            "POST",
            f"/api/v1/courses/{src['id']}/copy",
            {"name": "First copy"},
            key="cp-1",
        )
        self.assertEqual(st, 201, cp)
        got = C.course(cp["id"])
        self.assertEqual(
            (
                got["config"]["goal"],
                got["config"]["windows"]["checkpoints"],
                got["markets"],
                got["copied_from"],
            ),
            ({"name": "First copy", "style": "swing"}, ["london"], ["ETH"], src["id"]),
        )
        self.assertEqual(got["rounds"], {}, "none of its days")
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cp['id']}/settings",
            {"style": "day"},
            key="cp-set",
        )
        self.assertEqual(st, 200, got)
        # the same key gives the same copy, a name in use is refused
        st, h, again = self.req(
            "POST",
            f"/api/v1/courses/{src['id']}/copy",
            {"name": "First copy"},
            key="cp-1",
        )
        self.assertEqual(
            (again["id"], h.get("Idempotent-Replayed")), (cp["id"], "true")
        )
        self.problem(
            self.req(
                "POST",
                f"/api/v1/courses/{src['id']}/copy",
                {"name": "First"},
                key="cp-2",
            ),
            409,
            "name-taken",
        )


if __name__ == "__main__":
    unittest.main()

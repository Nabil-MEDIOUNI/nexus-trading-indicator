"""The Simulator's games API (/api/v1/games, cockpit/server/simulator_games.py, docs/simulator-plan.md step 3).

A game is created, set part by part while it is a draft, locked once, archived, never deleted. Every write carries an
Idempotency-Key. A change from a tab that has not seen the latest version is refused (If-Match). A locked game is changed by
no route. Every refusal answers in one shape, RFC 9457 problem details. Run with: npm run test:server"""

import json
import os
import shutil
import threading
import time
import urllib.error
import urllib.request

import test_server as base

import simulator_events as E
import simulator_games as G

PROBLEM = "application/problem+json"


class GamesBase(base.ServerCase):
    """The helpers: a request with its headers, a new game, a problem checked. No test of its own."""

    def setUp(self):
        super().setUp()
        shutil.rmtree(
            G.ROOT, ignore_errors=True
        )  # each test starts with no game (the base clears files only)
        E._STATE.clear()
        G._FOLD.clear()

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

    def create(self, name="Day trading v1", key=None):
        st, h, g = self.req(
            "POST",
            "/api/v1/games",
            {"name": name, "style": "day"},
            key=key or f"new-{name}-{time.time_ns()}",
        )
        self.assertEqual(st, 201, g)
        return g, h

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


class Games(GamesBase):
    # ---- creating
    def test_a_new_game_is_a_draft_with_the_first_games_settings_and_its_address(self):
        g, h = self.create()
        self.assertRegex(g["id"], G.GAME_ID)
        self.assertEqual(g["status"], "draft")
        self.assertEqual(
            g["config"]["goal"], {"name": "Day trading v1", "style": "day"}
        )
        self.assertEqual(
            g["config"]["markets"]["learning"],
            ["BTC", "ETH", "SOL", "XRP", "LTC", "DOGE", "ADA", "XLM", "SUI", "LINK"],
        )
        self.assertEqual(
            g["config"]["days"],
            {
                "readable_pct": 80,
                "sealed_months": 12,
                "watched_live_from": None,
                "weekends": False,
            },
        )
        self.assertEqual(g["config"]["graduation"], {"pass_within_days": 21})
        self.assertEqual(sorted(g["config"]), sorted(G.PARTS))
        self.assertEqual(len(G.PARTS), 11)
        self.assertEqual(h["Location"], f"/api/v1/games/{g['id']}")
        self.assertEqual(h["ETag"], f'"{g["version"]}"')

    def test_a_write_without_its_idempotency_key_is_refused(self):
        self.problem(
            self.req("POST", "/api/v1/games", {"name": "A", "style": "day"}),
            400,
            "idempotency-key-missing",
        )
        self.assertEqual(self.req("GET", "/api/v1/games")[2]["games"], [])

    def test_a_double_click_and_a_retry_make_one_game_and_a_reused_key_for_another_game_is_refused(
        self,
    ):
        out = []
        ts = [
            threading.Thread(
                target=lambda: out.append(
                    self.req(
                        "POST",
                        "/api/v1/games",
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
        self.assertEqual(len(self.req("GET", "/api/v1/games")[2]["games"]), 1)
        self.assertEqual(
            sum(1 for r in out if r[1].get("Idempotent-Replayed") == "true"), 4
        )
        self.problem(
            self.req(
                "POST", "/api/v1/games", {"name": "B", "style": "day"}, key="click"
            ),
            422,
            "idempotency-key-reused",
        )

    def test_a_name_is_1_to_28_characters_its_spaces_trimmed_and_not_the_name_of_another_active_game(
        self,
    ):
        for bad in ["", "   ", "x" * 29, None, 5]:
            p = self.problem(
                self.req(
                    "POST",
                    "/api/v1/games",
                    {"name": bad, "style": "day"},
                    key=f"n{bad!r}",
                ),
                422,
                "invalid",
            )
            self.assertEqual(p["errors"][0]["pointer"], "/name")
        g, _ = self.create("  Day trading v1  ")
        self.assertEqual(g["config"]["goal"]["name"], "Day trading v1")
        self.problem(
            self.req(
                "POST",
                "/api/v1/games",
                {"name": "day trading V1", "style": "day"},
                key="dup",
            ),
            409,
            "name-taken",
        )
        self.problem(
            self.req("POST", "/api/v1/games", {"name": "A", "style": "lazy"}, key="st"),
            422,
            "invalid",
        )

    def test_a_body_that_is_not_json_and_an_unknown_game_are_refused(self):
        self.problem(
            self.req("POST", "/api/v1/games", raw=b"{nope", key="x"),
            400,
            "body-not-json",
        )
        self.problem(
            self.req("GET", "/api/v1/games/g_nothere00"), 404, "game-not-found"
        )
        self.problem(
            self.req("GET", "/api/v1/games/..%2F..%2Fsettings"), 404, "game-not-found"
        )
        self.problem(self.req("GET", "/api/v1/nothing"), 404, "not-found")

    # ---- the list
    def test_the_list_holds_every_game_in_the_order_made_with_its_status_and_level(
        self,
    ):
        a, _ = self.create("A")
        b, _ = self.create("B")
        self.req(
            "POST",
            f"/api/v1/games/{a['id']}/archive",
            {},
            key="ar",
            match=f'"{a["version"]}"',
        )
        games = self.req("GET", "/api/v1/games")[2]["games"]
        self.assertEqual(
            [(x["name"], x["status"], x["level"]) for x in games],
            [("A", "archived", 1), ("B", "draft", 1)],
        )
        self.assertNotIn(
            "config", games[0]
        )  # the list is light: the parts come with one game

    # ---- setting a part
    def test_a_draft_takes_each_part_checked_value_by_value(self):
        g, _ = self.create()
        st, h, g2 = self.req(
            "PUT",
            f"/api/v1/games/{g['id']}/config/days",
            {
                "readable_pct": 90,
                "sealed_months": 12,
                "watched_live_from": "2026-10-01",
                "weekends": True,
            },
            key="d1",
        )
        self.assertEqual(st, 200, g2)
        self.assertEqual(g2["config"]["days"]["readable_pct"], 90)
        self.assertEqual(g2["version"], g["version"] + 1)
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["config"]["days"][
                "watched_live_from"
            ],
            "2026-10-01",
        )
        for part, value, pointer in [
            (
                "days",
                {
                    "readable_pct": 101,
                    "sealed_months": 12,
                    "watched_live_from": None,
                    "weekends": False,
                },
                "/readable_pct",
            ),
            (
                "days",
                {
                    "readable_pct": 80,
                    "sealed_months": 12,
                    "watched_live_from": "2026-13-40",
                    "weekends": False,
                },
                "/watched_live_from",
            ),
            (
                "days",
                {"readable_pct": 80, "sealed_months": 12, "watched_live_from": None},
                "/weekends",
            ),
            (
                "days",
                {
                    "readable_pct": 80,
                    "sealed_months": 12,
                    "watched_live_from": None,
                    "weekends": False,
                    "extra": 1,
                },
                "/extra",
            ),
            (
                "days",
                {
                    "readable_pct": True,
                    "sealed_months": 12,
                    "watched_live_from": None,
                    "weekends": False,
                },
                "/readable_pct",
            ),
            ("markets", {"learning": ["BTC", "NOPE"], "test": []}, "/learning/1"),
            ("markets", {"learning": [], "test": []}, "/learning"),
            ("markets", {"learning": ["BTC", "BTC"], "test": []}, "/learning/1"),
            ("markets", {"learning": ["BTC"], "test": ["BTC"]}, "/test/0"),
            (
                "chart",
                {"timeframes": [], "indicators": ["fvg"], "drawing": ["ray"]},
                "/timeframes",
            ),
            (
                "account",
                {
                    "size": 5000,
                    "pass_pct": 10,
                    "floor_pct": 6,
                    "day_loss_pct": 3,
                    "risk_pct": 0,
                },
                "/risk_pct",
            ),
        ]:
            p = self.problem(
                self.req(
                    "PUT",
                    f"/api/v1/games/{g['id']}/config/{part}",
                    value,
                    key=f"{part}{pointer}",
                ),
                422,
                "invalid",
            )
            self.assertEqual(p["errors"][0]["pointer"], pointer, (part, value))
        self.problem(
            self.req("PUT", f"/api/v1/games/{g['id']}/config/nothing", {}, key="np"),
            404,
            "part-not-found",
        )
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["config"]["days"][
                "readable_pct"
            ],
            90,
        )  # no refusal wrote anything

    def test_every_part_takes_its_default_back(self):
        g, _ = self.create()
        for part, value in G.first_game("x")["config"].items():
            if part == "goal":
                continue
            st, _, body = self.req(
                "PUT", f"/api/v1/games/{g['id']}/config/{part}", value, key=f"p-{part}"
            )
            self.assertEqual(st, 200, (part, body))

    def test_a_change_from_a_tab_that_has_not_seen_the_latest_version_is_refused(self):
        g, _ = self.create()
        v = f'"{g["version"]}"'
        ok = self.req(
            "PUT",
            f"/api/v1/games/{g['id']}/config/graduation",
            {"pass_within_days": 14},
            key="t1",
            match=v,
        )
        self.assertEqual(ok[0], 200)
        self.problem(
            self.req(
                "PUT",
                f"/api/v1/games/{g['id']}/config/graduation",
                {"pass_within_days": 30},
                key="t2",
                match=v,
            ),
            412,
            "version-changed",
        )
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["config"]["graduation"][
                "pass_within_days"
            ],
            14,
        )

    # ---- the lock
    def test_the_lock_needs_the_version_seen_and_holds_against_every_route(self):
        g, _ = self.create()
        gid = g["id"]
        self.problem(
            self.req("POST", f"/api/v1/games/{gid}/lock", {}, key="l0"),
            428,
            "version-required",
        )
        st, h, locked = self.req(
            "POST", f"/api/v1/games/{gid}/lock", {}, key="l1", match=f'"{g["version"]}"'
        )
        self.assertEqual((st, locked["status"]), (200, "locked"))
        self.assertTrue(locked["locked_at"])
        again = self.req(
            "POST", f"/api/v1/games/{gid}/lock", {}, key="l1", match=f'"{g["version"]}"'
        )
        self.assertEqual((again[0], again[1].get("Idempotent-Replayed")), (200, "true"))
        v = f'"{locked["version"]}"'
        for res in [
            self.req(
                "PUT",
                f"/api/v1/games/{gid}/config/days",
                G.first_game("x")["config"]["days"],
                key="c1",
            ),
            self.req(
                "PUT",
                f"/api/v1/games/{gid}/config/goal",
                {"name": "Other", "style": "day"},
                key="c2",
                match=v,
            ),
            self.req("POST", f"/api/v1/games/{gid}/lock", {}, key="l2", match=v),
        ]:
            self.problem(res, 409, "game-locked")
        self.problem(
            self.req("DELETE", f"/api/v1/games/{gid}"), 405, "method-not-allowed"
        )
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{gid}")[2]["config"], locked["config"]
        )

    def test_an_archived_game_is_read_never_changed_and_its_name_is_free_again(self):
        g, _ = self.create("A")
        st, _, ar = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/archive",
            {},
            key="a1",
            match=f'"{g["version"]}"',
        )
        self.assertEqual((st, ar["status"]), (200, "archived"))
        v = f'"{ar["version"]}"'
        self.problem(
            self.req(
                "PUT",
                f"/api/v1/games/{g['id']}/config/graduation",
                {"pass_within_days": 9},
                key="a2",
                match=v,
            ),
            409,
            "game-archived",
        )
        self.problem(
            self.req("POST", f"/api/v1/games/{g['id']}/lock", {}, key="a3", match=v),
            409,
            "game-archived",
        )
        self.problem(
            self.req("POST", f"/api/v1/games/{g['id']}/archive", {}, key="a4", match=v),
            409,
            "game-archived",
        )
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["status"], "archived"
        )
        self.create("A")  # the name of an archived game is free

    # ---- speed
    def test_fifty_games_list_fast_and_one_game_of_hundreds_of_events_reads_fast(self):
        ids = [self.create(f"G{i}")[0]["id"] for i in range(50)]
        big = ids[0]
        for i in range(400):
            st = self.req(
                "PUT",
                f"/api/v1/games/{big}/config/graduation",
                {"pass_within_days": 7 + i % 50},
                key=f"b{i}",
            )[0]
            self.assertEqual(
                st, 200
            )  # every write landed: the game below holds 401 events
        self.req("GET", "/api/v1/games")
        t0 = time.perf_counter()
        for _ in range(10):
            st, _, body = self.req("GET", "/api/v1/games")
        took = (time.perf_counter() - t0) / 10
        self.assertEqual(len(body["games"]), 50)
        self.assertLess(took, 0.15, f"{took * 1000:.0f} ms a list of 50 games")
        t0 = time.perf_counter()
        self.req("GET", f"/api/v1/games/{big}")
        self.assertLess(time.perf_counter() - t0, 0.25)


class GamesAfterTheReview(GamesBase):
    """2026-11-20, a fresh review of step 3: each finding with its test."""

    def test_a_body_sent_with_lock_or_archive_never_spoils_the_next_request_on_the_connection(
        self,
    ):
        import http.client

        g, _ = self.create()
        host, port = self.api.base.replace("http://", "").split(":")
        c = http.client.HTTPConnection(host, int(port), timeout=10)
        try:
            c.request(
                "POST",
                f"/api/v1/games/{g['id']}/archive",
                body=b'{"x": 1}',
                headers={
                    "Content-Type": "application/json",
                    "Idempotency-Key": "ar1",
                    "If-Match": f'"{g["version"]}"',
                },
            )
            r = c.getresponse()
            r.read()
            self.assertEqual(r.status, 200)
            c.request("GET", "/api/v1/games")
            r = c.getresponse()
            body = r.read()
            self.assertEqual(
                (r.status, r.getheader("Content-Type")), (200, "application/json")
            )
            self.assertEqual(json.loads(body)["games"][0]["status"], "archived")
        finally:
            c.close()

    def test_one_name_is_never_taken_twice_at_once(self):
        a, _ = self.create("A")
        b, _ = self.create("B")
        for trial in range(6):
            name = f"Same {trial}"
            out = []
            jobs = [
                lambda: out.append(
                    self.req(
                        "PUT",
                        f"/api/v1/games/{a['id']}/config/goal",
                        {"name": name, "style": "day"},
                        key=f"ra{trial}",
                    )[0]
                ),
                lambda: out.append(
                    self.req(
                        "PUT",
                        f"/api/v1/games/{b['id']}/config/goal",
                        {"name": name, "style": "day"},
                        key=f"rb{trial}",
                    )[0]
                ),
                lambda: out.append(
                    self.req(
                        "POST",
                        "/api/v1/games",
                        {"name": name, "style": "day"},
                        key=f"rc{trial}",
                    )[0]
                ),
            ]
            ts = [threading.Thread(target=j) for j in jobs]
            for t in ts:
                t.start()
            for t in ts:
                t.join()
            self.assertEqual(sorted(out).count(409), 2, (trial, out))
            names = [
                x["name"]
                for x in self.req("GET", "/api/v1/games")[2]["games"]
                if x["status"] != "archived"
            ]
            self.assertEqual(names.count(name), 1, names)
            for gid, k in (
                (a["id"], "A"),
                (b["id"], "B"),
            ):  # free the name for the next trial
                self.req(
                    "PUT",
                    f"/api/v1/games/{gid}/config/goal",
                    {"name": f"{k}{trial}", "style": "day"},
                    key=f"free{k}{trial}",
                )
            for x in self.req("GET", "/api/v1/games")[2]["games"]:
                if x["name"] == name and x["status"] == "draft":
                    self.req(
                        "POST",
                        f"/api/v1/games/{x['id']}/archive",
                        {},
                        key=f"arc{trial}",
                    )

    def test_one_odd_event_never_breaks_the_list_or_its_game(self):
        g, _ = self.create("A")
        self.create("B")
        E.EventLog(G.ROOT).append(
            g["id"], "game.configured", {"value": 1}, key="odd"
        )  # a configured event with no part
        st, _, body = self.req("GET", "/api/v1/games")
        self.assertEqual(st, 200)
        self.assertEqual(sorted(x["name"] for x in body["games"]), ["A", "B"])
        self.assertEqual(self.req("GET", f"/api/v1/games/{g['id']}")[0], 200)

    def test_a_name_that_is_not_valid_unicode_is_a_refused_name(self):
        p = self.problem(
            self.req(
                "POST",
                "/api/v1/games",
                raw=b'{"name": "\ud800x", "style": "day"}',
                key="sur",
            ),
            422,
            "invalid",
        )
        self.assertEqual(p["errors"][0]["pointer"], "/name")

    def test_a_body_nested_too_deep_is_a_400_problem(self):
        self.problem(
            self.req("POST", "/api/v1/games", raw=b"[" * 100000, key="deep"),
            400,
            "body-not-json",
        )

    def test_every_refusal_of_the_api_is_a_problem_even_the_ones_the_server_makes_before_it(
        self,
    ):
        self.problem(self.req("GET", "/api/v1"), 404, "not-found")
        self.problem(
            self.req("PATCH", "/api/v1/games", {}, key="p"), 405, "method-not-allowed"
        )
        # a body over the limit: refused by its size before it is read (the server closes the connection after)
        import http.client

        host, port = self.api.base.replace("http://", "").split(":")
        c = http.client.HTTPConnection(host, int(port), timeout=10)
        try:
            c.putrequest("POST", "/api/v1/games")
            c.putheader("Content-Type", "application/json")
            c.putheader("Idempotency-Key", "big")
            c.putheader("Content-Length", str(13 * 1024 * 1024))
            c.endheaders()
            r = c.getresponse()
            self.assertEqual(
                (r.status, (r.getheader("Content-Type") or "")[: len(PROBLEM)]),
                (413, PROBLEM),
            )
            r.read()
        finally:
            c.close()
        r = urllib.request.Request(self.api.base + "/api/v1/games", method="HEAD")
        with urllib.request.urlopen(r, timeout=10) as res:
            self.assertEqual(
                (res.status, res.headers.get("Content-Type")), (200, "application/json")
            )

    def test_a_choice_of_numbers_takes_whole_numbers_only(self):
        g, _ = self.create()
        acc = dict(G.first_game("x")["config"]["account"], size=5000.0)
        p = self.problem(
            self.req("PUT", f"/api/v1/games/{g['id']}/config/account", acc, key="f1"),
            422,
            "invalid",
        )
        self.assertEqual(p["errors"][0]["pointer"], "/size")

    def test_a_field_name_in_a_pointer_is_escaped(self):
        g, _ = self.create()
        p = self.problem(
            self.req(
                "PUT",
                f"/api/v1/games/{g['id']}/config/graduation",
                {"pass_within_days": 21, "a/b~c": 1},
                key="esc",
            ),
            422,
            "invalid",
        )
        self.assertEqual(p["errors"][0]["pointer"], "/a~1b~0c")

    def test_a_retried_change_answers_the_first_and_two_lock_clicks_lock_once(self):
        g, _ = self.create()
        one = self.req(
            "PUT",
            f"/api/v1/games/{g['id']}/config/graduation",
            {"pass_within_days": 30},
            key="same",
        )
        two = self.req(
            "PUT",
            f"/api/v1/games/{g['id']}/config/graduation",
            {"pass_within_days": 30},
            key="same",
        )
        self.assertEqual(
            (one[0], two[0], two[1].get("Idempotent-Replayed")), (200, 200, "true")
        )
        self.assertEqual(two[2]["version"], one[2]["version"])
        v = f'"{one[2]["version"]}"'
        out = []
        ts = [
            threading.Thread(
                target=lambda k=k: out.append(
                    self.req(
                        "POST", f"/api/v1/games/{g['id']}/lock", {}, key=k, match=v
                    )[0]
                )
            )
            for k in ("x", "y")
        ]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        self.assertEqual(sorted(out)[0], 200)
        self.assertIn(sorted(out)[1], (409, 412))
        events = E.EventLog(G.ROOT).read(g["id"])["events"]
        self.assertEqual([e["type"] for e in events].count("game.locked"), 1)


class GamesAfterTheSecondReview(GamesBase):
    """2026-11-20, a second fresh review of step 3: each finding with its test."""

    def odd(self, gid, line):
        path = os.path.join(G.ROOT, gid, "events.jsonl")
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(line) + "\n")

    def test_no_hand_edited_event_ever_breaks_the_list_create_or_the_lock(self):
        g, _ = self.create("A")
        n = g["version"]
        for d in [
            {"type": "game.configured", "data": {"part": "goal", "value": {}}},
            {
                "type": "game.configured",
                "data": {"part": "goal", "value": {"name": 5, "style": "day"}},
            },
            {"type": "game.configured", "data": {"part": "days", "value": "x"}},
            {
                "type": "game.created",
                "data": {"config": {"goal": {"name": "Z", "style": "day"}}},
            },
        ]:
            n += 1
            self.odd(
                g["id"],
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
        os.makedirs(os.path.join(G.ROOT, "g_handmade00"))
        self.odd(
            "g_handmade00",
            {
                "n": 1,
                "id": "h",
                "type": "game.created",
                "v": 1,
                "at": "soon",
                "berlin": "",
                "key": None,
                "data": G.first_game("Hand"),
            },
        )
        st, _, body = self.req("GET", "/api/v1/games")
        self.assertEqual(st, 200, body)
        self.assertEqual([x["name"] for x in body["games"]], ["A"])
        self.assertEqual(self.req("GET", f"/api/v1/games/{g['id']}")[2]["name"], "A")
        self.create("B")
        # the passed over events never move the game's version: the lock takes the one the game shows
        v = self.req("GET", f"/api/v1/games/{g['id']}")[2]["version"]
        self.assertEqual(v, g["version"])
        lock = self.req(
            "POST", f"/api/v1/games/{g['id']}/lock", {}, key="l", match=f'"{v}"'
        )
        self.assertEqual(lock[0], 200, lock[2])

    def test_a_second_created_event_never_unlocks_a_game(self):
        g, _ = self.create("A")
        locked = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/lock",
            {},
            key="l",
            match=f'"{g["version"]}"',
        )[2]
        self.odd(
            g["id"],
            {
                "n": locked["version"] + 1,
                "id": "x",
                "type": "game.created",
                "v": 1,
                "at": 5,
                "berlin": "",
                "key": None,
                "data": G.first_game("A"),
            },
        )
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["status"], "locked"
        )

    def test_options_and_an_unknown_method_answer_as_problems(self):
        self.problem(self.req("OPTIONS", "/api/v1/games"), 405, "method-not-allowed")
        self.problem(self.req("FOO", "/api/v1/games"), 501, "method-not-known")

    def test_the_lock_needs_a_real_version_and_a_list_of_versions_matches_when_one_does(
        self,
    ):
        g, _ = self.create("A")
        self.problem(
            self.req(
                "POST", f"/api/v1/games/{g['id']}/lock", {}, key="star", match="*"
            ),
            428,
            "version-required",
        )
        ok = self.req(
            "PUT",
            f"/api/v1/games/{g['id']}/config/graduation",
            {"pass_within_days": 20},
            key="lst",
            match=f'"0", "{g["version"]}"',
        )
        self.assertEqual(ok[0], 200)

    def test_a_refusal_never_echoes_a_huge_value_or_lists_without_end(self):
        g, _ = self.create("A")
        st, _, body = self.req(
            "PUT",
            f"/api/v1/games/{g['id']}/config/markets",
            {"learning": ["x" * 5000] + ["NOPE"] * 5000, "test": []},
            key="huge",
        )
        self.assertEqual(st, 422)
        self.assertLessEqual(len(body["errors"]), 20)
        self.assertLess(len(json.dumps(body)), 4000)

    def test_more_values_checked(self):
        g, _ = self.create("A")
        acc = dict(G.first_game("x")["config"]["account"], floor_pct=1, day_loss_pct=10)
        p = self.problem(
            self.req("PUT", f"/api/v1/games/{g['id']}/config/account", acc, key="acc"),
            422,
            "invalid",
        )
        self.assertEqual(p["errors"][0]["pointer"], "/day_loss_pct")
        for i, bad in enumerate(["\u200b", "a\x00b", "a\nb", "\u202e"]):
            p = self.problem(
                self.req(
                    "POST",
                    "/api/v1/games",
                    {"name": bad, "style": "day"},
                    key=f"bad{i}",
                ),
                422,
                "invalid",
            )
            self.assertEqual(p["errors"][0]["pointer"], "/name")
        p = self.problem(
            self.req(
                "POST", "/api/v1/games", {"name": "C", "Style": "scalp"}, key="unk"
            ),
            422,
            "invalid",
        )
        self.assertEqual(p["errors"][0]["pointer"], "/Style")
        cfg = self.req("GET", f"/api/v1/games/{g['id']}")[2]["config"]
        self.assertEqual(cfg["windows"]["context"], ["asia"])
        self.assertIn(cfg["mastery"]["confidence_steps"], (2, 3, 5))

    def test_a_locked_game_refuses_every_part_and_every_refusal_is_a_problem(self):
        g, _ = self.create("A")
        locked = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/lock",
            {},
            key="l",
            match=f'"{g["version"]}"',
        )[2]
        for part, value in G.first_game("A")["config"].items():
            self.problem(
                self.req(
                    "PUT",
                    f"/api/v1/games/{g['id']}/config/{part}",
                    value,
                    key=f"lk-{part}",
                ),
                409,
                "game-locked",
            )
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["config"], locked["config"]
        )
        r = urllib.request.Request(
            self.api.base + "/api/v1/games",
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
        real = G.games
        G.games = lambda: 1 / 0
        try:
            self.problem(self.req("GET", "/api/v1/games"), 500, "internal")
        finally:
            G.games = real


if __name__ == "__main__":
    import unittest

    unittest.main()


class Systems(GamesBase):
    """Step 6: a game that graduated is a system, read at /api/v1/systems. No route writes the graduation (level 9 will):
    the tests write its event the way the game will."""

    def graduate(self, gid):
        G._write(gid, f"grad-{gid}", "game.graduated", {})

    def locked(self, name):
        g, _ = self.create(name)
        st, _, lk = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/lock",
            {},
            key=f"l-{name}",
            match=f'"{g["version"]}"',
        )
        self.assertEqual(st, 200, lk)
        return lk

    def test_a_locked_game_that_graduates_is_a_system_and_only_it_is_listed(self):
        a = self.locked("A")
        self.locked("B")
        self.create("C")
        self.assertEqual(self.req("GET", "/api/v1/systems")[2], {"systems": []})
        self.graduate(a["id"])
        g = self.req("GET", f"/api/v1/games/{a['id']}")[2]
        self.assertEqual(g["status"], "graduated")
        self.assertTrue(g["graduated_at"])
        st, _, body = self.req("GET", "/api/v1/systems")
        self.assertEqual(st, 200)
        self.assertEqual([s["id"] for s in body["systems"]], [a["id"]])
        st, _, one = self.req("GET", f"/api/v1/systems/{a['id']}")
        self.assertEqual((st, one["name"]), (200, "A"))

    def test_a_draft_never_graduates_and_a_graduated_game_is_never_changed(self):
        d, _ = self.create("Draft")
        self.graduate(d["id"])  # an event out of order is passed over
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{d['id']}")[2]["status"], "draft"
        )
        self.problem(
            self.req("GET", f"/api/v1/systems/{d['id']}"), 404, "system-not-found"
        )
        self.problem(
            self.req("GET", "/api/v1/systems/g_nosuchgame"), 404, "system-not-found"
        )
        a = self.locked("Grad")
        self.graduate(a["id"])
        v = f'"{self.req("GET", f"/api/v1/games/{a['id']}")[2]["version"]}"'
        self.problem(
            self.req(
                "PUT",
                f"/api/v1/games/{a['id']}/config/graduation",
                {"pass_within_days": 9},
                key="g2",
                match=v,
            ),
            409,
            "game-graduated",
        )
        self.problem(
            self.req("POST", f"/api/v1/games/{a['id']}/lock", {}, key="g3", match=v),
            409,
            "game-graduated",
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
            "/systems/ABC/live",  # an id of another shape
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
            "/systems/g_abcdef12/live",
            "/systems/g_abcdef12/backtest/trade/x",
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
            self.assertEqual(json.loads(r.read()), {"available": False})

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


class SpeedBudgets(GamesBase):
    """The goal sheet's check 8, with the budgets written before the first measurement (ledger, 2026-11-21): the list of 50
    games cold 400 ms and cached 60 ms, one game of 20,000 events cold 1,500 ms and cached 60 ms. Cold: every cache cleared."""

    def cold(self):
        E._STATE.clear()
        G._FOLD.clear()

    def timed(self, path):
        t0 = time.perf_counter()
        st, _, body = self.req("GET", path)
        self.assertEqual(st, 200)
        return (time.perf_counter() - t0) * 1000, body

    def test_fifty_games_and_one_of_twenty_thousand_events_within_their_budgets(self):
        ids = [self.create(f"Speed {i}")[0]["id"] for i in range(50)]
        big = ids[0]
        path = os.path.join(G.ROOT, big, "events.jsonl")
        with open(
            path, "a", encoding="utf-8"
        ) as f:  # a long played game: 20,000 changes, each a whole event line
            for n in range(2, 20002):
                ev = {
                    "n": n,
                    "id": f"e{n}_speed000",
                    "type": "game.configured",
                    "v": 1,
                    "at": 1_800_000_000_000 + n,
                    "berlin": "2027-01-15T09:00:00+01:00",
                    "key": f"speed-{n}",
                    "data": {
                        "part": "graduation",
                        "value": {"pass_within_days": 7 + n % 50},
                    },
                }
                f.write(json.dumps(ev) + "\n")
        self.cold()
        ms, body = self.timed("/api/v1/games")
        self.assertEqual(len(body["games"]), 50)
        self.assertLess(ms, 400, f"the list of 50 games, cold: {ms:.0f} ms")
        ms, _ = self.timed("/api/v1/games")
        self.assertLess(ms, 60, f"the list of 50 games, cached: {ms:.0f} ms")
        self.cold()
        ms, g = self.timed(f"/api/v1/games/{big}")
        self.assertEqual(g["version"], 20001)
        self.assertEqual(g["config"]["graduation"]["pass_within_days"], 7 + 20001 % 50)
        self.assertLess(ms, 1500, f"a game of 20,000 events, cold: {ms:.0f} ms")
        ms, _ = self.timed(f"/api/v1/games/{big}")
        self.assertLess(ms, 60, f"a game of 20,000 events, cached: {ms:.0f} ms")


class AfterTheSpeedReview(GamesBase):
    """2026-11-21, a fresh review of the speed change: the cache of keys shared the created event with the fold, so a later
    change wrote into it and a retried create was refused."""

    def test_a_create_retried_after_the_game_changed_is_still_its_first_answer(self):
        st, _, g = self.req(
            "POST", "/api/v1/games", {"name": "Alpha", "style": "day"}, key="K1"
        )
        self.assertEqual(st, 201)
        st, _, _ = self.req(
            "PUT",
            f"/api/v1/games/{g['id']}/config/graduation",
            {"pass_within_days": 30},
            key="K2",
        )
        self.assertEqual(st, 200)
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["config"]["graduation"],
            {"pass_within_days": 30},
        )
        st, h, again = self.req(
            "POST", "/api/v1/games", {"name": "Alpha", "style": "day"}, key="K1"
        )
        self.assertIn(st, (200, 201), again)
        self.assertEqual(h.get("Idempotent-Replayed"), "true")
        self.assertEqual(again["id"], g["id"])

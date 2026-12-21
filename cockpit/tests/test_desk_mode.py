"""The desk without the Simulator (server/desk_mode.py, the trader, 21 Dec 2026): with the Simulator off in Settings, home and
the addresses of before open the desk system's pages, /api/v1/systems lists the desk system, and /desk.js tells the page.
With it on, everything is as before. Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import http.client
import json

import desk_mode
import settings_store


class DeskMode(base.ServerCase):
    def raw(self, path):
        """(status, Location, body) of one GET, redirects not followed."""
        host, port = self.httpd.server_address[:2]
        c = http.client.HTTPConnection(host, port, timeout=10)
        try:
            c.request("GET", path)
            r = c.getresponse()
            return r.status, r.getheader("Location"), r.read()
        finally:
            c.close()

    def turn(self, shown):
        status, _ = self.api.call("POST", "/api/settings", {"simulator": shown})
        self.assertEqual(status, 200)

    def test_off_home_and_the_simulator_open_the_desk_live(self):
        self.turn(False)
        for p in (
            "/",
            "/simulator",
            "/simulator/new",
            "/search",
            "/systems",
            "/systems/zz",
        ):
            status, to, _ = self.raw(p)
            self.assertEqual((status, to), (302, desk_mode.HOME), p)
        status, to, _ = self.raw("/?x=1")
        self.assertEqual(to, desk_mode.HOME + "?x=1")

    def test_off_an_address_of_before_keeps_its_page(self):
        self.turn(False)
        for p in ("/live", "/backtest", "/accounts", "/live/trade/BTCUSD-1"):
            status, to, _ = self.raw(p)
            self.assertEqual((status, to), (302, "/systems/c_nexusdesk" + p), p)

    def test_off_the_desk_pages_and_the_tools_answer_with_the_app(self):
        self.turn(False)
        for p in (
            "/systems/c_nexusdesk/live",
            "/systems/c_nexusdesk/statistics",
            "/trials",
            "/chart",
            "/settings",
            "/help",
        ):
            status, _, _ = self.raw(p)
            self.assertEqual(status, 200, p)

    def test_off_the_desk_system_is_listed_and_read(self):
        self.turn(False)
        status, body = self.api.call("GET", "/api/v1/systems")
        self.assertEqual(status, 200)
        self.assertEqual(body["systems"][0]["id"], desk_mode.DESK_ID)
        status, one = self.api.call("GET", "/api/v1/systems/" + desk_mode.DESK_ID)
        self.assertEqual((status, one["name"]), (200, "Nexus"))

    def test_the_page_is_told_the_mode(self):
        self.turn(False)
        _, _, body = self.raw("/desk.js")
        self.assertIn(json.dumps(desk_mode.DESK_ID), body.decode())
        self.assertIn("desk-mode", body.decode())
        self.turn(True)
        _, _, body = self.raw("/desk.js")
        self.assertEqual(body.decode().strip(), "window.NEXUS_DESK = '';")

    def test_on_everything_is_as_before(self):
        self.turn(True)
        status, to, _ = self.raw("/live")
        self.assertEqual((status, to), (302, "/simulator"))
        status, _, _ = self.raw("/simulator")
        self.assertEqual(status, 200)
        status, body = self.api.call("GET", "/api/v1/systems")
        self.assertNotIn(desk_mode.DESK_ID, [x["id"] for x in body["systems"]])
        status, _ = self.api.call("GET", "/api/v1/systems/" + desk_mode.DESK_ID)
        self.assertEqual(status, 404)

    def test_the_default_hides_the_simulator(self):
        # the default as the trader's server reads it: no NEXUS_SIMULATOR
        import importlib
        import os

        was = os.environ.pop("NEXUS_SIMULATOR", None)
        try:
            importlib.reload(settings_store)
            self.assertFalse(settings_store.SETTINGS_DEFAULTS["simulator"])
        finally:
            if was is not None:
                os.environ["NEXUS_SIMULATOR"] = was
            importlib.reload(settings_store)


if __name__ == "__main__":
    import unittest

    unittest.main()

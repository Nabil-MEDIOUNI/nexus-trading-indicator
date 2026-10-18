"""The notes of the day on the Journal (D148): one text per Berlin day in `data/notes.json`, read and written through
`/api/notes`, an empty text removes the day, a bad day or a long text is refused. Run with: npm run test:server"""

import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server


class Notes(base.ServerCase):
    def setUp(self):
        super().setUp()
        p = os.path.join(server.JOURNAL_DIR, "notes.json")
        if os.path.exists(p):
            os.remove(p)

    def test_read_write_clear_and_refusals(self):
        status, got = self.api.call("GET", "/api/notes?day=2026-10-18")
        self.assertEqual((status, got), (200, {"day": "2026-10-18", "text": ""}))
        status, got = self.api.call(
            "POST",
            "/api/notes",
            {"day": "2026-10-18", "text": "Watch SOL after London."},
        )
        self.assertEqual(status, 200)
        status, got = self.api.call("GET", "/api/notes?day=2026-10-18")
        self.assertEqual(got["text"], "Watch SOL after London.")
        # another day is another note
        status, got = self.api.call("GET", "/api/notes?day=2026-10-19")
        self.assertEqual(got["text"], "")
        # an empty text clears the day
        self.api.call("POST", "/api/notes", {"day": "2026-10-18", "text": "  "})
        status, got = self.api.call("GET", "/api/notes?day=2026-10-18")
        self.assertEqual(got["text"], "")
        for bad in (
            {"day": "18.10.2026", "text": "x"},
            {"day": "2026-10-18", "text": "x" * 2001},
            {"day": "2026-10-18"},
            "x",
        ):
            status, _ = self.api.call("POST", "/api/notes", bad)
            self.assertEqual(status, 400, bad)
        status, _ = self.api.call("GET", "/api/notes?day=nope")
        self.assertEqual(status, 400)


if __name__ == "__main__":
    unittest.main()

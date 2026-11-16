"""The books of every idea go to the Backtest page together (research/ideas/lib/post_books.py): the page shows one source and
an import replaces it whole, so idea 2's book must never wipe idea 1's. Run with: npm run test:server"""

import os
import re
import sys
import tempfile
import unittest

import test_server  # noqa: F401  (every server test imports it first, so nothing touches cockpit/data)

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(
    0, os.path.normpath(os.path.join(HERE, "..", "research", "ideas", "lib"))
)
import post_books  # noqa: E402


def idea(root, name, ids):
    os.makedirs(os.path.join(root, name))
    with open(os.path.join(root, name, "book_post.py"), "w", encoding="utf-8") as f:
        f.write(
            "def findings():\n    return ["
            + ", ".join(f"{{'id': '{i}', 'result': {{'exit': 'target'}}}}" for i in ids)
            + "]\n"
        )


class PostBooksTest(unittest.TestCase):
    def test_every_idea_together(self):
        with tempfile.TemporaryDirectory() as root:
            idea(root, "idea-01", ["idea-01|K1|sealed|ETH|1"])
            idea(
                root, "idea-02", ["idea-02|N1|sealed|BTC|2", "idea-02|N1|sealed|BTC|3"]
            )
            got = post_books.books(root)
            self.assertEqual(sorted(got), ["idea-01", "idea-02"])
            self.assertEqual(sum(len(v) for v in got.values()), 3)

    def test_a_playground_posts_beside_the_ideas(self):
        with tempfile.TemporaryDirectory() as root:
            idea(root, "idea-01", ["idea-01|K1|sealed|ETH|1"])
            idea(root, "play-wickless", ["play-wickless|W1|unseen|BTC|2"])
            self.assertEqual(
                sorted(post_books.books(root)), ["idea-01", "play-wickless"]
            )

    def test_a_foreign_id_is_refused(self):
        with tempfile.TemporaryDirectory() as root:
            idea(root, "idea-02", ["idea-01|K1|sealed|ETH|1"])
            with self.assertRaises(ValueError):
                post_books.books(root)

    def test_prices_read_as_on_the_chart(self):
        self.assertEqual(post_books.price(76158.1464285714), "76158.1")
        self.assertEqual(post_books.price(2.123456789), "2.12346")
        self.assertEqual(post_books.price(0.1234567891), "0.123457")
        self.assertEqual(post_books.price(0.00001234), "0.00001234")

    def test_the_real_books_write_short_prices(self):
        for v in post_books.books().values():
            for x in v[:50]:
                for f in x.get("facts", []):
                    for n in re.findall(r"\d+\.\d+", f["text"]):
                        self.assertLessEqual(len(n.replace(".", "").lstrip("0")), 6, n)

    def test_the_real_books_load(self):
        # since the fresh start of 2026-11-16 no idea has a book yet: the real folder loads, and holds no idea 1
        got = post_books.books()
        self.assertIsInstance(got, dict)
        self.assertNotIn("idea-01", got)


if __name__ == "__main__":
    unittest.main()

"""A request body that nests too deep is a bad request, never a server error."""

import io
import unittest

import test_server  # noqa: F401  (first: the temporary data folder)
from http_utils import HttpError, read_json


class DeepBody(unittest.TestCase):
    def test_100000_nested_brackets_are_a_400_and_not_a_500(self):
        body = b"[" * 100000
        with self.assertRaises(HttpError) as e:
            read_json({"Content-Length": str(len(body))}, io.BytesIO(body))
        self.assertEqual(e.exception.status, 400)
        self.assertEqual(e.exception.code, "bad_request")


if __name__ == "__main__":
    unittest.main()

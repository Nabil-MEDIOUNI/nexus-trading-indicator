"""A stand-in for Claude that answers each statement of the translation set with its right condition (CANNOT where the
engine has no fact for it): the score of a perfect translator, for tests/test_translation_set.py."""

import json
import os
import re
import sys

prompt = sys.stdin.read()
line = re.search(r"^LINE: (.*)$", prompt, re.M).group(1)
here = os.path.dirname(os.path.abspath(__file__))
with open(
    os.path.join(here, "..", "..", "tools", "test-world", "translation-set.json"),
    encoding="utf-8",
) as f:
    item = next(x for x in json.load(f)["items"] if x["words"] == line)
print(
    "CANNOT: the engine has no fact for it"
    if item["expected"] is None
    else json.dumps(item["expected"])
)

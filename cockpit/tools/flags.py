"""The flags of Claude's from the command line, through the running server, the one writer of the reviews data.

  python cockpit/tools/flags.py list [--all]          the flags by check (open, fixed and still there; --all: every one)
  python cockpit/tools/flags.py fixed ID... --fix TEXT  mark fixed, with the decision and its test
  python cockpit/tools/flags.py check ID               Claude reads the trade again and says whether it still holds
  python cockpit/tools/flags.py nobug ID... --why TEXT  not a bug, with the reason
  python cockpit/tools/flags.py open ID...             open again

The server is http://localhost:1111 unless NEXUS_URL says otherwise."""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request

URL = os.environ.get("NEXUS_URL", "http://localhost:1111")
LIVE = ("open", "fixed", "still there")


def call(method, path, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        URL + path,
        data=data,
        method=method,
        headers={"content-type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        sys.exit(f"{e.code}: {e.read().decode('utf-8', 'replace')}")


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("cmd", choices=("list", "fixed", "check", "nobug", "open"))
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--fix")
    ap.add_argument("--why")
    ap.add_argument("--all", action="store_true")
    a = ap.parse_args()
    if a.cmd == "list":
        flags = [
            f
            for f in call("GET", "/api/reviews/flags")["flags"]
            if a.all or f.get("status") in LIVE
        ]
        for g in sorted({f["group"] for f in flags}):
            print(f"\n{g.upper()}")
            for f in flags:
                if f["group"] == g:
                    side = "buy" if f.get("side") == 1 else "sell"
                    print(
                        f"  {f['id']}  [{f.get('status')}]  {f.get('coin')} {side} {f.get('clock')}  {f.get('text')}"
                    )
                    for k in ("fix", "checked", "reason"):
                        if f.get(k):
                            print(f"      {k}: {f[k]}")
        print(f"\n{len(flags)} flags")
        return
    if not a.ids:
        sys.exit("say which flags")
    if a.cmd == "check":
        for i in a.ids:
            f = call("POST", "/api/reviews/flags/check", {"id": i})["flags"][0]
            print(f"{i}: {f['status']}: {f.get('checked')}")
        return
    path, body = {
        "fixed": ("/api/reviews/flags/fixed", {"ids": a.ids, "fix": a.fix}),
        "nobug": ("/api/reviews/flags/not-a-bug", {"ids": a.ids, "reason": a.why}),
        "open": ("/api/reviews/flags/open", {"ids": a.ids}),
    }[a.cmd]
    for f in call("POST", path, body)["flags"]:
        print(f"{f['id']}: {f['status']}")


if __name__ == "__main__":
    main()

"""HTTP helpers for the Cockpit server: safe static files, compression, cache headers,
request limits and the same-machine check.
Standard library only, so the app still starts with nothing installed."""

import email.utils
import gzip
import json
import os
import re
import threading
import urllib.error
import urllib.parse
import urllib.request

try:
    from . import tls  # noqa: F401  (one HTTPS context: the company proxy's CA, see tls.py)
except ImportError:
    import tls  # noqa: F401

# ---------------------------------------------------------------- errors


class HttpError(Exception):
    """An error the client caused. The handler turns it into a structured JSON answer."""

    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


# ---------------------------------------------------------------- request boundary

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
MAX_BODY = (
    12 * 1024 * 1024
)  # a base64 screenshot is the biggest thing the app ever sends


def host_of(value):
    try:
        return urllib.parse.urlsplit("//" + value).hostname
    except ValueError:
        return None


def check_local(headers, unsafe):
    """Only this computer may talk to the server. A page on another site (or a rebinding trick
    that points a name at 127.0.0.1) is refused, so it can never write the trader's data or draw on the chart."""
    host_header = headers.get("Host", "")
    if host_of(host_header) not in LOCAL_HOSTS:
        raise HttpError(403, "forbidden_host", "This server only answers on localhost.")
    origin = headers.get("Origin")
    if unsafe and origin is not None:
        parts = urllib.parse.urlsplit(origin)
        same = parts.hostname in LOCAL_HOSTS and (
            parts.netloc.rsplit(":", 1)[-1] if ":" in parts.netloc else ""
        ) == (host_header.rsplit(":", 1)[-1] if ":" in host_header else "")
        if not same:
            raise HttpError(
                403, "forbidden_origin", "Requests from other sites are not allowed."
            )


def read_body(headers, rfile, limit=MAX_BODY):
    raw = headers.get("Content-Length")
    if raw is None:
        return b""
    try:
        length = int(raw)
    except ValueError:
        raise HttpError(400, "bad_request", "Content-Length is not a number.") from None
    if length < 0:
        raise HttpError(400, "bad_request", "Content-Length is negative.")
    if length > limit:
        raise HttpError(
            413, "too_large", f"The request body is over {limit // (1024 * 1024)} MB."
        )
    return rfile.read(length)


def read_json(headers, rfile, limit=MAX_BODY):
    """The JSON object in the request body, or an HttpError. An empty body is an empty object."""
    body = read_body(headers, rfile, limit)
    try:
        data = json.loads(body or b"{}")
    except (
        ValueError,
        RecursionError,
    ):  # 2026-11-20: 100,000 nested brackets were a 500
        raise HttpError(
            400, "bad_request", "The request body is not valid JSON."
        ) from None
    if not isinstance(data, dict):
        raise HttpError(400, "bad_request", "The request body must be a JSON object.")
    return data


# ---------------------------------------------------------------- static files

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
    ".woff2": "font/woff2",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".ico": "image/x-icon",
}
COMPRESSIBLE = {".html", ".css", ".js", ".json", ".svg", ".txt"}
# Folders that hold code, tests or the trader's private data are never served as static files.
DENY_DIRS = {
    "data",
    "server",
    "tests",
    "tools",
    "node_modules",
    "__pycache__",
}
MIN_COMPRESS = 1024
HASHED = re.compile(r"[.-][0-9a-f]{8,}\.(js|css)$")

_gzip_cache = {}
_gzip_lock = threading.Lock()
_GZIP_CACHE_MAX = 64


def resolve_static(root, url_path):
    """The file behind a URL path, or None. Nothing outside root, no dot files, no private folders, known types only."""
    rel = urllib.parse.unquote(url_path.split("?", 1)[0]).replace("\\", "/").lstrip("/")
    parts = [p for p in rel.split("/") if p not in ("", ".")] or ["index.html"]
    if any(p == ".." or p.startswith(".") for p in parts) or parts[0] in DENY_DIRS:
        return None
    base = os.path.abspath(root)
    full = os.path.abspath(os.path.join(base, *parts))
    if not full.startswith(base + os.sep):
        return None
    if os.path.splitext(full)[1].lower() not in CONTENT_TYPES:
        return None
    return full if os.path.isfile(full) else None


def cache_control(full):
    name = os.path.basename(full)
    if full.endswith(".woff2") or HASHED.search(name):
        return "public, max-age=31536000, immutable"
    return "no-cache"  # the browser keeps the file but asks again every time, the ETag makes that a 304


def _encoded(full, accept, size, mtime_ns):
    """(bytes or None, encoding). None means: send the file as it is."""
    ext = os.path.splitext(full)[1].lower()
    if ext not in COMPRESSIBLE or size < MIN_COMPRESS:
        return None, None
    for enc, suffix in (("br", ".br"), ("gzip", ".gz")):
        side = full + suffix
        if (
            enc in accept
            and os.path.isfile(side)
            and os.stat(side).st_mtime_ns >= mtime_ns
        ):
            with open(side, "rb") as f:
                return f.read(), enc
    if "gzip" not in accept:
        return None, None
    key = (full, mtime_ns, size)
    with _gzip_lock:
        hit = _gzip_cache.get(key)
    if hit is None:
        with open(full, "rb") as f:
            hit = gzip.compress(f.read(), compresslevel=6, mtime=0)
        with _gzip_lock:
            if len(_gzip_cache) >= _GZIP_CACHE_MAX:
                _gzip_cache.clear()
            _gzip_cache[key] = hit
    return hit, "gzip"


JSON_GZIP_MIN = 256 * 1024


def json_bytes(payload):
    """(the JSON, the JSON gzipped or None): a large answer goes compressed when the browser takes it (a list of
    thousands of trades, a tenth of the bytes). A small one is never compressed."""
    body = json.dumps(payload).encode()
    packed = (
        gzip.compress(body, compresslevel=1, mtime=0)
        if len(body) > JSON_GZIP_MIN
        else None
    )
    return body, packed


def accepted_encodings(headers):
    out = set()
    for part in headers.get("Accept-Encoding", "").split(","):
        token, _, q = part.strip().partition(";")
        if token and q.replace(" ", "") != "q=0":
            out.add(token.strip().lower())
    return out


def etag_matches(header, etag):
    if not header:
        return False
    if header.strip() == "*":
        return True
    return any(tok.strip().removeprefix("W/") == etag for tok in header.split(","))


def file_response(full, headers, method="GET", cache=None):
    """(status, response headers, body) for one file: compressed when useful, 304 when the browser already has it."""
    st = os.stat(full)
    accept = accepted_encodings(headers)
    body, enc = _encoded(full, accept, st.st_size, st.st_mtime_ns)
    etag = '"%x-%x-%s"' % (st.st_mtime_ns, st.st_size, enc or "id")
    out = {
        "Content-Type": CONTENT_TYPES.get(
            os.path.splitext(full)[1].lower(), "application/octet-stream"
        ),
        "ETag": etag,
        "Last-Modified": email.utils.formatdate(st.st_mtime, usegmt=True),
        "Cache-Control": cache or cache_control(full),
        "X-Content-Type-Options": "nosniff",
    }
    if os.path.splitext(full)[1].lower() in COMPRESSIBLE:
        out["Vary"] = "Accept-Encoding"
    if enc:
        out["Content-Encoding"] = enc
    if etag_matches(headers.get("If-None-Match"), etag):
        return 304, out, b""
    if body is None:
        with open(full, "rb") as f:
            body = f.read()
    out["Content-Length"] = str(len(body))
    return 200, out, (b"" if method == "HEAD" else body)

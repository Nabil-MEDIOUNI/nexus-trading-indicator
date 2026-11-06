"""One HTTPS context for every call the server and its tools make (Kraken's API, its archive, TradingView's bridge).

Why: Python 3.13 and later verify certificates with VERIFY_X509_STRICT on. Behind a TLS-inspecting company proxy (Zscaler on the
trader's network, 2026-10-04) the proxy's CA certificate does not mark its Basic Constraints as critical, so every call failed with
CERTIFICATE_VERIFY_FAILED (measured: 20 of 20 with the strict flag, 0 of 20 without it). Only that flag is cleared: the chain is
still verified against the system's trusted roots and the host name is still checked.

Importing this module installs the context as urllib's default, so a plain urllib.request.urlopen(url) uses it.
"""

import ssl
import urllib.request


def context():
    ctx = ssl.create_default_context()
    ctx.verify_flags &= ~getattr(ssl, "VERIFY_X509_STRICT", 0)
    return ctx


CONTEXT = context()
urllib.request.install_opener(
    urllib.request.build_opener(urllib.request.HTTPSHandler(context=CONTEXT))
)

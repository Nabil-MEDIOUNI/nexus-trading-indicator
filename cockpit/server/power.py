"""Windows kept awake while a long piece of work runs: the server (the detector and the alerts) and the first load of the
history (tools/first_load.py). Each process asks for itself, and Windows lets go when it ends, however it ends."""

import os


def keep_awake(on=True):
    """2026-11-06: the detector and the alerts need a computer that is awake. While the server runs, Windows does not go to
    sleep by itself (the screen still turns off, closing the lid or the power button still sleep it). NEXUS_KEEP_AWAKE=0
    turns it off. Returns whether it is on."""
    if (
        os.name != "nt"
        or os.environ.get("NEXUS_KEEP_AWAKE") == "0"
        or os.environ.get("NEXUS_WARM") == "0"
    ):
        return False
    try:
        import ctypes

        flags = 0x80000000 | (
            0x00000001 if on else 0
        )  # ES_CONTINUOUS, ES_SYSTEM_REQUIRED
        return bool(ctypes.windll.kernel32.SetThreadExecutionState(flags)) and on
    except Exception:  # noqa: BLE001 - not on this Windows: the server runs as before
        return False


def power_source():
    """Plugged in or on battery, for the status panel (block H): {"source": "ac" | "battery" | "unknown", "percent": n |
    None}. Read on Windows from GetSystemPowerStatus. NEXUS_POWER fakes it ("ac", "battery:40": a probe server and the
    tests). Elsewhere it is unknown."""
    fake = os.environ.get("NEXUS_POWER")
    if fake:
        src, _, pct = fake.partition(":")
        return {
            "source": src if src in ("ac", "battery") else "unknown",
            "percent": int(pct) if pct.isdigit() else None,
        }
    if os.name != "nt":
        return {"source": "unknown", "percent": None}
    try:
        import ctypes
        from ctypes import wintypes

        class SYSTEM_POWER_STATUS(ctypes.Structure):
            _fields_ = [
                ("ACLineStatus", wintypes.BYTE),
                ("BatteryFlag", wintypes.BYTE),
                ("BatteryLifePercent", wintypes.BYTE),
                ("SystemStatusFlag", wintypes.BYTE),
                ("BatteryLifeTime", wintypes.DWORD),
                ("BatteryFullLifeTime", wintypes.DWORD),
            ]

        st = SYSTEM_POWER_STATUS()
        if not ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(st)):
            return {"source": "unknown", "percent": None}
        line = st.ACLineStatus & 0xFF
        pct = st.BatteryLifePercent & 0xFF
        return {
            "source": {0: "battery", 1: "ac"}.get(line, "unknown"),
            "percent": pct if pct <= 100 else None,
        }
    except Exception:  # noqa: BLE001 - not on this Windows: unknown
        return {"source": "unknown", "percent": None}

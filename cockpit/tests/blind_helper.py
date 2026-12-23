"""A blind day for a test, sealed as the desk seals one (server/blind_days.py). With no shift and a base of 100 its shown
times and prices are the true ones, so a test can say them."""

import blind_days


def day(coin="BTC", date="2024-03-05", day_id="aaaaaaaaaa", **more):
    row = {
        "id": day_id,
        "coin": coin,
        "date": date,
        "shift": 0,
        "base": 100,
        "vol": 100,
        "how": "random",
        "at": 1,
        **more,
    }
    if blind_days.rows().get(day_id) != row:
        blind_days._seal(row)
    return day_id

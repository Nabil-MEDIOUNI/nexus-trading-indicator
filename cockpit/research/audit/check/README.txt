Second level calculation, written from the rules only. Reads kraken-history.sqlite read only.
Run: python second_calc.py BTC 2026-10-03 [--days-after 10] [--db PATH]   Tests: python -m unittest -v test_second_calc
Day = a New York trading day. Asia D-1 20:00-24:00, London 02:00-05:00, NY AM 09:30-11:00, NY PM 13:30-16:00 New York time.
Also: pday (prev trading day Asia start to NY PM end), utcday (prev UTC day), h4 (the six UTC 4H candles of D), week (prev Monday week).
coin, kind: asia/london/nyam/nypm/pday/utcday/h4/week plus _high or _low.
owner: the trading day, the previous day, the 4H candle open (ISO) or the week's Monday the level belongs to.
price: max 1m high or min 1m low of the window. made_at: open time of the first 1m candle that reached it.
born_at: the end of the window (first instant after it). Touches count from the first candle with t >= born_at.
touched_at: open time of the first such candle with high >= level (low <= level for lows), null if none before UTC midnight after D plus N days.
All times are ms UTC, each with an _iso twin in UTC. Import: second_calc.levels(db, coin, day, days_after=10).

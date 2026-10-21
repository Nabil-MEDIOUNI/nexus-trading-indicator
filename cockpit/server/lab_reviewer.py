"""D160, the trader (2026-10-19): "create multiple agents that should run on all the losing setups of the forward tests ...
Claude should review them and submit the reviews in the way they should have done it, or if they're not even valuable, or the
way we need to improve the detection".

Every forward loss in review is reviewed by Claude by itself, a few at a time: the verdict with its cause and its lesson (the
position it should have been, lab_claude.lesson_ask), the lesson read on the same 1m candles as the system's own check, then
the review filled in from it (grade, why, the quick answers) and submitted, marked as Claude's (reviewedBy). One trade's
review never changes its setup: the setup's review reads all its lessons (D160 (4)).

The server passes the work in: pending() lists the trades to review, review(id) reviews one. Nothing here talks to Claude or
the store directly, so the tests run it with fakes."""

import threading
import time


class Reviewer:
    def __init__(
        self, pending, review, workers=2, every=300, log=print, clock=time.time
    ):
        self.pending, self.review, self.workers, self.every, self.log, self.clock = (
            pending,
            review,
            max(1, int(workers)),
            every,
            log,
            clock,
        )
        self.lock = threading.Lock()
        self.running = set()  # trade ids being reviewed now
        self.failed = {}  # trade id -> (when, why): asked again after an hour
        self.done = 0
        self.last_at = None
        self.wake = threading.Event()
        self.stopped = False

    def status(self):
        with self.lock:
            return {
                "running": sorted(self.running),
                "failed": {k: v[1] for k, v in self.failed.items()},
                "done": self.done,
                "lastAt": self.last_at,
                "workers": self.workers,
            }

    def _next(self):
        """The next trade no worker has, skipping one that failed within the hour."""
        now = self.clock()
        with self.lock:
            for tid in self.pending():
                if tid in self.running:
                    continue
                f = self.failed.get(tid)
                if f and now - f[0] < 3600:
                    continue
                self.running.add(tid)
                return tid
        return None

    def run_once(self):
        """Every pending trade, by the workers in parallel. Returns how many were reviewed."""
        got = []

        def work():
            while not self.stopped:
                tid = self._next()
                if tid is None:
                    return
                try:
                    self.review(tid)
                    with self.lock:
                        self.done += 1
                        self.failed.pop(tid, None)
                    got.append(tid)
                except Exception as e:  # noqa: BLE001 - one trade's failure never stops the others
                    with self.lock:
                        self.failed[tid] = (self.clock(), str(e)[:300])
                    self.log(f"Claude's review of {tid} failed: {str(e)[:200]}")
                finally:
                    with self.lock:
                        self.running.discard(tid)
                        self.last_at = int(self.clock() * 1000)

        threads = [
            threading.Thread(target=work, daemon=True) for _ in range(self.workers)
        ]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        return len(got)

    def poke(self):
        """A new loss went to review: look now instead of at the next round."""
        self.wake.set()

    def loop(self):
        while not self.stopped:
            try:
                self.run_once()
            except Exception as e:  # noqa: BLE001
                self.log(f"the reviewer's round failed: {str(e)[:200]}")
            self.wake.wait(self.every)
            self.wake.clear()

    def start(self):
        threading.Thread(target=self.loop, name="lab-reviewer", daemon=True).start()
        return self

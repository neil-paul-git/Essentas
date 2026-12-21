import time
from collections import deque
from collections.abc import Callable, Hashable
from threading import Lock


class SlidingWindowRateLimiter:
    """Allow at most `max_calls` in any rolling `period_seconds` window.

    In-process only: each server process/instance keeps its own window. That's enough
    for one small instance; several instances would need a shared store (e.g. Redis).
    """

    def __init__(
        self,
        max_calls: int,
        period_seconds: float,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._max_calls = max_calls
        self._period = period_seconds
        self._clock = clock
        self._calls: deque[float] = deque()
        self._lock = Lock()  # FastAPI runs sync routes on several threads

    def try_acquire(self) -> bool:
        """Record a call and return True, or return False if the limit is reached."""
        with self._lock:
            now = self._clock()
            while self._calls and now - self._calls[0] >= self._period:
                self._calls.popleft()
            if len(self._calls) >= self._max_calls:
                return False
            self._calls.append(now)
            return True


class KeyedRateLimiter:
    """A separate rolling window per key (e.g. per user id): at most `max_calls` each in
    any `period_seconds`. In-process only, like SlidingWindowRateLimiter."""

    def __init__(
        self,
        max_calls: int,
        period_seconds: float,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._max_calls = max_calls
        self._period = period_seconds
        self._clock = clock
        self._calls: dict[Hashable, deque[float]] = {}
        self._last_sweep = clock()
        self._lock = Lock()

    def try_acquire(self, key: Hashable) -> float | None:
        """Record a call and return None, or return the seconds until `key` gets a free
        slot (for a Retry-After header) if its limit is reached."""
        with self._lock:
            now = self._clock()
            self._sweep(now)
            calls = self._calls.setdefault(key, deque())
            _trim(calls, now - self._period)
            if len(calls) >= self._max_calls:
                return calls[0] + self._period - now  # when the oldest call leaves
            calls.append(now)
            return None

    def release(self, key: Hashable) -> None:
        """Give back the last slot `key` took, for a request that turned out not to need
        it (e.g. rejected before any paid work)."""
        with self._lock:
            calls = self._calls.get(key)
            if calls:
                calls.pop()

    def _sweep(self, now: float) -> None:
        # Drop keys with no recent calls, at most once per period, so users who stop
        # coming back don't keep an entry forever. O(keys), but rare.
        if now - self._last_sweep < self._period:
            return
        self._last_sweep = now
        for key in list(self._calls):
            _trim(self._calls[key], now - self._period)
            if not self._calls[key]:
                del self._calls[key]


def _trim(calls: deque[float], cutoff: float) -> None:
    """Remove calls at or before `cutoff`: they've left the window."""
    while calls and calls[0] <= cutoff:
        calls.popleft()

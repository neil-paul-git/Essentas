from app.core.rate_limit import KeyedRateLimiter, SlidingWindowRateLimiter


class FakeClock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_allows_up_to_limit_then_blocks() -> None:
    limiter = SlidingWindowRateLimiter(max_calls=3, period_seconds=60, clock=FakeClock())

    assert [limiter.try_acquire() for _ in range(4)] == [True, True, True, False]


def test_window_slides() -> None:
    clock = FakeClock()
    limiter = SlidingWindowRateLimiter(max_calls=2, period_seconds=60, clock=clock)
    limiter.try_acquire()  # t=1000
    clock.now += 30
    limiter.try_acquire()  # t=1030
    assert limiter.try_acquire() is False

    clock.now += 30  # t=1060: the t=1000 call has left the window
    assert limiter.try_acquire() is True
    assert limiter.try_acquire() is False


def test_keyed_limits_each_key_separately() -> None:
    limiter = KeyedRateLimiter(max_calls=2, period_seconds=60, clock=FakeClock())

    assert [limiter.try_acquire("a") for _ in range(3)] == [None, None, 60]
    assert limiter.try_acquire("b") is None


def test_keyed_reports_wait_until_oldest_call_leaves() -> None:
    clock = FakeClock()
    limiter = KeyedRateLimiter(max_calls=2, period_seconds=60, clock=clock)
    limiter.try_acquire("a")  # t=1000
    clock.now += 20
    limiter.try_acquire("a")  # t=1020
    clock.now += 15
    assert limiter.try_acquire("a") == 25  # the t=1000 call leaves at t=1060

    clock.now += 25
    assert limiter.try_acquire("a") is None


def test_keyed_release_gives_a_slot_back() -> None:
    limiter = KeyedRateLimiter(max_calls=1, period_seconds=60, clock=FakeClock())
    limiter.try_acquire("a")
    limiter.release("a")
    assert limiter.try_acquire("a") is None
    limiter.release("unknown")  # no-op, no error


def test_keyed_forgets_idle_keys() -> None:
    clock = FakeClock()
    limiter = KeyedRateLimiter(max_calls=1, period_seconds=60, clock=clock)
    limiter.try_acquire("a")
    clock.now += 60
    limiter.try_acquire("b")  # a full period later: the sweep runs
    assert list(limiter._calls) == ["b"]

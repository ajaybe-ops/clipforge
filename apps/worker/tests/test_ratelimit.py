import pytest

from clipforge_worker import ratelimit
from clipforge_worker.config import settings


@pytest.fixture(autouse=True)
def _reset():
    original = settings.api_rate_limit_per_minute
    ratelimit.reset()
    yield
    settings.api_rate_limit_per_minute = original
    ratelimit.reset()


def test_allows_until_limit_then_blocks():
    settings.api_rate_limit_per_minute = 2
    assert ratelimit.rate_limited("203.0.113.10") is False
    assert ratelimit.rate_limited("203.0.113.10") is False
    assert ratelimit.rate_limited("203.0.113.10") is True
    # Other clients keep their own budget.
    assert ratelimit.rate_limited("203.0.113.11") is False


def test_can_be_disabled():
    settings.api_rate_limit_per_minute = 0
    for _ in range(500):
        assert ratelimit.rate_limited("203.0.113.12") is False

import pytest
from app.services.rate_limiter import RateLimiter


@pytest.mark.asyncio
async def test_sliding_window_rate_limiter():
    limiter = RateLimiter()
    user_id = "test-rate-user"

    # Allow up to 3 requests in window
    allowed1, retry_after1, count1 = await limiter.check_request_rate_limit(user_id, max_requests=3, window_seconds=10)
    assert allowed1 is True
    assert count1 == 1

    allowed2, retry_after2, count2 = await limiter.check_request_rate_limit(user_id, max_requests=3, window_seconds=10)
    assert allowed2 is True
    assert count2 == 2

    allowed3, retry_after3, count3 = await limiter.check_request_rate_limit(user_id, max_requests=3, window_seconds=10)
    assert allowed3 is True
    assert count3 == 3

    # 4th request must be blocked
    allowed4, retry_after4, count4 = await limiter.check_request_rate_limit(user_id, max_requests=3, window_seconds=10)
    assert allowed4 is False
    assert retry_after4 > 0

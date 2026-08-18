import time
import logging
from typing import Dict, List, Optional, Tuple
import redis.asyncio as aioredis
from app.core.config import settings

logger = logging.getLogger(__name__)


class RateLimiter:
    """
    Production-grade Sliding Window Rate Limiter.
    Utilizes Redis sorted sets for atomic timestamp-based sliding window rate limiting.
    Provides automatic in-memory fallback if Redis is temporarily disconnected.
    """

    def __init__(self):
        self.redis_client: Optional[aioredis.Redis] = None
        self._in_memory_requests: Dict[str, List[float]] = {}
        self._in_memory_tokens: Dict[str, List[Tuple[float, int]]] = {}

    async def get_redis(self) -> Optional[aioredis.Redis]:
        if self.redis_client is None:
            try:
                client = aioredis.from_url(
                    settings.REDIS_URL,
                    encoding="utf-8",
                    decode_responses=True,
                    socket_connect_timeout=2.0
                )
                await client.ping()
                self.redis_client = client
            except Exception as exc:
                logger.warning(f"Redis not available for rate limiting ({exc}). Using in-memory rate limiter.")
                self.redis_client = None
        return self.redis_client

    async def check_request_rate_limit(
        self,
        user_id: str,
        max_requests: Optional[int] = None,
        window_seconds: int = 60
    ) -> Tuple[bool, int, int]:
        """
        Check if user is within request limits (default: 30 requests / 60 seconds).
        Returns: (allowed: bool, retry_after_seconds: int, current_usage: int)
        """
        limit = max_requests or settings.RATE_LIMIT_REQUESTS_PER_MINUTE
        now = time.time()
        window_start = now - window_seconds
        redis = await self.get_redis()

        if redis:
            key = f"rate_limit:user:{user_id}:requests"
            try:
                pipe = redis.pipeline()
                # Remove timestamps older than window
                pipe.zremrangebyscore(key, 0, window_start)
                # Add current request timestamp
                pipe.zadd(key, {str(now): now})
                # Count total in window
                pipe.zcard(key)
                # Set TTL
                pipe.expire(key, window_seconds + 5)
                results = await pipe.execute()
                
                request_count = results[2]
                if request_count > limit:
                    # Get oldest timestamp in window to compute accurate retry_after
                    oldest = await redis.zrange(key, 0, 0, withscores=True)
                    retry_after = int(window_seconds - (now - oldest[0][1])) if oldest else window_seconds
                    return False, max(1, retry_after), request_count
                return True, 0, request_count
            except Exception as exc:
                logger.warning(f"Redis error during rate limiting check: {exc}. Falling back to memory.")

        # In-memory sliding window fallback
        timestamps = self._in_memory_requests.setdefault(user_id, [])
        # Filter out timestamps older than window
        self._in_memory_requests[user_id] = [t for t in timestamps if t > window_start]
        current_list = self._in_memory_requests[user_id]

        if len(current_list) >= limit:
            oldest = current_list[0]
            retry_after = int(window_seconds - (now - oldest))
            return False, max(1, retry_after), len(current_list)

        current_list.append(now)
        return True, 0, len(current_list)

    async def check_and_record_token_usage(
        self,
        user_id: str,
        estimated_tokens: int = 500,
        max_tokens_per_hour: Optional[int] = None
    ) -> Tuple[bool, int, int]:
        """
        Fair usage token budget limiter (default: 100,000 tokens / 3600 seconds).
        Returns: (allowed: bool, retry_after_seconds: int, total_tokens_used: int)
        """
        limit = max_tokens_per_hour or settings.RATE_LIMIT_TOKENS_PER_HOUR
        now = time.time()
        window_seconds = 3600
        window_start = now - window_seconds
        redis = await self.get_redis()

        if redis:
            key = f"rate_limit:user:{user_id}:tokens"
            try:
                # Sum token usage in the past hour
                pipe = redis.pipeline()
                pipe.zremrangebyscore(key, 0, window_start)
                pipe.zrangebyscore(key, window_start, now)
                results = await pipe.execute()

                raw_entries = results[1]
                used_tokens = sum(int(entry.split(":")[1]) for entry in raw_entries if ":" in entry)

                if used_tokens + estimated_tokens > limit:
                    return False, 300, used_tokens

                # Record current tokens
                entry_val = f"{now}:{estimated_tokens}"
                pipe = redis.pipeline()
                pipe.zadd(key, {entry_val: now})
                pipe.expire(key, window_seconds + 60)
                await pipe.execute()

                return True, 0, used_tokens + estimated_tokens
            except Exception as exc:
                logger.warning(f"Redis token rate limiter error: {exc}. Permitting request.")
                return True, 0, 0

        # In-memory fallback
        entries = self._in_memory_tokens.setdefault(user_id, [])
        self._in_memory_tokens[user_id] = [e for e in entries if e[0] > window_start]
        current_entries = self._in_memory_tokens[user_id]
        used = sum(e[1] for e in current_entries)

        if used + estimated_tokens > limit:
            return False, 300, used

        current_entries.append((now, estimated_tokens))
        return True, 0, used + estimated_tokens


rate_limiter = RateLimiter()

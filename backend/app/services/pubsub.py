import asyncio
import json
import logging
from typing import Any, Callable, Dict, List, Optional, Set
import redis.asyncio as aioredis
from app.core.config import settings

logger = logging.getLogger(__name__)


class PubSubManager:
    """
    Redis Pub/Sub Manager for Real-Time Multi-Client Synchronization.
    Allows seamless synchronization across multiple desktop clients / windows
    logged in with the same user account.
    """

    def __init__(self):
        self.redis_client: Optional[aioredis.Redis] = None
        self._local_subscribers: Dict[str, Set[Callable[[Dict[str, Any]], Any]]] = {}
        self._listener_tasks: Dict[str, asyncio.Task] = {}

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
                logger.warning(f"Redis not available for Pub/Sub ({exc}). Using in-memory event bus.")
                self.redis_client = None
        return self.redis_client

    async def publish_user_event(self, user_id: str, event_type: str, data: Dict[str, Any], origin_client_id: Optional[str] = None) -> None:
        """Publish a synchronization event to all connected sessions of a specific user."""
        message_payload = {
            "event_type": event_type,
            "user_id": user_id,
            "origin_client_id": origin_client_id,
            "data": data
        }
        json_str = json.dumps(message_payload)

        # 1. Publish to Redis if available
        redis = await self.get_redis()
        if redis:
            try:
                channel = f"channel:user:{user_id}"
                await redis.publish(channel, json_str)
            except Exception as exc:
                logger.warning(f"Failed to publish to Redis channel: {exc}")

        # 2. Also dispatch to local process subscribers
        await self._dispatch_local(user_id, message_payload)

    async def _dispatch_local(self, user_id: str, payload: Dict[str, Any]) -> None:
        callbacks = self._local_subscribers.get(user_id, set()).copy()
        for callback in callbacks:
            try:
                if asyncio.iscoroutinefunction(callback):
                    await callback(payload)
                else:
                    callback(payload)
            except Exception as exc:
                logger.error(f"Error in local event subscriber callback: {exc}")

    def subscribe_local(self, user_id: str, callback: Callable[[Dict[str, Any]], Any]) -> None:
        """Register a local WebSocket handler callback for user events."""
        if user_id not in self._local_subscribers:
            self._local_subscribers[user_id] = set()
        self._local_subscribers[user_id].add(callback)

    def unsubscribe_local(self, user_id: str, callback: Callable[[Dict[str, Any]], Any]) -> None:
        """Unregister a local WebSocket handler callback."""
        if user_id in self._local_subscribers:
            self._local_subscribers[user_id].discard(callback)
            if not self._local_subscribers[user_id]:
                del self._local_subscribers[user_id]


pubsub_manager = PubSubManager()

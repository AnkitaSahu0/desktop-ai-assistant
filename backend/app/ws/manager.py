import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Set
from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_token
from app.db.models import Conversation, Message, User
from app.db.session import db_manager
from app.services.llm.factory import get_llm_provider
from app.services.pubsub import pubsub_manager
from app.services.rate_limiter import rate_limiter

logger = logging.getLogger(__name__)


class ConnectionManager:
    """
    Manages active WebSocket connections, streaming lifecycles,
    client heartbeats, interruption/abort requests, and multi-session synchronization.
    """

    def __init__(self):
        # user_id -> Set[WebSocket]
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        # (user_id, client_id) -> active asyncio.Task for streaming
        self.active_tasks: Dict[str, asyncio.Task] = {}
        # Deduplication cache for client_msg_ids
        self.processed_msg_ids: Set[str] = set()

    async def authenticate_connection(self, websocket: WebSocket, token: Optional[str]) -> Optional[Dict[str, Any]]:
        """Validate token from query parameters."""
        if not token:
            return None
        payload = decode_token(token)
        if not payload or payload.get("type") != "access":
            return None
        return payload

    async def connect(self, websocket: WebSocket, user_id: str, client_id: str):
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)

        # Register local callback for multi-session sync
        async def on_user_event(event_payload: Dict[str, Any]):
            # If not originated from this client or if it's a broadcast update, forward to WS
            try:
                await websocket.send_json({
                    "event": "sync_event",
                    "data": event_payload["data"],
                    "event_type": event_payload["event_type"],
                    "origin_client_id": event_payload.get("origin_client_id"),
                    "timestamp": datetime.now(timezone.utc).isoformat()
                })
            except Exception:
                pass

        websocket.state.user_id = user_id
        websocket.state.client_id = client_id
        websocket.state.callback = on_user_event
        pubsub_manager.subscribe_local(user_id, on_user_event)

        # Send connection ACK
        await websocket.send_json({
            "event": "connection_ack",
            "data": {
                "user_id": user_id,
                "client_id": client_id,
                "status": "connected",
                "server_time": datetime.now(timezone.utc).isoformat()
            }
        })
        logger.info(f"WebSocket connected for user {user_id}, client {client_id}")

    def disconnect(self, websocket: WebSocket, user_id: str):
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]

        if hasattr(websocket.state, "callback"):
            pubsub_manager.unsubscribe_local(user_id, websocket.state.callback)

        logger.info(f"WebSocket disconnected for user {user_id}")

    async def handle_message(self, websocket: WebSocket, user_id: str, client_id: str, data: Dict[str, Any]):
        msg_type = data.get("type")

        if msg_type == "ping":
            await websocket.send_json({
                "event": "pong",
                "data": {"timestamp": datetime.now(timezone.utc).isoformat()}
            })
            return

        elif msg_type == "abort":
            # Cancel active generation task for this client
            task_key = f"{user_id}:{client_id}"
            task = self.active_tasks.get(task_key)
            if task and not task.done():
                task.cancel()
                logger.info(f"Aborted streaming task for user {user_id}, client {client_id}")
                await websocket.send_json({
                    "event": "chat_aborted",
                    "data": {
                        "conversation_id": data.get("conversation_id"),
                        "message": "Generation stopped by user."
                    }
                })
            return

        elif msg_type == "chat":
            task_key = f"{user_id}:{client_id}"
            # Cancel any existing active task for this client
            existing_task = self.active_tasks.get(task_key)
            if existing_task and not existing_task.done():
                existing_task.cancel()

            # Launch background streaming task
            task = asyncio.create_task(
                self._process_chat_stream(websocket, user_id, client_id, data)
            )
            self.active_tasks[task_key] = task
            task.add_done_callback(lambda t: self.active_tasks.pop(task_key, None))

    async def _process_chat_stream(
        self,
        websocket: WebSocket,
        user_id: str,
        client_id: str,
        data: Dict[str, Any]
    ):
        conversation_id = data.get("conversation_id")
        content = (data.get("content") or "").strip()
        client_msg_id = data.get("client_msg_id")
        provider_name = data.get("provider")
        model = data.get("model")
        system_prompt = data.get("system_prompt")
        temperature = float(data.get("temperature", 0.7))
        api_key_override = data.get("api_key_override")

        if not content:
            await websocket.send_json({
                "event": "chat_error",
                "data": {"message": "Content cannot be empty."}
            })
            return

        # 1. Rate Limit Check
        allowed, retry_after, current_count = await rate_limiter.check_request_rate_limit(user_id)
        if not allowed:
            await websocket.send_json({
                "event": "rate_limited",
                "data": {
                    "message": f"Rate limit exceeded. Please wait {retry_after} seconds.",
                    "retry_after": retry_after
                }
            })
            return

        # 2. Deduplication check (Idempotency)
        if client_msg_id and client_msg_id in self.processed_msg_ids:
            logger.info(f"Duplicate message ignored: {client_msg_id}")
            return
        if client_msg_id:
            self.processed_msg_ids.add(client_msg_id)

        # 3. Database operations: save user message & retrieve conversation context
        async with db_manager.get_session() as session:
            # Check or create conversation
            conv = None
            if conversation_id:
                result = await session.execute(
                    select(Conversation).where(
                        Conversation.id == conversation_id,
                        Conversation.user_id == user_id
                    )
                )
                conv = result.scalar_one_or_none()

            is_new_conversation = False
            if not conv:
                is_new_conversation = True
                conv = Conversation(
                    user_id=user_id,
                    title="New Conversation"
                )
                session.add(conv)
                await session.flush()
                conversation_id = conv.id

            # Save user message
            user_msg = Message(
                conversation_id=conversation_id,
                sender="user",
                content=content,
                status="completed",
                client_msg_id=client_msg_id
            )
            session.add(user_msg)
            conv.updated_at = datetime.now(timezone.utc)
            await session.commit()
            await session.refresh(user_msg)
            await session.refresh(conv)

            # Retrieve prior conversation messages for LLM context
            msg_results = await session.execute(
                select(Message)
                .where(Message.conversation_id == conversation_id)
                .order_by(Message.created_at)
            )
            all_messages = msg_results.scalars().all()
            formatted_messages = [
                {"role": m.sender, "content": m.content}
                for m in all_messages if m.content
            ]

        # 4. Notify all client sessions about the new user message
        await pubsub_manager.publish_user_event(
            user_id=user_id,
            event_type="new_message",
            data={
                "conversation_id": conversation_id,
                "message": {
                    "id": user_msg.id,
                    "conversation_id": conversation_id,
                    "sender": "user",
                    "content": content,
                    "status": "completed",
                    "client_msg_id": client_msg_id,
                    "created_at": user_msg.created_at.isoformat()
                }
            },
            origin_client_id=client_id
        )

        # 5. Notify client that streaming has started
        await websocket.send_json({
            "event": "chat_start",
            "data": {
                "conversation_id": conversation_id,
                "user_message_id": user_msg.id,
                "provider": provider_name or "mock",
                "model": model
            }
        })

        # 6. Stream tokens from LLM Provider
        provider = get_llm_provider(provider_name)
        accumulated_text = ""
        chunk_index = 0
        cancelled = False

        try:
            stream_gen = provider.stream_chat(
                messages=formatted_messages,
                model=model,
                temperature=temperature,
                system_prompt=system_prompt,
                api_key_override=api_key_override
            )

            async for chunk in stream_gen:
                if chunk.startswith(("[OpenAI Error", "[Anthropic Error", "[Gemini Error", "[Error:", "[OpenAI Connection")):
                    logger.warning(f"External provider failed ({chunk}). Falling back to built-in generator.")
                    fallback_notice = f"> ℹ️ *Note: Selected provider API key is not configured or unavailable. Using Built-in Assistant engine:*\n\n"
                    accumulated_text += fallback_notice
                    chunk_index += 1
                    await websocket.send_json({
                        "event": "chat_chunk",
                        "data": {
                            "conversation_id": conversation_id,
                            "chunk": fallback_notice,
                            "accumulated": accumulated_text,
                            "chunk_index": chunk_index
                        }
                    })
                    
                    # Stream from mock provider
                    mock_provider = get_llm_provider("mock")
                    async for m_chunk in mock_provider.stream_chat(
                        messages=formatted_messages,
                        model="Mock-Assistant-v1",
                        temperature=temperature,
                        system_prompt=system_prompt
                    ):
                        accumulated_text += m_chunk
                        chunk_index += 1
                        await websocket.send_json({
                            "event": "chat_chunk",
                            "data": {
                                "conversation_id": conversation_id,
                                "chunk": m_chunk,
                                "accumulated": accumulated_text,
                                "chunk_index": chunk_index
                            }
                        })
                    break

                accumulated_text += chunk
                chunk_index += 1
                await websocket.send_json({
                    "event": "chat_chunk",
                    "data": {
                        "conversation_id": conversation_id,
                        "chunk": chunk,
                        "accumulated": accumulated_text,
                        "chunk_index": chunk_index
                    }
                })

        except asyncio.CancelledError:
            cancelled = True
            logger.info(f"Stream generation cancelled for conversation {conversation_id}")
        except Exception as exc:
            logger.error(f"Error during LLM streaming: {exc}")
            await websocket.send_json({
                "event": "chat_error",
                "data": {
                    "conversation_id": conversation_id,
                    "message": f"AI Generation Error: {str(exc)}"
                }
            })
            return

        # 7. Persist Assistant Response in DB
        async with db_manager.get_session() as session:
            final_status = "cancelled" if cancelled else "completed"
            tokens_count = len(accumulated_text.split()) + 10

            assistant_msg = Message(
                conversation_id=conversation_id,
                sender="assistant",
                content=accumulated_text or ("(Generation cancelled)" if cancelled else ""),
                status=final_status,
                tokens_used=tokens_count,
                provider=provider_name or "mock",
                model=model
            )
            session.add(assistant_msg)

            # Auto-generate title for new conversation
            if is_new_conversation:
                generated_title = await provider.generate_title(content, model=model, api_key_override=api_key_override)
                result = await session.execute(
                    select(Conversation).where(Conversation.id == conversation_id)
                )
                conv_to_update = result.scalar_one_or_none()
                if conv_to_update:
                    conv_to_update.title = generated_title

            await session.commit()
            await session.refresh(assistant_msg)

        # 8. Send completion event to this client
        await websocket.send_json({
            "event": "chat_complete",
            "data": {
                "conversation_id": conversation_id,
                "message_id": assistant_msg.id,
                "content": accumulated_text,
                "status": final_status,
                "tokens_used": tokens_count
            }
        })

        # 9. Broadcast assistant completion to other active sessions
        await pubsub_manager.publish_user_event(
            user_id=user_id,
            event_type="assistant_complete",
            data={
                "conversation_id": conversation_id,
                "message": {
                    "id": assistant_msg.id,
                    "conversation_id": conversation_id,
                    "sender": "assistant",
                    "content": accumulated_text,
                    "status": final_status,
                    "created_at": assistant_msg.created_at.isoformat()
                }
            },
            origin_client_id=client_id
        )


ws_manager = ConnectionManager()

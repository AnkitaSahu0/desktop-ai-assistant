from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


# ----------------------------------------------------
# Authentication Schemas
# ----------------------------------------------------
class UserRegister(BaseModel):
    email: str = Field(pattern=r"^[^@]+@[^@]+\.[^@]+$")
    username: str = Field(min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_-]+$")
    password: str = Field(min_length=6, max_length=128)


class UserLogin(BaseModel):
    username_or_email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: "UserResponse"


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class UserResponse(BaseModel):
    id: str
    email: str
    username: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ----------------------------------------------------
# Message Schemas
# ----------------------------------------------------
class MessageBase(BaseModel):
    content: str
    sender: Literal["user", "assistant", "system"] = "user"


class MessageCreate(MessageBase):
    client_msg_id: Optional[str] = None
    provider: Optional[str] = None
    model: Optional[str] = None


class MessageResponse(BaseModel):
    id: str
    conversation_id: str
    sender: str
    content: str
    status: str
    client_msg_id: Optional[str] = None
    tokens_used: int = 0
    provider: Optional[str] = None
    model: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ----------------------------------------------------
# Conversation Schemas
# ----------------------------------------------------
class ConversationCreate(BaseModel):
    title: Optional[str] = "New Conversation"


class ConversationUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=255)


class ConversationResponse(BaseModel):
    id: str
    user_id: str
    title: str
    created_at: datetime
    updated_at: datetime
    last_message: Optional[str] = None
    message_count: int = 0

    model_config = {"from_attributes": True}


class ConversationDetailResponse(ConversationResponse):
    messages: List[MessageResponse] = []


# ----------------------------------------------------
# WebSocket Protocol Schemas
# ----------------------------------------------------
class WSIncomingMessage(BaseModel):
    """Event sent from client to server over WebSocket"""
    type: Literal["chat", "abort", "ping", "sync_request"]
    conversation_id: Optional[str] = None
    content: Optional[str] = None
    client_msg_id: Optional[str] = None
    provider: Optional[str] = None
    model: Optional[str] = None
    system_prompt: Optional[str] = None
    temperature: Optional[float] = 0.7


class WSOutgoingEvent(BaseModel):
    """Event sent from server to client over WebSocket"""
    event: Literal[
        "connection_ack",
        "pong",
        "chat_start",
        "chat_chunk",
        "chat_complete",
        "chat_aborted",
        "chat_error",
        "rate_limited",
        "conversation_updated",
        "sync_event"
    ]
    data: Dict[str, Any] = {}
    timestamp: datetime = Field(default_factory=datetime.utcnow)

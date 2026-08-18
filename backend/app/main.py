import logging
from contextlib import asynccontextmanager
from typing import Optional
from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.auth import router as auth_router
from app.api.conversations import router as conversations_router
from app.core.config import settings
from app.db.session import init_db
from app.ws.manager import ws_manager

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("desktop_ai_assistant")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: initialize database schema
    logger.info("Initializing database...")
    await init_db()
    logger.info("Application startup complete.")
    yield
    # Shutdown
    logger.info("Application shutting down...")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc"
)

# Configure CORS for Electron and browser clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include REST Routers
app.include_router(auth_router, prefix=settings.API_V1_PREFIX)
app.include_router(conversations_router, prefix=settings.API_V1_PREFIX)


@app.get("/health")
async def health_check():
    """Health check endpoint for Docker Compose and load balancers."""
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT
    }


@app.get(f"{settings.API_V1_PREFIX}/providers")
async def list_providers():
    """List available LLM providers and models for UI configuration."""
    return {
        "default": settings.DEFAULT_LLM_PROVIDER,
        "providers": [
            {
                "id": "mock",
                "name": "Mock Simulated AI (No Key Required)",
                "models": ["mock-assistant-v1", "mock-code-pro"],
                "requires_api_key": False
            },
            {
                "id": "openai",
                "name": "OpenAI",
                "models": ["gpt-4o-mini", "gpt-4o", "gpt-3.5-turbo"],
                "requires_api_key": True,
                "configured": bool(settings.OPENAI_API_KEY)
            },
            {
                "id": "anthropic",
                "name": "Anthropic Claude",
                "models": ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022"],
                "requires_api_key": True,
                "configured": bool(settings.ANTHROPIC_API_KEY)
            },
            {
                "id": "gemini",
                "name": "Google Gemini",
                "models": ["gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.0-flash-exp"],
                "requires_api_key": True,
                "configured": bool(settings.GEMINI_API_KEY)
            },
            {
                "id": "ollama",
                "name": "Local Ollama",
                "models": ["llama3", "mistral", "qwen2.5-coder", "phi3"],
                "requires_api_key": False,
                "base_url": settings.OLLAMA_BASE_URL
            }
        ]
    }


@app.websocket("/ws/chat")
async def websocket_chat_endpoint(
    websocket: WebSocket,
    token: Optional[str] = Query(None),
    client_id: Optional[str] = Query(None)
):
    """
    Primary real-time WebSocket gateway for streaming chat,
    cancellations, heartbeats, and cross-client synchronization.
    """
    # 1. Authenticate connection
    payload = await ws_manager.authenticate_connection(websocket, token)
    if not payload:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Invalid or missing auth token")
        return

    user_id = payload.get("sub")
    active_client_id = client_id or f"client-{id(websocket)}"

    await ws_manager.connect(websocket, user_id=user_id, client_id=active_client_id)

    try:
        while True:
            data = await websocket.receive_json()
            await ws_manager.handle_message(
                websocket=websocket,
                user_id=user_id,
                client_id=active_client_id,
                data=data
            )
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, user_id=user_id)
    except Exception as exc:
        logger.error(f"WebSocket error for user {user_id}: {exc}")
        ws_manager.disconnect(websocket, user_id=user_id)

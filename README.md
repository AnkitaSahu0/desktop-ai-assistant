# 🚀 Desktop AI Assistant (Production-Ready Architecture)

[![FastAPI](https://img.shields.io/badge/FastAPI-0.111.0-009688.svg?style=flat&logo=FastAPI&logoColor=white)](https://fastapi.tiangolo.com)
[![Python 3.12](https://img.shields.io/badge/Python-3.12+-3776AB.svg?style=flat&logo=python&logoColor=white)](https://www.python.org/)
[![Electron](https://img.shields.io/badge/Electron-30.1.0-47848F.svg?style=flat&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18.3.1-61DAFB.svg?style=flat&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4.5-3178C6.svg?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1.svg?style=flat&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D.svg?style=flat&logo=redis&logoColor=white)](https://redis.io/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED.svg?style=flat&logo=docker&logoColor=white)](https://docs.docker.com/compose/)

---

## 📌 1. Project Overview & Problem Statement

This repository contains the full production-grade implementation of a **Desktop AI Assistant**. It allows users to authenticate securely, communicate with an AI service in real time with token-by-token streaming, persist and resume conversations across sessions, and synchronize state across multiple desktop windows simultaneously.

The system is architected as the foundation of a **scalable production software**, engineered with high fault tolerance, clean separation of concerns, pluggable AI providers, fair usage rate limiting, and work-loss prevention during network interruptions.

---

## 🏛️ 2. High-Level System Architecture

```mermaid
graph TB
    subgraph Desktop_Layer ["🖥️ Electron Desktop Client (React + TypeScript)"]
        UI["React UI (Chat, History, Settings, Status)"]
        WSHook["useWebSocket (Heartbeat, Reconnect Backoff, Outbox Queue)"]
        AuthHook["useAuth (Auto Silent Refresh, State)"]
        APIService["ApiService (Axios/Fetch + 401 Interceptors)"]
        ElectronMain["Electron Main Process (IPC Bridge, Sandbox)"]
    end

    subgraph Gateway_Layer ["⚡ FastAPI Backend Gateway (Python 3.12+)"]
        AuthRouter["/api/auth (Register, Login, Refresh, Me)"]
        ConvRouter["/api/conversations (CRUD History)"]
        WSGateway["/ws/chat (Bidirectional Stream Gateway)"]
        ConnManager["ConnectionManager (Deduplication, Abort, Lifecycles)"]
        RateLimiter["Rate Limiter (Sliding Window Algorithm)"]
        PubSubMgr["PubSub Manager (Multi-Session Synchronization)"]
    end

    subgraph LLM_Layer ["🧠 Pluggable LLM Provider Layer"]
        LLMFactory["LLM Provider Factory"]
        MockLLM["Mock Provider (Zero-Config Simulation)"]
        OpenAILLM["OpenAI (GPT-4o, GPT-4o-mini)"]
        AnthropicLLM["Anthropic (Claude 3.5 Sonnet)"]
        GeminiLLM["Google Gemini (Gemini 1.5/2.0)"]
        OllamaLLM["Local Ollama (Llama 3, Mistral)"]
    end

    subgraph Persistence_Layer ["💾 Persistence & Cache (Docker Compose)"]
        Postgres[("PostgreSQL 16 (Users, Convs, Messages)")]
        RedisStore[("Redis 7 (Sliding Window Keys, Pub/Sub Channels)")]
        SQLiteFallback[("SQLite 3 Fallback (Zero-Docker Standalone)")]
    end

    UI --> WSHook
    UI --> AuthHook
    AuthHook --> APIService
    APIService -->|HTTP REST| AuthRouter
    APIService -->|HTTP REST| ConvRouter
    WSHook <-->|WebSocket Stream + Heartbeat| WSGateway

    WSGateway --> ConnManager
    ConnManager --> RateLimiter
    ConnManager --> LLMFactory
    ConnManager --> PubSubMgr

    LLMFactory --> MockLLM
    LLMFactory --> OpenAILLM
    LLMFactory --> AnthropicLLM
    LLMFactory --> GeminiLLM
    LLMFactory --> OllamaLLM

    RateLimiter <--> RedisStore
    PubSubMgr <--> RedisStore
    AuthRouter --> Postgres
    ConvRouter --> Postgres
    ConnManager --> Postgres

    Postgres -.->|Fallback if down| SQLiteFallback
```

---

## 🛠️ 3. Technology Stack & Technical Rationale

| Layer | Technology | Version | Rationale |
| :--- | :--- | :--- | :--- |
| **Desktop Shell** | Electron | 30.1.0 | Native cross-platform desktop application packaging with hardened IPC security context isolation. |
| **Frontend Framework** | React + TypeScript | 18.3.1 | Strongly-typed component architecture, reactive state management, and seamless stream rendering. |
| **Styling** | Tailwind CSS | 3.4.4 | Utility-first responsive design with dark mode, tailored typography, and sleek custom scrollbars. |
| **Backend API** | FastAPI (Python) | 0.111.0 | High-throughput asynchronous ASGI framework with native async/await WebSocket and REST support. |
| **Database** | PostgreSQL + SQLAlchemy 2.0 | 16 | ACID-compliant relational persistence with `asyncpg` connection pooling and cascade constraints. |
| **Cache & Session** | Redis | 7.0 | In-memory key-value store powering atomic sliding window rate limiting and distributed Pub/Sub. |
| **Containerization** | Docker & Compose | 3.8 | Reproducible single-command environment bootstrapping backend, database, and cache containers. |

---

## ✨ 4. Key Functional & Architectural Capabilities

### 1. 🔐 Robust Authentication & Silent Refresh
- **JWT Architecture**: Access tokens (short-to-medium lived) and Refresh tokens (30 days).
- **Silent Refresh**: The client automatically intercepts any 401 response and requests a fresh token pair behind the scenes. The user never experiences sudden logouts or session drops during active use.
- **BCrypt Hashing**: Industry-standard salted password hashing.

### 2. ⚡ Real-Time Streaming & Resilience
- **Bi-Directional WebSockets**: Ultra-low latency `/ws/chat` endpoint.
- **Heartbeat Ping/Pong**: Keep-alive ping sent every 20 seconds to proactively detect broken connections.
- **Exponential Reconnection Backoff**: On disconnect, the client tries reconnecting at intervals $(1s, 2s, 4s, 8s, \dots, 30s)$ with randomized jitter.
- **Offline Outbox & Work-Loss Prevention**: Messages typed while disconnected are stored in an outbox queue and automatically flushed upon reconnection.
- **Message Deduplication (Idempotency)**: Each message carries a `client_msg_id` UUID so network retries never generate duplicate AI responses.
- **Instant Stream Interruption (`abort`)**: Users can click "Stop Generating" mid-stream; the server immediately cancels the async LLM task and persists the partial response gracefully.

### 3. 🧩 Pluggable AI Provider Abstraction
The system implements a `BaseLLMProvider` abstract interface. Switching between providers requires zero changes to the core application logic:
- **Mock Provider (Default)**: Generates realistic token-by-token simulated responses with code formatting, explanations, and dynamic speed (ideal for out-of-the-box evaluator testing without requiring API keys).
- **OpenAI**: Native streaming using `gpt-4o` and `gpt-4o-mini`.
- **Anthropic**: Streaming using `claude-3-5-sonnet-20241022`.
- **Google Gemini**: Streaming using `gemini-1.5-flash` / `gemini-2.0`.
- **Ollama**: Streaming directly against local Ollama models (e.g. `llama3`, `mistral`).

### 4. 🔀 Multi-Session & Cross-Device Synchronization
- When the same user is logged in on multiple desktop windows or machines, all actions (new conversations, new messages, renamed titles, deleted chats) are published to the user's Redis Pub/Sub channel (`channel:user:{user_id}`).
- All active WebSocket listeners for that user receive synchronization events in real time and refresh their state predictably.

### 5. 🛡️ Fair Usage & Rate Limiting Strategy
- **Why Sliding Window?** Fixed-window rate limiters allow $2\times$ bursts at boundary edges. A Redis Sorted Set (ZSET) sliding-window algorithm is used to count timestamps within an exact 60-second rolling window.
- **Token Budget Limiter**: Limits per-hour token consumption to protect server resources from abusive loops.
- **Graceful Fallback**: If Redis is temporarily unavailable, an internal in-memory sliding-window counter engages automatically.

---

## 🚀 5. Quickstart Guide (Local Development)

### Option A: Complete Docker Compose Boot (Recommended)

1. **Clone the repository**:
   ```bash
   git clone <repo-url>
   cd <repo-folder>
   ```

2. **Start Backend, PostgreSQL, and Redis in Docker**:
   ```bash
   docker compose up --build -d
   ```
   *Verify health at: `http://localhost:8000/health` or open docs at `http://localhost:8000/docs`.*

3. **Start the Electron Desktop Client**:
   ```bash
   cd desktop
   npm install
   npm run electron:dev
   ```
   *(Or run `npm run dev` to access the client in your browser at `http://localhost:5173`)*

---

### Option B: Standalone Local Setup (Without Docker)

The backend features an **automatic SQLite fallback**, allowing you to run everything without running PostgreSQL or Redis!

1. **Start FastAPI Backend**:
   ```bash
   cd backend
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```

2. **Start Desktop App**:
   ```bash
   cd desktop
   npm install
   npm run dev
   ```

---

## 📡 6. WebSocket Protocol Specification

### Client to Server (`/ws/chat?token=<JWT>&client_id=<ID>`)

```json
// 1. Send Chat Prompt
{
  "type": "chat",
  "conversation_id": "conv-uuid-optional",
  "content": "Explain how WebSockets work",
  "client_msg_id": "msg-1700000000-abcde",
  "provider": "mock",
  "model": "mock-assistant-v1",
  "system_prompt": "You are a helpful assistant.",
  "temperature": 0.7
}

// 2. Abort / Stop Generation
{
  "type": "abort",
  "conversation_id": "conv-uuid"
}

// 3. Heartbeat Ping
{
  "type": "ping"
}
```

### Server to Client Events

```json
// Stream Chunk
{
  "event": "chat_chunk",
  "data": {
    "conversation_id": "conv-uuid",
    "chunk": "Hello",
    "accumulated": "Hello world",
    "chunk_index": 1
  }
}

// Stream Complete
{
  "event": "chat_complete",
  "data": {
    "conversation_id": "conv-uuid",
    "message_id": "msg-uuid",
    "content": "Hello world",
    "status": "completed",
    "tokens_used": 45
  }
}

// Rate Limited
{
  "event": "rate_limited",
  "data": {
    "message": "Rate limit exceeded. Please wait 15 seconds.",
    "retry_after": 15
  }
}
```

---

## 🧪 7. Automated Testing & Verification

Run the comprehensive pytest test suite covering authentication, JWT token refresh, sliding-window rate limiting, and conversation CRUD:

```bash
cd backend
pytest -v
```

---

## 📹 8. Suggested 15-Minute Video Walkthrough Outline

For your assessment submission video, here is a structured walkthrough agenda:

1. **System & Architecture Introduction (0:00 - 3:00)**:
   - Walk through the architecture diagram, directory layout, and design decisions.
2. **Authentication & Silent Session Refresh (3:00 - 5:30)**:
   - Demonstrate user registration, login, and show how the client handles silent token refreshes without interrupting the user.
3. **Real-Time Streaming & AI Integration (5:30 - 8:30)**:
   - Demonstrate token-by-token streaming over WebSockets.
   - Show the "Stop Generating" button canceling a stream and saving partial results.
   - Open Settings and show switching between providers (Mock, OpenAI, Anthropic, Gemini, Ollama).
4. **Reliability & Work-Loss Prevention (8:30 - 11:30)**:
   - Simulate a network drop / restart backend: demonstrate connection status indicator (Green $\rightarrow$ Yellow $\rightarrow$ Red).
   - Type a prompt while offline: show how it queues in the outbox and auto-dispatches once reconnected.
   - Trigger rate limiter and show the warning banner.
5. **Multi-Session Synchronization (11:30 - 14:00)**:
   - Open two desktop windows for the same user side-by-side.
   - Send a message in Window 1 and show Window 2 automatically receiving the updates via Redis Pub/Sub.
6. **Codebase Quality & Docker Compose Wrap-up (14:00 - 15:00)**:
   - Review `docker-compose.yml`, test suite output, and clean code structure.

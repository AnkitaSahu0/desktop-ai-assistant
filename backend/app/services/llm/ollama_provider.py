import json
import logging
from typing import AsyncGenerator, Dict, List, Optional
import httpx
from app.core.config import settings
from app.services.llm.base import BaseLLMProvider

logger = logging.getLogger(__name__)


class OllamaProvider(BaseLLMProvider):
    """Local Ollama instance provider supporting streaming chat completions."""

    def __init__(self):
        self.base_url = settings.OLLAMA_BASE_URL.rstrip("/")

    async def stream_chat(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.7,
        system_prompt: Optional[str] = None,
        api_key_override: Optional[str] = None,
        **kwargs
    ) -> AsyncGenerator[str, None]:
        model_name = model or settings.OLLAMA_MODEL or "llama3"
        api_url = f"{self.base_url}/api/chat"

        formatted_messages = []
        if system_prompt:
            formatted_messages.append({"role": "system", "content": system_prompt})
        formatted_messages.extend(messages)

        payload = {
            "model": model_name,
            "messages": formatted_messages,
            "stream": True,
            "options": {
                "temperature": temperature
            }
        }

        try:
            async with httpx.AsyncClient(timeout=120.0) as client:
                async with client.stream("POST", api_url, json=payload) as response:
                    if response.status_code != 200:
                        error_text = await response.aread()
                        logger.error(f"Ollama API error {response.status_code}: {error_text.decode('utf-8')}")
                        yield f"[Ollama Error ({response.status_code}): {error_text.decode('utf-8')}]"
                        return

                    async for line in response.aiter_lines():
                        if not line:
                            continue
                        try:
                            data_json = json.loads(line)
                            message = data_json.get("message", {})
                            content = message.get("content")
                            if content:
                                yield content
                            if data_json.get("done", False):
                                break
                        except json.JSONDecodeError:
                            continue
        except Exception as exc:
            logger.error(f"Ollama streaming exception: {exc}")
            yield f"[Ollama Connection Error (Make sure Ollama is running at {self.base_url}): {str(exc)}]"

    async def generate_title(
        self,
        user_message: str,
        model: Optional[str] = None,
        api_key_override: Optional[str] = None
    ) -> str:
        words = user_message.split()[:4]
        return " ".join(words).capitalize()[:50]

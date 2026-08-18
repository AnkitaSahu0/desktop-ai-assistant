import json
import logging
from typing import AsyncGenerator, Dict, List, Optional
import httpx
from app.core.config import settings
from app.services.llm.base import BaseLLMProvider

logger = logging.getLogger(__name__)


class AnthropicProvider(BaseLLMProvider):
    """Anthropic Claude API provider supporting streaming responses."""

    def __init__(self):
        self.api_url = "https://api.anthropic.com/v1/messages"

    async def stream_chat(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.7,
        system_prompt: Optional[str] = None,
        api_key_override: Optional[str] = None,
        **kwargs
    ) -> AsyncGenerator[str, None]:
        api_key = api_key_override or settings.ANTHROPIC_API_KEY
        if not api_key:
            yield "[Error: Anthropic API Key is not configured. Please provide an API key in Settings or server environment.]"
            return

        model_name = model or settings.ANTHROPIC_MODEL or "claude-3-5-sonnet-20241022"
        anthropic_messages = [
            {"role": "user" if m["role"] == "user" else "assistant", "content": m["content"]}
            for m in messages if m["role"] in ["user", "assistant"]
        ]

        payload = {
            "model": model_name,
            "messages": anthropic_messages,
            "max_tokens": 4096,
            "temperature": temperature,
            "stream": True,
        }
        if system_prompt:
            payload["system"] = system_prompt

        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json"
        }

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                async with client.stream("POST", self.api_url, json=payload, headers=headers) as response:
                    if response.status_code != 200:
                        error_text = await response.aread()
                        logger.error(f"Anthropic API error {response.status_code}: {error_text.decode('utf-8')}")
                        yield f"[Anthropic Error ({response.status_code}): {error_text.decode('utf-8')}]"
                        return

                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data: "):
                            continue
                        data_str = line[6:].strip()
                        try:
                            event_json = json.loads(data_str)
                            event_type = event_json.get("type")
                            if event_type == "content_block_delta":
                                delta = event_json.get("delta", {})
                                if delta.get("type") == "text_delta":
                                    yield delta.get("text", "")
                            elif event_type == "message_stop":
                                break
                        except json.JSONDecodeError:
                            continue
        except Exception as exc:
            logger.error(f"Anthropic streaming exception: {exc}")
            yield f"[Anthropic Connection Error: {str(exc)}]"

    async def generate_title(
        self,
        user_message: str,
        model: Optional[str] = None,
        api_key_override: Optional[str] = None
    ) -> str:
        words = user_message.split()[:4]
        return " ".join(words).capitalize()[:50]

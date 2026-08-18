import json
import logging
from typing import AsyncGenerator, Dict, List, Optional
import httpx
from app.core.config import settings
from app.services.llm.base import BaseLLMProvider

logger = logging.getLogger(__name__)


class OpenAIProvider(BaseLLMProvider):
    """OpenAI API provider supporting streaming chat completions."""

    def __init__(self):
        self.api_url = "https://api.openai.com/v1/chat/completions"

    async def stream_chat(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.7,
        system_prompt: Optional[str] = None,
        api_key_override: Optional[str] = None,
        **kwargs
    ) -> AsyncGenerator[str, None]:
        api_key = api_key_override or settings.OPENAI_API_KEY
        if not api_key:
            yield "[Error: OpenAI API Key is not configured. Please provide an API key in Settings or server environment.]"
            return

        model_name = model or settings.OPENAI_MODEL or "gpt-4o-mini"
        formatted_messages = []
        if system_prompt:
            formatted_messages.append({"role": "system", "content": system_prompt})
        formatted_messages.extend(messages)

        payload = {
            "model": model_name,
            "messages": formatted_messages,
            "temperature": temperature,
            "stream": True,
        }

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        }

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                async with client.stream("POST", self.api_url, json=payload, headers=headers) as response:
                    if response.status_code != 200:
                        error_text = await response.aread()
                        logger.error(f"OpenAI API error {response.status_code}: {error_text.decode('utf-8')}")
                        yield f"[OpenAI Error ({response.status_code}): {error_text.decode('utf-8')}]"
                        return

                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data: "):
                            continue
                        data_str = line[6:].strip()
                        if data_str == "[DONE]":
                            break
                        try:
                            data_json = json.loads(data_str)
                            delta = data_json.get("choices", [{}])[0].get("delta", {})
                            content = delta.get("content")
                            if content:
                                yield content
                        except json.JSONDecodeError:
                            continue
        except Exception as exc:
            logger.error(f"OpenAI streaming exception: {exc}")
            yield f"[OpenAI Connection Error: {str(exc)}]"

    async def generate_title(
        self,
        user_message: str,
        model: Optional[str] = None,
        api_key_override: Optional[str] = None
    ) -> str:
        api_key = api_key_override or settings.OPENAI_API_KEY
        if not api_key:
            words = user_message.split()[:4]
            return " ".join(words).capitalize()[:50]

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    self.api_url,
                    json={
                        "model": model or "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": "Generate a concise 3-5 word title summarizing this message. Return only the title without quotes or punctuation."},
                            {"role": "user", "content": user_message[:200]}
                        ],
                        "max_tokens": 15,
                        "temperature": 0.5
                    },
                    headers={"Authorization": f"Bearer {api_key}"}
                )
                if resp.status_code == 200:
                    data = resp.json()
                    title = data["choices"][0]["message"]["content"].strip()
                    return title[:50]
        except Exception:
            pass
        return " ".join(user_message.split()[:4]).capitalize()[:50]

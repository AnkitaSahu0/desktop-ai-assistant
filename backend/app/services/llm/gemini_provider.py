import json
import logging
from typing import AsyncGenerator, Dict, List, Optional
import httpx
from app.core.config import settings
from app.services.llm.base import BaseLLMProvider

logger = logging.getLogger(__name__)


class GeminiProvider(BaseLLMProvider):
    """Google Gemini API provider supporting streaming chat completions."""

    async def stream_chat(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.7,
        system_prompt: Optional[str] = None,
        api_key_override: Optional[str] = None,
        **kwargs
    ) -> AsyncGenerator[str, None]:
        api_key = api_key_override or settings.GEMINI_API_KEY
        if not api_key:
            yield "[Error: Gemini API Key is not configured. Please provide an API key in Settings or server environment.]"
            return

        model_name = model or settings.GEMINI_MODEL or "gemini-1.5-flash"
        api_url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:streamGenerateContent?alt=sse&key={api_key}"

        contents = []
        for m in messages:
            role = "user" if m["role"] == "user" else "model"
            contents.append({
                "role": role,
                "parts": [{"text": m["content"]}]
            })

        payload = {
            "contents": contents,
            "generationConfig": {
                "temperature": temperature
            }
        }
        if system_prompt:
            payload["systemInstruction"] = {
                "parts": [{"text": system_prompt}]
            }

        headers = {"Content-Type": "application/json"}

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                async with client.stream("POST", api_url, json=payload, headers=headers) as response:
                    if response.status_code != 200:
                        error_text = await response.aread()
                        logger.error(f"Gemini API error {response.status_code}: {error_text.decode('utf-8')}")
                        yield f"[Gemini Error ({response.status_code}): {error_text.decode('utf-8')}]"
                        return

                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data: "):
                            continue
                        data_str = line[6:].strip()
                        try:
                            data_json = json.loads(data_str)
                            candidates = data_json.get("candidates", [])
                            if candidates:
                                parts = candidates[0].get("content", {}).get("parts", [])
                                for part in parts:
                                    text = part.get("text")
                                    if text:
                                        yield text
                        except json.JSONDecodeError:
                            continue
        except Exception as exc:
            logger.error(f"Gemini streaming exception: {exc}")
            yield f"[Gemini Connection Error: {str(exc)}]"

    async def generate_title(
        self,
        user_message: str,
        model: Optional[str] = None,
        api_key_override: Optional[str] = None
    ) -> str:
        words = user_message.split()[:4]
        return " ".join(words).capitalize()[:50]

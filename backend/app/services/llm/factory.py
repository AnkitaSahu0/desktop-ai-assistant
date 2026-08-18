from typing import Dict, Optional
from app.core.config import settings
from app.services.llm.base import BaseLLMProvider
from app.services.llm.mock import MockLLMProvider
from app.services.llm.openai_provider import OpenAIProvider
from app.services.llm.anthropic_provider import AnthropicProvider
from app.services.llm.gemini_provider import GeminiProvider
from app.services.llm.ollama_provider import OllamaProvider

_providers: Dict[str, BaseLLMProvider] = {}


def get_llm_provider(provider_name: Optional[str] = None) -> BaseLLMProvider:
    """
    Factory function resolving LLM provider instance based on name or server default.
    Ensures low coupling and allows runtime swapping.
    """
    name = (provider_name or settings.DEFAULT_LLM_PROVIDER).lower().strip()

    if name not in _providers:
        if name == "openai":
            _providers[name] = OpenAIProvider()
        elif name == "anthropic":
            _providers[name] = AnthropicProvider()
        elif name == "gemini":
            _providers[name] = GeminiProvider()
        elif name == "ollama":
            _providers[name] = OllamaProvider()
        else:
            # Default to robust Mock provider
            _providers[name] = MockLLMProvider()

    return _providers[name]

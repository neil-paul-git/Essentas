"""Interface for LLMs (Claude Haiku now).

Prompts are product logic, so they live in services/. A provider only knows how to send
a system prompt and a user prompt to one vendor and get back JSON matching a schema.
"""

from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

from pydantic import BaseModel

from app.core.config import get_settings


@dataclass(frozen=True)
class LLMUsage:
    input_tokens: int
    output_tokens: int


@dataclass(frozen=True)
class LLMResult[OutputT: BaseModel]:
    output: OutputT  # already validated against the requested Pydantic model
    usage: LLMUsage
    model: str


class LLMUnavailableError(Exception):
    """The LLM couldn't answer: network error, timeout, rate limit or server error.
    Worth retrying later."""


class LLMOutputError(Exception):
    """The LLM answered, but not usably: it refused, ran out of tokens, or returned
    JSON that fails our schema. Retrying the same request may not help."""


class LLMProvider(Protocol):
    def generate[OutputT: BaseModel](
        self,
        *,
        system: str,
        prompt: str,
        output_type: type[OutputT],
        max_tokens: int,
    ) -> LLMResult[OutputT]:
        """Return output_type parsed from the model's reply.
        Raise LLMUnavailableError or LLMOutputError if that isn't possible."""
        ...


@lru_cache
def get_llm_provider() -> LLMProvider:
    """One provider per process, so the SDK's HTTP connection pool is shared.
    Overridden in tests, which must never make real (paid) LLM calls."""
    from app.providers.anthropic_llm import AnthropicLLMProvider

    settings = get_settings()
    api_key = settings.anthropic_api_key
    return AnthropicLLMProvider(
        model=settings.llm_model,
        api_key=api_key.get_secret_value() if api_key else None,
        timeout_seconds=settings.llm_timeout_seconds,
    )

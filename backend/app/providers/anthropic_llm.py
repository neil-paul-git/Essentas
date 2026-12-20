"""LLMProvider backed by the Anthropic API (Claude)."""

import logging
from typing import Any

import anthropic
from pydantic import BaseModel, ValidationError

from app.providers.llm import LLMOutputError, LLMResult, LLMUnavailableError, LLMUsage

logger = logging.getLogger(__name__)


class AnthropicLLMProvider:
    def __init__(
        self,
        model: str,
        api_key: str | None = None,
        timeout_seconds: float = 30.0,
        client: Any = None,  # tests pass a fake; anything with messages.create(**kwargs)
    ) -> None:
        self._model = model
        # api_key=None lets the SDK find credentials itself (ANTHROPIC_API_KEY in the real
        # environment, or an `ant auth login` profile). We pass it explicitly when set
        # because pydantic-settings reads backend/.env without exporting it to os.environ.
        # One retry: the mobile app is waiting on this request, so keep the worst case short.
        self._client = client or anthropic.Anthropic(
            api_key=api_key, timeout=timeout_seconds, max_retries=1
        )

    def generate[OutputT: BaseModel](
        self,
        *,
        system: str,
        prompt: str,
        output_type: type[OutputT],
        max_tokens: int,
    ) -> LLMResult[OutputT]:
        try:
            response = self._client.messages.create(
                model=self._model,
                max_tokens=max_tokens,
                system=system,
                messages=[{"role": "user", "content": prompt}],
                # Short structured tasks don't need reasoning; thinking tokens cost money.
                # Haiku 5.5 only accepts disabled thinking at effort "high" or below.
                thinking={"type": "disabled"},
                output_config={
                    "effort": "low",
                    # Structured outputs: the API constrains the reply to this JSON schema.
                    # transform_schema drops keywords the API doesn't support (e.g. maxLength);
                    # Pydantic still enforces them below.
                    "format": {
                        "type": "json_schema",
                        "schema": anthropic.transform_schema(output_type),
                    },
                },
            )
        except anthropic.APIConnectionError as exc:  # includes timeouts
            raise LLMUnavailableError("LLM request failed") from exc
        except anthropic.APIStatusError as exc:
            if exc.status_code == 429 or exc.status_code >= 500:
                raise LLMUnavailableError(f"LLM returned {exc.status_code}") from exc
            # 400/401/403/404 mean a bug or bad config (model name, key, credits).
            # Let them surface as a 500 with a traceback rather than hide them as "try later".
            raise

        usage = LLMUsage(response.usage.input_tokens, response.usage.output_tokens)
        # Logged before any output checks: a failed reply is still billed.
        logger.info(
            "LLM call model=%s output=%s input_tokens=%d output_tokens=%d stop=%s",
            self._model,
            output_type.__name__,
            usage.input_tokens,
            usage.output_tokens,
            response.stop_reason,
        )

        if response.stop_reason == "refusal":
            raise LLMOutputError("LLM declined the request")
        if response.stop_reason == "max_tokens":
            raise LLMOutputError("LLM reply was cut off at max_tokens")

        text = next((block.text for block in response.content if block.type == "text"), "")
        try:
            output = output_type.model_validate_json(text)
        except ValidationError as exc:
            raise LLMOutputError("LLM reply didn't match the expected schema") from exc

        return LLMResult(output=output, usage=usage, model=response.model)

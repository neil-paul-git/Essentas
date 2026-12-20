"""AnthropicLLMProvider with a fake SDK client: no network, no paid calls."""

from types import SimpleNamespace
from typing import Any

import anthropic
import httpx2
import pytest
from pydantic import BaseModel, Field

from app.providers.anthropic_llm import AnthropicLLMProvider
from app.providers.llm import LLMOutputError, LLMUnavailableError

MODEL = "claude-haiku-5-5"


class Dish(BaseModel):
    title: str = Field(max_length=40)
    minutes: int


def _response(text: str, stop_reason: str = "end_turn") -> SimpleNamespace:
    return SimpleNamespace(
        content=[SimpleNamespace(type="text", text=text)],
        stop_reason=stop_reason,
        usage=SimpleNamespace(input_tokens=120, output_tokens=45),
        model=MODEL,
    )


class FakeMessages:
    def __init__(self, result: Any) -> None:
        self.result = result  # a response to return, or an exception to raise
        self.calls: list[dict[str, Any]] = []

    def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


def _provider(result: Any) -> tuple[AnthropicLLMProvider, FakeMessages]:
    messages = FakeMessages(result)
    provider = AnthropicLLMProvider(model=MODEL, client=SimpleNamespace(messages=messages))
    return provider, messages


def _generate(provider: AnthropicLLMProvider):
    return provider.generate(
        system="You suggest dishes.", prompt="eggs, rice", output_type=Dish, max_tokens=500
    )


def _status_error(status: int) -> anthropic.APIStatusError:
    request = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    response = httpx2.Response(status, request=request)
    return anthropic.APIStatusError("error", response=response, body=None)


def test_returns_parsed_output_and_usage() -> None:
    provider, _ = _provider(_response('{"title": "Egg fried rice", "minutes": 15}'))

    result = _generate(provider)

    assert result.output == Dish(title="Egg fried rice", minutes=15)
    assert (result.usage.input_tokens, result.usage.output_tokens) == (120, 45)
    assert result.model == MODEL


def test_request_uses_structured_output_without_thinking() -> None:
    provider, messages = _provider(_response('{"title": "Omelette", "minutes": 5}'))

    _generate(provider)

    call = messages.calls[0]
    assert call["model"] == MODEL
    assert call["max_tokens"] == 500
    assert call["system"] == "You suggest dishes."
    assert call["messages"] == [{"role": "user", "content": "eggs, rice"}]
    assert call["thinking"] == {"type": "disabled"}
    assert call["output_config"]["effort"] == "low"
    output_format = call["output_config"]["format"]
    assert output_format["type"] == "json_schema"
    assert set(output_format["schema"]["properties"]) == {"title", "minutes"}


def test_usage_is_logged_even_when_output_is_unusable(caplog) -> None:
    provider, _ = _provider(_response("", stop_reason="refusal"))

    with (
        caplog.at_level("INFO", logger="app.providers.anthropic_llm"),
        pytest.raises(LLMOutputError),
    ):
        _generate(provider)

    assert "input_tokens=120 output_tokens=45 stop=refusal" in caplog.text


@pytest.mark.parametrize(
    ("text", "stop_reason"),
    [
        ("", "refusal"),
        ('{"title": "Egg fri', "max_tokens"),  # cut off mid-JSON
        ('{"title": "Egg fried rice"}', "end_turn"),  # missing a required field
        ('{"title": "' + "x" * 41 + '", "minutes": 5}', "end_turn"),  # too long
    ],
)
def test_unusable_replies_raise_output_error(text: str, stop_reason: str) -> None:
    provider, _ = _provider(_response(text, stop_reason))

    with pytest.raises(LLMOutputError):
        _generate(provider)


@pytest.mark.parametrize(
    "error",
    [
        anthropic.APIConnectionError(request=httpx2.Request("POST", "https://x.invalid")),
        _status_error(429),
        _status_error(500),
        _status_error(529),  # overloaded
    ],
)
def test_transient_failures_raise_unavailable(error: Exception) -> None:
    provider, _ = _provider(error)

    with pytest.raises(LLMUnavailableError):
        _generate(provider)


@pytest.mark.parametrize("status", [400, 401])
def test_config_errors_are_not_disguised_as_unavailable(status: int) -> None:
    provider, _ = _provider(_status_error(status))

    with pytest.raises(anthropic.APIStatusError):
        _generate(provider)

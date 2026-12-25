"""Interface for product databases (Open Food Facts now, USDA FoodData Central later)."""

from dataclasses import dataclass, field
from functools import lru_cache
from typing import Protocol
from uuid import UUID

from app.core.config import get_settings
from app.core.rate_limit import KeyedRateLimiter


@dataclass(frozen=True)
class ProductData:
    barcode: str
    name: str | None = None
    brand: str | None = None
    quantity_text: str | None = None
    categories: list[str] = field(default_factory=list)
    image_url: str | None = None
    # Tag lists for dietary checks, e.g. ["en:milk"], ["en:non-vegan"], ["en:halal"].
    # Empty means "not recorded", never "none": OFF data is crowd-sourced and patchy.
    allergens: list[str] = field(default_factory=list)
    traces: list[str] = field(default_factory=list)  # "may contain"
    ingredients_analysis: list[str] = field(default_factory=list)
    labels: list[str] = field(default_factory=list)


class FoodDataUnavailableError(Exception):
    """The provider couldn't answer: network error, timeout, rate limit or server error."""


class LookupLimitError(FoodDataUnavailableError):
    """This user made too many lookups; the provider wasn't asked."""

    def __init__(self, retry_after_seconds: float) -> None:
        super().__init__("Per-user product lookup limit reached")
        self.retry_after_seconds = retry_after_seconds


class FoodDataProvider(Protocol):
    source: str  # stored with each cached product, e.g. "open_food_facts"

    def lookup(self, barcode: str) -> ProductData | None:
        """Return the product, or None if the provider has no such barcode.
        Raise FoodDataUnavailableError if it can't answer right now."""
        ...


class PerUserFoodDataProvider:
    """Counts one user's lookups before passing them on, so nobody can use up the quota
    everyone shares. Cached barcodes never get here, so they don't count."""

    def __init__(
        self, provider: FoodDataProvider, limiter: KeyedRateLimiter, user_id: UUID
    ) -> None:
        self.source = provider.source
        self._provider = provider
        self._limiter = limiter
        self._user_id = user_id

    def lookup(self, barcode: str) -> ProductData | None:
        if (wait := self._limiter.try_acquire(self._user_id)) is not None:
            raise LookupLimitError(wait)
        return self._provider.lookup(barcode)


@lru_cache
def get_food_data_provider() -> FoodDataProvider:
    """One provider per process, so its HTTP connection pool and rate limiter are shared.
    Overridden in tests."""
    from app.providers.open_food_facts import OpenFoodFactsProvider

    settings = get_settings()
    return OpenFoodFactsProvider(
        base_url=settings.off_base_url,
        user_agent=f"Essentas/{settings.app_version} ({settings.off_contact})",
        timeout_seconds=settings.off_timeout_seconds,
    )

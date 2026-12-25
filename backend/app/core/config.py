from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App configuration, read from environment variables (and backend/.env if present)."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        # Validation errors would otherwise echo the input values, i.e. secrets, into logs.
        hide_input_in_errors=True,
    )

    app_name: str = "Essentas API"
    app_version: str = "0.1.0"
    environment: Literal["dev", "test", "prod"] = "dev"
    database_url: str
    # Project URL, e.g. https://<project-ref>.supabase.co. Used to verify access tokens.
    supabase_url: str
    # Only for projects on Supabase's legacy shared-secret (HS256) JWTs. Leave unset for
    # asymmetric signing keys; the API then fetches Supabase's public keys (JWKS) instead.
    supabase_jwt_secret: str | None = None

    # Open Food Facts asks every app to identify itself with a contact in the User-Agent.
    off_base_url: str = "https://world.openfoodfacts.org"
    off_contact: str = "https://github.com/neil-paul-git/Essentas"
    off_timeout_seconds: float = 5.0

    # LLM (recipe suggestions, later photo recognition). Leave the key unset locally to
    # use an `ant auth login` profile instead. SecretStr keeps it out of reprs and logs.
    anthropic_api_key: SecretStr | None = None
    llm_model: str = "claude-haiku-5-5"
    llm_timeout_seconds: float = 30.0
    # Recipe suggestions per UTC day: per user, and across all users as a cost ceiling
    # (sign-up is open, so one person could make many accounts). 0 turns suggestions off.
    recipe_suggestions_per_day: int = 10
    recipe_suggestions_global_per_day: int = 200

    # Per-user limits, so one account can't slow the API down for everyone or use up the
    # shared Open Food Facts quota (15 reads/min). Cached barcodes don't count as lookups.
    requests_per_minute: int = 120
    product_lookups_per_minute: int = 5

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, url: str) -> str:
        """Supabase hands out postgresql:// URLs, which SQLAlchemy maps to psycopg2.
        We install psycopg 3, so name that driver explicitly."""
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url


@lru_cache
def get_settings() -> Settings:
    """Build settings once and reuse them. Tests override this via app.dependency_overrides."""
    return Settings()

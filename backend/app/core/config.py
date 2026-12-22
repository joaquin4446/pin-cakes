from functools import lru_cache
from typing import Literal

from pydantic import Field, HttpUrl
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Validated settings loaded from environment variables and an optional local .env file."""

    model_config = SettingsConfigDict(
        env_prefix="PINCAKES_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Pin Cakes API"
    environment: Literal["development", "test", "production"] = "development"
    docs_enabled: bool = True
    cors_origins: list[HttpUrl] = Field(
        default_factory=lambda: [HttpUrl("http://localhost:3000")]
    )


@lru_cache

def get_settings() -> Settings:
    """Return the process-wide settings instance."""
    return Settings()

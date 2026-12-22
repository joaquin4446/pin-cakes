from functools import lru_cache
from typing import Literal

from pydantic import Field, HttpUrl, SecretStr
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
    mongodb_uri: SecretStr = Field(
        default=SecretStr("mongodb://127.0.0.1:27017/"), repr=False
    )
    mongodb_uri_alias: SecretStr | None = Field(
        default=None, validation_alias="MONGODB_URI", repr=False
    )
    mongodb_database: str = "pin_cakes_catalog_demo"
    mongodb_database_alias: str | None = Field(
        default=None, validation_alias="MONGODB_DATABASE"
    )
    mongodb_timeout_ms: int = Field(default=2000, ge=100, le=30000)
    cors_origins: list[HttpUrl] = Field(
        default_factory=lambda: [HttpUrl("http://localhost:3000")]
    )

    @property
    def resolved_mongodb_uri(self) -> SecretStr:
        return self.mongodb_uri_alias or self.mongodb_uri

    @property
    def resolved_mongodb_database(self) -> str:
        return self.mongodb_database_alias or self.mongodb_database


@lru_cache

def get_settings() -> Settings:
    """Return the process-wide settings instance."""
    return Settings()

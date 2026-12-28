import re
from functools import lru_cache
from typing import Literal

from pydantic import Field, HttpUrl, SecretStr, model_validator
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
    test_order_api_enabled: bool = False
    admin_product_drafts_enabled: bool = False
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
    session_lifetime_minutes: int = Field(default=60, ge=5, le=1440)
    session_cookie_name: str = "pin_cakes_session"
    test_session_cookie_name: str = "pin_cakes_test_session"
    test_session_cookie_secure: bool = False
    session_cookie_secure: bool | None = None
    test_order_allowed_origins: list[HttpUrl] = Field(
        default_factory=lambda: [HttpUrl("http://localhost:3000")]
    )
    cors_origins: list[HttpUrl] = Field(
        default_factory=lambda: [HttpUrl("http://localhost:3000")]
    )

    @model_validator(mode="after")
    def production_cookie_must_be_secure(self) -> "Settings":
        if self.test_session_cookie_name == self.session_cookie_name:
            raise ValueError("TEST and regular session cookies must have different names")
        if self.test_order_api_enabled and self.environment != "test":
            raise ValueError("TEST session cookies are only allowed in test environment")
        if self.test_order_api_enabled and self.test_session_cookie_secure:
            raise ValueError("local HTTP TEST sessions must not use Secure cookie")
        if self.environment == "production" and self.session_cookie_secure is False:
            raise ValueError("session cookies must use Secure in production")
        if self.test_order_api_enabled:
            validate_test_order_configuration(self)
        if self.admin_product_drafts_enabled:
            validate_admin_product_drafts_configuration(self)
        return self

    @property
    def resolved_mongodb_uri(self) -> SecretStr:
        return self.mongodb_uri_alias or self.mongodb_uri

    @property
    def resolved_mongodb_database(self) -> str:
        return self.mongodb_database_alias or self.mongodb_database

    @property
    def resolved_session_cookie_secure(self) -> bool:
        return self.environment == "production" or self.session_cookie_secure is True


_LOCAL_TEST_MONGODB_URI = re.compile(
    r"^mongodb://(?:localhost|127\.0\.0\.1|\[::1\])(?::27017)?/?$",
    re.IGNORECASE,
)


def validate_test_order_configuration(settings: Settings) -> None:
    """Fail closed unless the synthetic order API has an isolated local target."""
    if not settings.test_order_api_enabled:
        raise ValueError("test order API is disabled")
    if settings.environment != "test":
        raise ValueError("test order API can only be enabled in the test environment")
    if not re.fullmatch(r"[A-Za-z0-9_-]+_test", settings.resolved_mongodb_database):
        raise ValueError("test order API requires a MongoDB database ending in _test")
    uri = settings.resolved_mongodb_uri.get_secret_value()
    if not _LOCAL_TEST_MONGODB_URI.fullmatch(uri):
        raise ValueError("test order API requires a plain local MongoDB URI")
    if not settings.test_order_allowed_origins or any(
        not _is_local_http_origin(str(origin)) for origin in settings.test_order_allowed_origins
    ):
        raise ValueError("test order API requires explicit local HTTP origins")


def validate_admin_product_drafts_configuration(settings: Settings) -> None:
    """Fail closed unless draft writes target an explicitly isolated local MongoDB."""
    if not settings.admin_product_drafts_enabled:
        raise ValueError("admin product drafts are disabled")
    if settings.environment not in {"development", "test"}:
        raise ValueError("admin product drafts are only allowed outside production")
    if not _LOCAL_TEST_MONGODB_URI.fullmatch(settings.resolved_mongodb_uri.get_secret_value()):
        raise ValueError("admin product drafts require a plain local MongoDB URI")
    database = settings.resolved_mongodb_database
    if settings.environment == "test":
        valid_database = re.fullmatch(r"[A-Za-z0-9_-]+_test", database) is not None
    else:
        valid_database = database == "pin_cakes_catalog_demo"
    if not valid_database:
        raise ValueError("admin product drafts require an isolated local database")


def validate_pin_cakes_catalog_import_configuration(settings: Settings) -> None:
    """Allow approved-catalog writes only to the dedicated local 8C validation test DB."""
    if settings.environment != "test":
        raise ValueError("approved catalog import is restricted to the test environment")
    if settings.test_order_api_enabled:
        raise ValueError("approved catalog import requires the test order API to be disabled")
    if settings.resolved_mongodb_database != "pin_cakes_catalog_8c3_test":
        raise ValueError("approved catalog import requires the dedicated 8C.3 test database")
    if not _LOCAL_TEST_MONGODB_URI.fullmatch(settings.resolved_mongodb_uri.get_secret_value()):
        raise ValueError("approved catalog import requires a plain local MongoDB URI")


def validate_pin_cakes_catalog_validation_configuration(settings: Settings) -> None:
    """Allow 8C.4 admin validation only on its explicit isolated TEST target."""
    if settings.environment != "test":
        raise ValueError("catalog admin validation is restricted to the test environment")
    if settings.test_order_api_enabled:
        raise ValueError("catalog admin validation requires the test order API to be disabled")
    if settings.resolved_mongodb_database != "pin_cakes_catalog_8c3_test":
        raise ValueError("catalog admin validation requires the dedicated 8C.3 test database")
    if not _LOCAL_TEST_MONGODB_URI.fullmatch(settings.resolved_mongodb_uri.get_secret_value()):
        raise ValueError("catalog admin validation requires a plain local MongoDB URI")


def _is_local_http_origin(value: str) -> bool:
    try:
        url = HttpUrl(value)
    except ValueError:
        return False
    return url.scheme == "http" and url.host.lower() in {"localhost", "127.0.0.1", "::1"}


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide settings instance."""
    return Settings()

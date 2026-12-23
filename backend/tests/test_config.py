import tomllib

import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_settings_load_prefixed_environment_values(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PINCAKES_ENVIRONMENT", "production")
    monkeypatch.setenv("PINCAKES_DOCS_ENABLED", "false")
    monkeypatch.setenv("PINCAKES_CORS_ORIGINS", '["https://shop.example"]')

    settings = Settings(_env_file=None)

    assert settings.environment == "production"
    assert settings.docs_enabled is False
    assert [str(origin) for origin in settings.cors_origins] == ["https://shop.example/"]


def test_mongodb_configuration_keeps_uri_secret_and_accepts_common_variable_names(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MONGODB_URI", "mongodb://localhost:27017/private")
    monkeypatch.setenv("MONGODB_DATABASE", "pin_cakes_test")

    settings = Settings(_env_file=None)

    assert settings.resolved_mongodb_uri.get_secret_value() == "mongodb://localhost:27017/private"
    assert settings.resolved_mongodb_database == "pin_cakes_test"
    assert "private" not in repr(settings)


def test_mongodb_timeout_is_bounded() -> None:
    with pytest.raises(ValidationError):
        Settings(mongodb_timeout_ms=50, _env_file=None)


def test_settings_reject_invalid_environment() -> None:
    with pytest.raises(ValidationError):
        Settings(environment="staging", _env_file=None)  # type: ignore[arg-type]


def test_order_test_api_is_disabled_by_default() -> None:
    settings = Settings(_env_file=None)
    assert settings.test_order_api_enabled is False


def test_order_test_api_requires_test_environment_local_mongo_and_isolated_database() -> None:
    settings = Settings(
        environment="test",
        test_order_api_enabled=True,
        mongodb_uri="mongodb://127.0.0.1:27017/",
        mongodb_database="orders_test",
        _env_file=None,
    )
    assert settings.test_order_api_enabled is True

    for environment in ("development", "production"):
        with pytest.raises(ValidationError):
            Settings(
                environment=environment,
                test_order_api_enabled=True,
                mongodb_uri="mongodb://localhost/",
                mongodb_database="orders_test",
                _env_file=None,
            )


@pytest.mark.parametrize(
    ("uri", "database"),
    [
        ("mongodb://mongo.internal:27017/", "orders_test"),
        ("mongodb://localhost:27018/", "orders_test"),
        ("mongodb://localhost:27017/orders_test", "orders_test"),
        ("mongodb://user:password@localhost:27017/", "orders_test"),
        ("mongodb://localhost:27017/?directConnection=true", "orders_test"),
        ("mongodb+srv://localhost/", "orders_test"),
        ("mongodb://localhost:27017/", "orders"),
        ("mongodb://localhost:27017/", "orders_test/"),
    ],
)
def test_order_test_api_rejects_unsafe_mongo_configuration(uri: str, database: str) -> None:
    with pytest.raises(ValidationError):
        Settings(
            environment="test",
            test_order_api_enabled=True,
            mongodb_uri=uri,
            mongodb_database=database,
            _env_file=None,
        )


def test_order_test_api_checks_effective_legacy_mongo_aliases(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("MONGODB_URI", "mongodb://remote.example/")
    with pytest.raises(ValidationError):
        Settings(
            environment="test",
            test_order_api_enabled=True,
            mongodb_uri="mongodb://127.0.0.1:27017/",
            mongodb_database="orders_test",
            _env_file=None,
        )


def test_session_cookie_is_secure_in_production_and_cannot_be_disabled() -> None:
    from pydantic import ValidationError

    production = Settings(environment="production", _env_file=None)
    assert production.resolved_session_cookie_secure is True
    with pytest.raises(ValidationError):
        Settings(environment="production", session_cookie_secure=False, _env_file=None)


def test_project_runtime_dependencies_use_pymongo_not_motor() -> None:
    from importlib.metadata import PackageNotFoundError, metadata
    from pathlib import Path
    try:
        installed_metadata = metadata("pin-cakes-api")
    except PackageNotFoundError:
        project_metadata = tomllib.loads(
            (Path(__file__).parents[1] / "pyproject.toml").read_text(encoding="utf-8")
        )
        requirements = [
            requirement.lower() for requirement in project_metadata["project"].get("dependencies", [])
        ]
    else:
        requirements = [
            requirement.lower()
            for requirement in installed_metadata.get_all("Requires-Dist") or []
            if "extra ==" not in requirement
        ]

    assert any("pymongo" in requirement for requirement in requirements) or "pymongo" in (
        Path(__file__).parents[1] / "pyproject.toml"
    ).read_text(encoding="utf-8").lower()
    assert not any("motor" in requirement for requirement in requirements)

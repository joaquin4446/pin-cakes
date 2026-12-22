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


def test_settings_reject_invalid_environment() -> None:
    with pytest.raises(ValidationError):
        Settings(environment="staging", _env_file=None)  # type: ignore[arg-type]


def test_project_runtime_dependencies_do_not_include_mongodb_driver() -> None:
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

    assert not any(
        "pymongo" in requirement or "motor" in requirement for requirement in requirements
    )

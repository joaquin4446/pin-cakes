import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import app, create_app
from app.schemas.health import HealthResponse


def make_client() -> TestClient:
    settings = Settings(
        environment="test",
        docs_enabled=True,
        cors_origins=["http://localhost:3000"],
        _env_file=None,
    )
    return TestClient(create_app(settings))


def test_health_returns_documented_liveness_payload() -> None:
    response = make_client().get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "pin-cakes-api"}


def test_exported_app_and_health_response_contract() -> None:
    assert isinstance(app, FastAPI)
    assert HealthResponse.model_validate(
        {"status": "ok", "service": "pin-cakes-api"}
    ).model_dump() == {"status": "ok", "service": "pin-cakes-api"}

    with pytest.raises(ValidationError):
        HealthResponse.model_validate({"status": "ok", "service": "unexpected"})


def test_openapi_documents_health_response_model() -> None:
    schema = make_client().get("/openapi.json").json()

    operation = schema["paths"]["/api/health"]["get"]
    assert operation["responses"]["200"]["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/HealthResponse"
    }
    health_status = schema["components"]["schemas"]["HealthResponse"]["properties"]["status"]
    assert health_status["const"] == "ok"
    health_service = schema["components"]["schemas"]["HealthResponse"]["properties"]["service"]
    assert health_service["const"] == "pin-cakes-api"


def test_openapi_ui_is_available_when_enabled() -> None:
    client = make_client()

    assert client.get("/docs").status_code == 200
    assert client.get("/redoc").status_code == 200


def test_cors_preflight_allows_configured_origin_and_get() -> None:
    response = make_client().options(
        "/api/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "POST" in response.headers["access-control-allow-methods"]
    assert response.headers["access-control-allow-credentials"] == "true"


def test_cors_does_not_allow_unconfigured_origin() -> None:
    response = make_client().get(
        "/api/health", headers={"Origin": "https://untrusted.example"}
    )

    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


def test_documentation_can_be_disabled_without_disabling_health() -> None:
    client = TestClient(
        create_app(Settings(environment="test", docs_enabled=False, _env_file=None))
    )

    assert client.get("/api/health").status_code == 200
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404

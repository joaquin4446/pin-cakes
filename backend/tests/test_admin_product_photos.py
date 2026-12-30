from __future__ import annotations

import hashlib
from datetime import UTC, datetime
from io import BytesIO
from typing import Any

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from PIL import Image

from app.api.dependencies import get_auth_context, get_database
from app.core.config import Settings
from app.main import create_app
from app.repositories.admin_product_photos import (
    MAX_PRIMARY_PHOTO_BYTES,
    InvalidPrimaryPhotoError,
    normalize_primary_photo,
)


class PhotoCollection:
    def __init__(self) -> None:
        self.documents: dict[str, dict[str, Any]] = {}

    async def create_index(self, *_args: Any, **_kwargs: Any) -> str:
        return "unique-source"

    async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        document = self.documents.get(query["source_id"])
        return document.copy() if document else None

    async def find_one_and_update(
        self, query: dict[str, Any], update: dict[str, Any], *, upsert: bool, return_document: Any
    ) -> dict[str, Any] | None:
        del upsert, return_document
        previous = self.documents.get(query["source_id"])
        updated = {**(previous or {}), **update["$set"], **update.get("$setOnInsert", {})}
        self.documents[query["source_id"]] = updated
        return previous.copy() if previous else None

    async def find_one_and_delete(self, query: dict[str, Any]) -> dict[str, Any] | None:
        return self.documents.pop(query["source_id"], None)


class FakeDatabase:
    def __init__(self) -> None:
        self.photos = PhotoCollection()

    def __getitem__(self, name: str) -> Any:
        if name == "admin_product_primary_photos":
            return self.photos
        raise KeyError(name)


def _png() -> bytes:
    output = BytesIO()
    Image.new("RGB", (8, 6), "pink").save(output, format="PNG")
    return output.getvalue()


def _client(role: str | None = "ADMIN", *, enabled: bool = True) -> tuple[TestClient, FakeDatabase]:
    database = FakeDatabase()
    app = create_app(Settings(
        environment="development",
        admin_product_drafts_enabled=True,
        mongodb_uri="mongodb://127.0.0.1:27017/",
        mongodb_uri_alias=None,
        mongodb_database="pin_cakes_catalog_demo",
        mongodb_database_alias=None,
        cors_origins=["http://localhost:3000"],
        _env_file=None,
    ))
    app.dependency_overrides[get_database] = lambda: database
    if role is not None:
        app.dependency_overrides[get_auth_context] = lambda: {
            "database": database,
            "session": {"csrf_hash": hashlib.sha256(b"valid").hexdigest()},
            "user": {"id": "admin-user", "role": role, "is_active": True},
            "token": "synthetic-session",
        }
    return TestClient(app, client=("127.0.0.1", 50000)), database


def _headers(*, csrf: str = "", origin: str = "http://localhost:3000") -> dict[str, str]:
    return {"Origin": origin, "X-CSRF-Token": csrf}


def test_image_is_decoded_and_reencoded_with_metadata_stripped() -> None:
    encoded, content_type, width, height = normalize_primary_photo(_png())
    assert content_type == "image/png"
    assert (width, height) == (8, 6)
    with Image.open(BytesIO(encoded)) as image:
        assert image.format == "PNG"
        assert image.size == (8, 6)
        assert not image.getexif()


@pytest.mark.parametrize("payload", [b"<svg onload=alert(1)>", b"<html>bad</html>", b"", b"not an image"])
def test_non_raster_or_corrupted_images_are_rejected(payload: bytes) -> None:
    with pytest.raises(InvalidPrimaryPhotoError):
        normalize_primary_photo(payload)


def test_oversized_image_bytes_are_rejected() -> None:
    with pytest.raises(InvalidPrimaryPhotoError):
        normalize_primary_photo(b"x" * (MAX_PRIMARY_PHOTO_BYTES + 1))


def test_photo_upload_and_metadata_are_private(monkeypatch: pytest.MonkeyPatch) -> None:
    import app.api.routes.admin_product_photos as routes

    async def fake_save(database: Any, *, source_id: str, payload: bytes) -> dict[str, Any]:
        assert payload == _png()
        database.photos.documents[source_id] = {
            "source_id": source_id,
            "file_id": ObjectId(),
            "content_type": "image/png",
            "byte_length": len(payload),
            "width": 8,
            "height": 6,
            "updated_at": datetime.now(UTC),
        }
        return database.photos.documents[source_id]

    monkeypatch.setattr(routes, "save_primary_photo", fake_save)
    client, database = _client()
    response = client.put(
        "/api/admin/catalog/approved-products/product-vainilla/primary-photo",
        content=_png(), headers={**_headers(csrf="valid"), "Content-Type": "image/png"},
    )
    assert response.status_code == 200
    assert response.json()["source_id"] == "product-vainilla"
    assert "file_id" not in response.text
    assert len(database.photos.documents) == 1


def test_upload_requires_auth_role_origin_csrf_gate_and_allowlisted_product() -> None:
    path = "/api/admin/catalog/approved-products/product-vainilla/primary-photo"
    client, _database = _client(role=None)
    assert client.put(path, content=_png(), headers={**_headers(csrf="valid"), "Content-Type": "image/png"}).status_code == 401

    client, _database = _client(role="CUSTOMER")
    assert client.put(path, content=_png(), headers={**_headers(csrf="valid"), "Content-Type": "image/png"}).status_code == 403

    client, _database = _client()
    assert client.put(path, content=_png(), headers={"Content-Type": "image/png"}).status_code == 403
    assert client.put(path, content=_png(), headers={**_headers(), "Content-Type": "image/png"}).status_code == 403
    assert client.put(path.replace("product-vainilla", "other"), content=_png(), headers={**_headers(csrf="valid"), "Content-Type": "image/png"}).status_code == 404

    client, _database = _client(enabled=False)
    client.app.state.settings.admin_product_drafts_enabled = False
    assert client.put(path, content=_png(), headers={**_headers(csrf="valid"), "Content-Type": "image/png"}).status_code == 404


def test_upload_checks_media_type_and_streamed_body_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    client, _database = _client()
    path = "/api/admin/catalog/approved-products/product-vainilla/primary-photo"
    assert client.put(path, content=b"no", headers={**_headers(csrf="valid"), "Content-Type": "application/octet-stream"}).status_code == 415
    too_large = b"x" * (MAX_PRIMARY_PHOTO_BYTES + 1)
    assert client.put(path, content=too_large, headers={**_headers(csrf="valid"), "Content-Type": "image/png"}).status_code == 413


def test_private_read_endpoint_uses_no_store_headers(monkeypatch: pytest.MonkeyPatch) -> None:
    import app.api.routes.admin_product_photos as routes

    async def fake_read(*_args: Any, **_kwargs: Any) -> tuple[dict[str, Any], bytes]:
        return ({"content_type": "image/png"}, _png())

    monkeypatch.setattr(routes, "read_primary_photo", fake_read)
    client, _database = _client()
    response = client.get("/api/admin/catalog/approved-products/product-vainilla/primary-photo/content")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store, max-age=0"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["content-security-policy"] == "default-src 'none'; sandbox"
    assert response.headers["content-type"] == "image/png"


def test_public_catalog_does_not_add_photo_fields() -> None:
    from app.schemas.admin_catalog_hierarchy import AdminDraftProductNode

    fields = AdminDraftProductNode.model_fields
    assert "primary_photo" not in fields
    assert "photo_url" not in fields

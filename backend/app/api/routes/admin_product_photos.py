from ipaddress import ip_address
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from fastapi.responses import Response as BinaryResponse
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.api.dependencies import (
    AuthContextDep,
    get_database,
    require_csrf,
    require_roles,
    require_trusted_origin,
)
from app.core.config import validate_admin_product_drafts_configuration
from app.repositories.admin_product_drafts import is_approved_product_source
from app.repositories.admin_product_photos import (
    MAX_PRIMARY_PHOTO_BYTES,
    ApprovedProductNotFoundError,
    InvalidPrimaryPhotoError,
    delete_primary_photo,
    get_primary_photo,
    normalize_primary_photo,
    read_primary_photo,
    save_primary_photo,
)
from app.schemas.admin_product_photos import AdminProductPrimaryPhoto

router = APIRouter(prefix="/admin/catalog/approved-products", tags=["admin-product-photos"])
AdminDep = Annotated[dict, Depends(require_roles("ADMIN"))]
DatabaseDep = Annotated[AsyncDatabase, Depends(get_database)]


def _require_private_local_gate(request: Request) -> None:
    settings = request.app.state.settings
    try:
        validate_admin_product_drafts_configuration(settings)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Not found") from exc
    peer = request.client.host if request.client is not None else None
    try:
        loopback = peer is not None and ip_address(peer).is_loopback
    except ValueError:
        loopback = False
    if not loopback:
        raise HTTPException(status_code=404, detail="Not found")


PrivateGateDep = Annotated[None, Depends(_require_private_local_gate)]


def _check_source_id(source_id: str) -> None:
    if not is_approved_product_source(source_id):
        raise HTTPException(status_code=404, detail="Approved product not found")


def _database_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Catalog service is temporarily unavailable",
        headers={"Retry-After": "5"},
    )


@router.get("/{source_id}/primary-photo", response_model=AdminProductPrimaryPhoto)
async def get_photo_metadata(
    source_id: str,
    _admin: AdminDep,
    _gate: PrivateGateDep,
    database: DatabaseDep,
) -> dict:
    _check_source_id(source_id)
    try:
        photo = await get_primary_photo(database, source_id)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    if photo is None:
        raise HTTPException(status_code=404, detail="Primary photo not found")
    return _serialize_photo(photo)


@router.put("/{source_id}/primary-photo", response_model=AdminProductPrimaryPhoto)
async def put_photo(
    source_id: str,
    request: Request,
    _admin: AdminDep,
    _gate: PrivateGateDep,
    context: AuthContextDep,
    database: DatabaseDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> dict:
    _check_source_id(source_id)
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    request_content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if request_content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Unsupported image type")
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            if int(content_length) > MAX_PRIMARY_PHOTO_BYTES:
                raise HTTPException(status_code=413, detail="Image is too large")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Invalid request length") from exc
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_PRIMARY_PHOTO_BYTES:
            raise HTTPException(status_code=413, detail="Image is too large")
        body.extend(chunk)
    try:
        _normalized, detected_type, _width, _height = normalize_primary_photo(bytes(body))
    except InvalidPrimaryPhotoError as exc:
        raise HTTPException(status_code=422, detail="Invalid or unsupported image") from exc
    if detected_type != request_content_type:
        raise HTTPException(status_code=415, detail="Image media type does not match its content")
    try:
        photo = await save_primary_photo(database, source_id=source_id, payload=bytes(body))
    except ApprovedProductNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Approved product not found") from exc
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    return _serialize_photo(photo)


@router.get("/{source_id}/primary-photo/content")
async def get_photo_content(
    source_id: str,
    _admin: AdminDep,
    _gate: PrivateGateDep,
    database: DatabaseDep,
) -> Response:
    _check_source_id(source_id)
    try:
        result = await read_primary_photo(database, source_id=source_id)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Primary photo not found")
    document, content = result
    return BinaryResponse(
        content=content,
        media_type=document["content_type"],
        headers={
            "Cache-Control": "private, no-store, max-age=0",
            "Pragma": "no-cache",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
            "Content-Disposition": "inline; filename=primary-photo",
        },
    )


@router.delete("/{source_id}/primary-photo", status_code=status.HTTP_204_NO_CONTENT)
async def remove_photo(
    source_id: str,
    request: Request,
    _admin: AdminDep,
    _gate: PrivateGateDep,
    context: AuthContextDep,
    database: DatabaseDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> None:
    _check_source_id(source_id)
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    try:
        await delete_primary_photo(database, source_id=source_id)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc


def _serialize_photo(photo: dict) -> dict:
    return {
        "source_id": photo["source_id"],
        "content_type": photo["content_type"],
        "byte_length": photo["byte_length"],
        "width": photo["width"],
        "height": photo["height"],
        "updated_at": photo["updated_at"],
    }

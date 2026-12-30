from __future__ import annotations

import logging
import warnings
from datetime import UTC, datetime
from io import BytesIO
from typing import Any

from gridfs import AsyncGridFSBucket
from gridfs.errors import NoFile
from PIL import Image, ImageOps, UnidentifiedImageError
from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.repositories.admin_product_drafts import APPROVED_PRODUCT_SOURCE_IDS

MAX_PRIMARY_PHOTO_BYTES = 5 * 1024 * 1024
MAX_PRIMARY_PHOTO_PIXELS = 20_000_000
ALLOWED_FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
logger = logging.getLogger(__name__)


class InvalidPrimaryPhotoError(ValueError):
    """Photo payload is not an allowed, safely decoded image."""


class ApprovedProductNotFoundError(LookupError):
    """The approved product is allowlisted but absent from private drafts."""


def normalize_primary_photo(payload: bytes) -> tuple[bytes, str, int, int]:
    if not payload or len(payload) > MAX_PRIMARY_PHOTO_BYTES:
        raise InvalidPrimaryPhotoError
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(payload)) as source:
                image_format = source.format
                if image_format not in ALLOWED_FORMATS:
                    raise InvalidPrimaryPhotoError
                width, height = source.size
                if width <= 0 or height <= 0 or width * height > MAX_PRIMARY_PHOTO_PIXELS:
                    raise InvalidPrimaryPhotoError
                source.verify()
            with Image.open(BytesIO(payload)) as source:
                source.load()
                image = ImageOps.exif_transpose(source)
                if image_format == "JPEG":
                    image = image.convert("RGB")
                    save_options: dict[str, Any] = {"format": "JPEG", "quality": 90, "optimize": True}
                elif image_format == "PNG":
                    image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
                    save_options = {"format": "PNG", "optimize": True}
                else:
                    image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
                    save_options = {"format": "WEBP", "quality": 90, "method": 4}
                output = BytesIO()
                image.save(output, **save_options)
                normalized = output.getvalue()
                if len(normalized) > MAX_PRIMARY_PHOTO_BYTES:
                    raise InvalidPrimaryPhotoError
                return normalized, ALLOWED_FORMATS[image_format], image.width, image.height
    except InvalidPrimaryPhotoError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise InvalidPrimaryPhotoError from exc


async def _put_gridfs_file(database: AsyncDatabase, payload: bytes, mime_type: str) -> Any:
    bucket = AsyncGridFSBucket(database, bucket_name="private_product_primary_photos")
    upload = bucket.open_upload_stream(
        "primary-photo",
        metadata={"content_type": mime_type, "scope": "approved-product-primary-photo"},
    )
    try:
        await upload.write(payload)
        await upload.close()
    except (OSError, PyMongoError, TimeoutError, RuntimeError):
        if not upload.closed:
            try:
                await upload.abort()
            except (OSError, PyMongoError, TimeoutError):
                logger.exception("Could not abort incomplete private product photo upload")
        raise
    return upload._id


async def _delete_gridfs_file(database: AsyncDatabase, file_id: Any) -> None:
    bucket = AsyncGridFSBucket(database, bucket_name="private_product_primary_photos")
    try:
        await bucket.delete(file_id)
    except NoFile:
        pass


async def _read_gridfs_file(database: AsyncDatabase, file_id: Any) -> bytes:
    bucket = AsyncGridFSBucket(database, bucket_name="private_product_primary_photos")
    download = await bucket.open_download_stream(file_id)
    try:
        return await download.read(MAX_PRIMARY_PHOTO_BYTES + 1)
    finally:
        await download.close()


async def get_primary_photo(database: AsyncDatabase, source_id: str) -> dict[str, Any] | None:
    if source_id not in APPROVED_PRODUCT_SOURCE_IDS:
        return None
    document = await database["admin_product_primary_photos"].find_one({"source_id": source_id})
    return document


async def save_primary_photo(
    database: AsyncDatabase,
    *,
    source_id: str,
    payload: bytes,
) -> dict[str, Any]:
    if source_id not in APPROVED_PRODUCT_SOURCE_IDS:
        raise LookupError
    product = await database["catalog_product_drafts"].find_one(
        {"source_id": source_id, "status": "draft"}, {"_id": 1}
    )
    if product is None:
        raise ApprovedProductNotFoundError
    normalized, mime_type, width, height = normalize_primary_photo(payload)
    collection = database["admin_product_primary_photos"]
    await collection.create_index("source_id", unique=True, name="admin_product_primary_photo_source_unique")
    file_id = await _put_gridfs_file(database, normalized, mime_type)
    now = datetime.now(UTC)
    try:
        previous = await collection.find_one_and_update(
            {"source_id": source_id},
            {"$set": {
                "file_id": file_id,
                "content_type": mime_type,
                "byte_length": len(normalized),
                "width": width,
                "height": height,
                "updated_at": now,
            }, "$setOnInsert": {"source_id": source_id, "created_at": now}},
            upsert=True,
            return_document=ReturnDocument.BEFORE,
        )
    except (PyMongoError, TimeoutError, OSError):
        # A network error may leave the pointer update's outcome ambiguous. Only
        # delete the new GridFS object if a fresh read confirms it is unreferenced.
        try:
            current = await collection.find_one({"source_id": source_id, "file_id": file_id})
        except (PyMongoError, TimeoutError, OSError):
            logger.exception("Could not determine whether the new private photo pointer committed")
        else:
            if current is None:
                try:
                    await _delete_gridfs_file(database, file_id)
                except (PyMongoError, TimeoutError, OSError, RuntimeError):
                    logger.exception("Could not clean up unreferenced private product photo")
        raise
    if previous and previous.get("file_id"):
        try:
            await _delete_gridfs_file(database, previous["file_id"])
        except (PyMongoError, TimeoutError, OSError):
            # The new pointer is committed; a stale GridFS object is an orphan,
            # never a reason to roll back a successful replacement.
            logger.exception("Could not clean up replaced private product photo")
    return {"source_id": source_id, "content_type": mime_type, "byte_length": len(normalized), "width": width, "height": height, "updated_at": now}


async def delete_primary_photo(
    database: AsyncDatabase, *, source_id: str
) -> bool:
    if source_id not in APPROVED_PRODUCT_SOURCE_IDS:
        return False
    collection = database["admin_product_primary_photos"]
    previous = await collection.find_one_and_delete({"source_id": source_id})
    if previous is None:
        return False
    file_id = previous.get("file_id")
    if file_id:
        try:
            await _delete_gridfs_file(database, file_id)
        except (PyMongoError, TimeoutError, OSError):
            logger.exception("Could not clean up deleted private product photo")
    return True


async def read_primary_photo(
    database: AsyncDatabase, *, source_id: str
) -> tuple[dict[str, Any], bytes] | None:
    document = await get_primary_photo(database, source_id)
    if document is None or document.get("file_id") is None:
        return None
    content = await _read_gridfs_file(database, document["file_id"])
    if len(content) > MAX_PRIMARY_PHOTO_BYTES:
        raise OSError("Stored image exceeded configured limit")
    return document, content

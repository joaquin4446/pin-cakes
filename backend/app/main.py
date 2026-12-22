from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pymongo import AsyncMongoClient

from app.api.routes.catalog import router as catalog_router
from app.api.routes.health import router as health_router
from app.core.config import Settings, get_settings


@asynccontextmanager
async def app_lifespan(application: FastAPI) -> AsyncIterator[None]:
    """Own one lazy Mongo client per application and close it at shutdown."""
    settings: Settings = application.state.settings
    client = AsyncMongoClient(
        settings.resolved_mongodb_uri.get_secret_value(),
        tz_aware=True,
        timeoutMS=settings.mongodb_timeout_ms,
        serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
    )
    application.state.mongodb_client = client
    application.state.database = client[settings.resolved_mongodb_database]
    try:
        yield
    finally:
        await client.close()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the API application with explicit, validated runtime settings."""
    resolved_settings = settings or get_settings()
    docs_url = "/docs" if resolved_settings.docs_enabled else None
    redoc_url = "/redoc" if resolved_settings.docs_enabled else None
    openapi_url = "/openapi.json" if resolved_settings.docs_enabled else None

    application = FastAPI(
        title=resolved_settings.app_name,
        description="Pin Cakes public catalog API. Synthetic demo content only.",
        version="0.1.0",
        docs_url=docs_url,
        redoc_url=redoc_url,
        openapi_url=openapi_url,
        lifespan=app_lifespan,
    )
    application.state.settings = resolved_settings
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[str(origin).rstrip("/") for origin in resolved_settings.cors_origins],
        allow_credentials=False,
        allow_methods=["GET", "OPTIONS"],
        allow_headers=["Accept", "Content-Type"],
    )
    application.include_router(health_router, prefix="/api")
    application.include_router(catalog_router, prefix="/api")
    return application


app = create_app()

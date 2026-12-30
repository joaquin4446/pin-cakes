from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo import AsyncMongoClient
from pymongo.errors import PyMongoError

from app.api.middleware import OrderRequestBodyLimitMiddleware
from app.api.routes.admin_catalog import router as admin_catalog_router
from app.api.routes.admin_product_photos import router as admin_product_photos_router
from app.api.routes.auth import router as auth_router
from app.api.routes.catalog import router as catalog_router
from app.api.routes.customers import router as customers_router
from app.api.routes.health import router as health_router
from app.core.config import Settings, get_settings, validate_test_order_configuration


def _order_api_authorized(settings: Settings) -> bool:
    """Only publish order routes when the test-only isolation gate is enabled."""
    return settings.environment == "test" and settings.test_order_api_enabled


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
    application.state.order_indexes_ready = False
    try:
        if _order_api_authorized(settings):
            from app.repositories.orders import ensure_order_indexes

            try:
                await ensure_order_indexes(application.state.database)
                application.state.order_indexes_ready = True
            except (PyMongoError, TimeoutError, OSError):
                # Keep health/catalog available, but never accept writes without
                # the unique idempotency index established successfully.
                application.state.order_indexes_ready = False
        yield
    finally:
        await client.close()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the API application with explicit, validated runtime settings."""
    resolved_settings = settings or get_settings()
    if resolved_settings.test_order_api_enabled:
        validate_test_order_configuration(resolved_settings)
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

    @application.exception_handler(RequestValidationError)
    async def sanitized_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        # Pydantic's default error payload includes submitted values; that can
        # echo passwords/confirmations back to the caller.
        errors = [
            {key: error[key] for key in ("loc", "msg", "type") if key in error}
            for error in exc.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": errors})

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list({
            str(origin).rstrip("/")
            for origin in [
                *resolved_settings.cors_origins,
                *(resolved_settings.test_order_allowed_origins if _order_api_authorized(resolved_settings) else []),
            ]
        }),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Accept",
            "Content-Type",
            "X-CSRF-Token",
            *( ["X-PinCakes-Test-Session"] if _order_api_authorized(resolved_settings) else [] ),
            *(["Idempotency-Key"] if _order_api_authorized(resolved_settings) else []),
        ],
    )
    application.include_router(health_router, prefix="/api")
    application.include_router(catalog_router, prefix="/api")
    application.include_router(auth_router, prefix="/api")
    application.include_router(admin_catalog_router, prefix="/api")
    application.include_router(admin_product_photos_router, prefix="/api")
    application.include_router(customers_router, prefix="/api")
    if _order_api_authorized(resolved_settings):
        from app.api.routes.orders import router as orders_router

        application.include_router(orders_router, prefix="/api")
        application.add_middleware(OrderRequestBodyLimitMiddleware)
    return application


app = create_app()

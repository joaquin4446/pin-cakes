from collections.abc import Callable
from ipaddress import ip_address
from typing import Annotated, Any

from fastapi import Depends, HTTPException, Request, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.core.config import validate_test_order_configuration
from app.repositories.sessions import csrf_token_matches, find_valid_session


def get_database(request: Request) -> AsyncDatabase:
    """Return the app-owned database; tests can override this dependency."""
    return request.app.state.database


def require_test_order_api(request: Request) -> None:
    """Re-check configuration and require a loopback peer for every order request."""
    try:
        validate_test_order_configuration(request.app.state.settings)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Not found",
        ) from exc
    peer = request.client.host if request.client is not None else None
    try:
        is_loopback = peer is not None and ip_address(peer).is_loopback
    except ValueError:
        is_loopback = False
    if not is_loopback:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")


def require_auth_session_mode(request: Request) -> bool:
    """Select the isolated TEST cookie only for explicitly local TEST auth calls."""
    settings = request.app.state.settings
    is_test_session = request.headers.get("x-pincakes-test-session") == "true"
    if is_test_session:
        require_test_order_api(request)
        return True
    if settings.test_order_api_enabled:
        # A TEST-targeted process must never issue regular application sessions.
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    return False


async def get_auth_context(
    request: Request,
    database: Annotated[AsyncDatabase, Depends(get_database)],
) -> dict[str, Any]:
    settings = request.app.state.settings
    is_order_request = request.url.path.startswith("/api/orders")
    test_session = True if is_order_request else require_auth_session_mode(request)
    cookie_name = settings.test_session_cookie_name if test_session else settings.session_cookie_name
    token = request.cookies.get(cookie_name)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        session = await find_valid_session(database, token)
        if session is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required",
            )
        user = await database["users"].find_one({"_id": session["user_id"]})
    except HTTPException:
        raise
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable",
            headers={"Retry-After": "5"},
        ) from exc
    if user is None or not user.get("is_active", False):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    return {"database": database, "session": session, "user": user, "token": token}


AuthContextDep = Annotated[dict[str, Any], Depends(get_auth_context)]


async def get_current_user(context: AuthContextDep) -> dict[str, Any]:
    return context["user"]


async def get_active_user(user: Annotated[dict[str, Any], Depends(get_current_user)]) -> dict[str, Any]:
    if not user.get("is_active", False):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is inactive")
    return user


def require_roles(*roles: str) -> Callable[..., Any]:
    async def dependency(
        user: Annotated[dict[str, Any], Depends(get_active_user)],
    ) -> dict[str, Any]:
        if user.get("role") not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return user

    return dependency


def require_csrf(context: dict[str, Any], supplied_token: str | None) -> None:
    if not supplied_token or not csrf_token_matches(context["session"], supplied_token):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF validation failed")


def require_trusted_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    settings = request.app.state.settings
    is_test_request = request.url.path.startswith("/api/orders") or request.headers.get("x-pincakes-test-session") == "true"
    origins = settings.test_order_allowed_origins if is_test_request else settings.cors_origins
    trusted = {str(value).rstrip("/") for value in origins}
    if not origin or origin.rstrip("/") not in trusted:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Untrusted request origin")

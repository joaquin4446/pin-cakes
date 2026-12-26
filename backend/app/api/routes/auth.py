import asyncio
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.api.dependencies import (
    AuthContextDep,
    get_database,
    require_auth_session_mode,
    require_csrf,
    require_trusted_origin,
)
from app.core.passwords import DUMMY_PASSWORD_HASH, hash_password, verify_password
from app.repositories.sessions import (
    MAX_FAILURES,
    clear_login_failures,
    create_session,
    csrf_token_for_session,
    get_login_failure_count,
    login_rate_key,
    record_login_failure,
    revoke_session,
)
from app.repositories.users import EmailAlreadyRegistered, create_customer, public_customer
from app.schemas.users import AuthIdentity, CustomerCreated, CustomerRegistration, LoginRequest

router = APIRouter(prefix="/auth", tags=["authentication"])
DatabaseDep = Annotated[AsyncDatabase, Depends(get_database)]


@router.post(
    "/register",
    response_model=CustomerCreated,
    status_code=status.HTTP_201_CREATED,
    responses={
        409: {"description": "An account with this email already exists."},
        503: {"description": "Registration service is temporarily unavailable."},
    },
)
async def register_customer(
    payload: CustomerRegistration, request: Request, database: DatabaseDep
) -> dict:
    test_cookie = require_auth_session_mode(request)
    if test_cookie:
        require_trusted_origin(request)
    password_hash = await asyncio.to_thread(hash_password, payload.password)
    try:
        customer = await create_customer(
            database,
            first_name=payload.first_name,
            last_name=payload.last_name,
            email=str(payload.email),
            password_hash=password_hash,
        )
    except EmailAlreadyRegistered as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        ) from exc
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Registration service is temporarily unavailable",
            headers={"Retry-After": "5"},
        ) from exc
    return public_customer(customer)


def _public_identity(user: dict, csrf_token: str) -> dict:
    identifier = user.get("_id", user.get("id"))
    return {
        "id": str(identifier),
        "first_name": user["first_name"],
        "last_name": user["last_name"],
        "email": user["email"],
        "role": user["role"],
        "email_verified": bool(user.get("email_verified", False)),
        "is_active": bool(user.get("is_active", False)),
        "csrf_token": csrf_token,
    }


def _failed_login() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password",
        headers={"WWW-Authenticate": "Cookie"},
    )


def _client_address(request: Request) -> str:
    # Never trust forwarded headers unless a trusted proxy is separately configured.
    return request.client.host if request.client else "unknown"


def _set_session_cookie(response: Response, settings, token: str, *, test_cookie: bool) -> None:
    response.set_cookie(
        key=settings.test_session_cookie_name if test_cookie else settings.session_cookie_name,
        value=token,
        max_age=settings.session_lifetime_minutes * 60,
        httponly=True,
        secure=settings.test_session_cookie_secure if test_cookie else settings.resolved_session_cookie_secure,
        samesite="lax",
        path="/api",
    )


def _retry_after(started: datetime | None) -> int:
    now = datetime.now(UTC)
    return max(1, int(((started or now) + timedelta(minutes=15) - now).total_seconds()))


@router.post("/login", response_model=AuthIdentity)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    database: DatabaseDep,
) -> dict:
    test_cookie = require_auth_session_mode(request)
    require_trusted_origin(request)
    settings = request.app.state.settings
    client_address = _client_address(request)
    account_key = login_rate_key("account", str(payload.email).strip().lower())
    ip_key = login_rate_key("ip", client_address)
    try:
        account_count, account_started = await get_login_failure_count(database, account_key)
        ip_count, ip_started = await get_login_failure_count(database, ip_key)
        if account_count >= MAX_FAILURES or ip_count >= 50:
            started = account_started if account_count >= MAX_FAILURES else ip_started
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many login attempts",
                headers={"Retry-After": str(_retry_after(started))},
            )

        user = await database["users"].find_one({"email": str(payload.email)})
        password_hash = user.get("password_hash", DUMMY_PASSWORD_HASH) if user else DUMMY_PASSWORD_HASH
        # Missing users still take the password-verification path to reduce enumeration timing.
        valid_password = await asyncio.to_thread(verify_password, payload.password, password_hash)
        if user is None or not user.get("is_active", False) or not valid_password:
            account_count, account_started = await record_login_failure(database, account_key)
            ip_count, ip_started = await record_login_failure(database, ip_key)
            if account_count > MAX_FAILURES or ip_count > 50:
                started = account_started if account_count > MAX_FAILURES else ip_started
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many login attempts",
                    headers={"Retry-After": str(_retry_after(started))},
                )
            raise _failed_login()
        if user.get("role") not in {"CUSTOMER", "EMPLOYEE", "ADMIN"}:
            await record_login_failure(database, account_key)
            await record_login_failure(database, ip_key)
            raise _failed_login()

        # Keep the IP budget shared across accounts even after successful auth.
        await clear_login_failures(database, [account_key])
        token, csrf_token, _session = await create_session(
            database,
            user["_id"],
            timedelta(minutes=settings.session_lifetime_minutes),
        )
    except HTTPException:
        raise
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable",
            headers={"Retry-After": "5"},
        ) from exc

    _set_session_cookie(response, settings, token, test_cookie=test_cookie)
    return _public_identity(user, csrf_token)


@router.get("/me", response_model=AuthIdentity)
async def get_me(context: AuthContextDep) -> dict:
    csrf_token = csrf_token_for_session(context["token"])
    return _public_identity(context["user"], csrf_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request,
    context: AuthContextDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> Response:
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    settings = request.app.state.settings
    try:
        await revoke_session(context["database"], context["token"])
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable",
            headers={"Retry-After": "5"},
        ) from exc
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    test_cookie = request.url.path.startswith("/api/orders") or request.headers.get("x-pincakes-test-session") == "true"
    response.delete_cookie(
        key=settings.test_session_cookie_name if test_cookie else settings.session_cookie_name,
        path="/api",
        secure=settings.test_session_cookie_secure if test_cookie else settings.resolved_session_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return response
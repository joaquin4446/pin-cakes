from typing import Annotated, Any

from bson import ObjectId
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pymongo.errors import PyMongoError

from app.api.dependencies import AuthContextDep, require_csrf, require_roles, require_trusted_origin
from app.repositories.customer_profiles import (
    ensure_customer_profile_index,
    get_customer_profile,
    update_customer_profile,
)
from app.schemas.customer_profile import CustomerProfile, CustomerProfileUpdate

router = APIRouter(prefix="/customers", tags=["customer profile"])
CustomerContextDep = Annotated[dict[str, Any], Depends(require_roles("CUSTOMER"))]


def _profile_response(profile: dict[str, Any] | None) -> dict[str, Any]:
    if profile is None:
        return {"phone": None, "created_at": None, "updated_at": None}
    return {
        "phone": profile.get("phone"),
        "created_at": profile.get("created_at"),
        "updated_at": profile.get("updated_at"),
    }


def _unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Customer profile service is temporarily unavailable",
        headers={"Retry-After": "5"},
    )


@router.get("/me/profile", response_model=CustomerProfile)
async def read_my_profile(context: AuthContextDep, _customer: CustomerContextDep) -> dict:
    user_id = context["user"]["_id"]
    try:
        profile = await get_customer_profile(context["database"], user_id)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _unavailable() from exc
    return _profile_response(profile)


@router.patch("/me/profile", response_model=CustomerProfile)
async def update_my_profile(
    payload: CustomerProfileUpdate,
    request: Request,
    context: AuthContextDep,
    _customer: CustomerContextDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> dict:
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    user_id = context["user"]["_id"]
    if not isinstance(user_id, ObjectId):
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        await ensure_customer_profile_index(context["database"])
        profile = await update_customer_profile(context["database"], user_id, phone=payload.phone)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _unavailable() from exc
    return _profile_response(profile)
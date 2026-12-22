import asyncio
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.api.dependencies import get_database
from app.core.passwords import hash_password
from app.repositories.users import EmailAlreadyRegistered, create_customer, public_customer
from app.schemas.users import CustomerCreated, CustomerRegistration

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
async def register_customer(payload: CustomerRegistration, database: DatabaseDep) -> dict:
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
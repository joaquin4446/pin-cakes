from fastapi import APIRouter

from app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse, summary="Check API liveness")
async def read_health() -> HealthResponse:
    """Report that the API process is responding (without checking external services)."""
    return HealthResponse(status="ok", service="pin-cakes-api")

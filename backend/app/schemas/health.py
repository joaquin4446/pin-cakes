from typing import Literal

from pydantic import BaseModel, ConfigDict


class HealthResponse(BaseModel):
    """Public liveness response; it does not imply database readiness."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"]
    service: Literal["pin-cakes-api"]

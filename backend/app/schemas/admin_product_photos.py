from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AdminProductPrimaryPhoto(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source_id: str
    content_type: str
    byte_length: int = Field(gt=0, le=5 * 1024 * 1024)
    width: int = Field(gt=0)
    height: int = Field(gt=0)
    updated_at: datetime

from typing import Literal

from pydantic import BaseModel, ConfigDict


class WaitlistChoice(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    plan: Literal["student", "plus", "pro"]
    interval: Literal["monthly", "yearly"]

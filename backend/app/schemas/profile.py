from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator


class ProfileUpdateRequest(BaseModel):
    """Settings the user can change (W2); a field left out stays as it is."""

    display_name: str | None = Field(default=None, max_length=80)
    timezone: str | None = Field(default=None, max_length=64)

    @field_validator("display_name")
    @classmethod
    def _name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        name = " ".join(value.split())
        if not name:
            raise ValueError("display_name must not be empty")
        if not name.isprintable():
            raise ValueError("display_name must not contain control characters")
        return name

    @field_validator("timezone")
    @classmethod
    def _zone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        zone = value.strip()
        try:
            ZoneInfo(zone)
        # OSError: a folder of zones ("America") is not a zone.
        except (ZoneInfoNotFoundError, ValueError, OSError):
            raise ValueError("timezone must be an IANA time zone such as Europe/Berlin") from None
        return zone

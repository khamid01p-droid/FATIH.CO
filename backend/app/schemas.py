from datetime import date, datetime, time

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ServiceIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=2000)
    price_kgs: int = Field(ge=0, le=100000)
    price_is_demo: bool = False
    is_visible: bool = True
    image_url: str | None = None


class ServiceOut(ServiceIn):
    id: int
    model_config = ConfigDict(from_attributes=True)


class BookingIn(BaseModel):
    service_id: int
    starts_at: datetime
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=7, max_length=40)
    consent: bool

    @field_validator("phone")
    @classmethod
    def phone_sane(cls, value: str) -> str:
        digits = "".join(c for c in value if c.isdigit())
        if not 7 <= len(digits) <= 15:
            raise ValueError("Укажите корректный номер телефона")
        return value.strip()


class ManualBookingIn(BookingIn):
    consent: bool = True
    comment: str = Field(default="", max_length=1000)


class AppointmentStatusIn(BaseModel):
    status: str | None = None
    starts_at: datetime | None = None
    comment: str | None = Field(default=None, max_length=1000)


class ClientNotesIn(BaseModel):
    notes: str = Field(max_length=4000)


class ReviewIn(BaseModel):
    author_name: str = Field(min_length=2, max_length=100)
    rating: int = Field(ge=1, le=5)
    text: str = Field(min_length=5, max_length=2000)


class HourIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    opens_at: time | None = None
    closes_at: time | None = None


class BreakIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    starts_at: time
    ends_at: time


class ExceptionIn(BaseModel):
    exception_date: date
    is_closed: bool = True
    opens_at: time | None = None
    closes_at: time | None = None
    starts_at: time | None = None
    ends_at: time | None = None
    note: str = Field(default="", max_length=250)


class ScheduleIn(BaseModel):
    hours: list[HourIn]
    breaks: list[BreakIn] = Field(default_factory=list)
    exceptions: list[ExceptionIn] = Field(default_factory=list)


class PortfolioIn(BaseModel):
    image_url: str
    caption: str = Field(default="", max_length=250)


class LoginIn(BaseModel):
    username: str
    password: str

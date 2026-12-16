from functools import lru_cache
import os
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = Field(
        default_factory=lambda: os.getenv("DATABASE_URL") or (
            "sqlite:////tmp/fatih.db" if os.getenv("VERCEL") else "sqlite:///./fatih.db"
        )
    )
    jwt_secret: str = Field(default="development-only-change-before-deploy", min_length=32)
    admin_username: str = ""
    admin_password: str = ""
    app_timezone: str = "Asia/Bishkek"
    slot_minutes: int = Field(default=30, ge=10, le=180)
    access_token_hours: int = 12
    cookie_secure: bool = False
    cors_origins: str = "http://localhost:5173"
    public_base_url: str = "http://localhost:5173"
    upload_dir: Path = Field(
        default_factory=lambda: Path(os.getenv("UPLOAD_DIR") or (
            "/tmp/fatih-uploads" if os.getenv("VERCEL") else "./uploads"
        ))
    )
    upload_max_bytes: int = 6 * 1024 * 1024
    whatsapp_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_api_version: str = "v23.0"
    whatsapp_master_phone: str = "+996554457525"
    whatsapp_master_booking_template: str = ""
    whatsapp_client_booking_template: str = ""
    whatsapp_reminder_template: str = ""
    whatsapp_cancellation_template: str = ""
    whatsapp_language: str = "ru"

    @field_validator("app_timezone")
    @classmethod
    def timezone_must_exist(cls, value: str) -> str:
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("APP_TIMEZONE must be a valid IANA time zone") from exc
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [value.strip() for value in self.cors_origins.split(",") if value.strip()]

    @property
    def whatsapp_ready(self) -> bool:
        return bool(self.whatsapp_token and self.whatsapp_phone_number_id)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

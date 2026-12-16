import json
import re
import secrets
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (Appointment, AppointmentStatus, Break, BusinessHour, Client,
                        NotificationOutbox, OutboxStatus, ScheduleException, Service)


def normalize_phone(phone: str) -> str:
    raw = phone.strip()
    digits = "".join(c for c in raw if c.isdigit())
    if raw.startswith("+"):
        return "+" + digits
    if digits.startswith("996"):
        return "+" + digits
    if digits.startswith("0"):
        return "+996" + digits[1:]
    return "+996" + digits


def local_datetime(value: datetime) -> datetime:
    zone = ZoneInfo(settings.app_timezone)
    if value.tzinfo is None:
        return value.replace(tzinfo=zone)
    return value.astimezone(zone)


def as_utc(value: datetime) -> datetime:
    return local_datetime(value).astimezone(timezone.utc)


def appointment_json(row: Appointment) -> dict:
    start = row.starts_at
    end = row.ends_at
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    if end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    return {"id": row.id, "client_id": row.client_id, "client_name": row.client.name,
            "phone": row.client.phone, "service_id": row.service_id, "service_name": row.service_name,
            "price_kgs": row.price_kgs, "starts_at": start.isoformat(), "ends_at": end.isoformat(),
            "status": row.status.value, "source": row.source, "comment": row.comment}


def schedule_for(db: Session, day: date):
    exception = db.scalar(select(ScheduleException).where(ScheduleException.exception_date == day))
    if exception:
        if exception.is_closed:
            return None, []
        opens, closes = exception.opens_at, exception.closes_at
        pauses = [(exception.starts_at, exception.ends_at)] if exception.starts_at and exception.ends_at else []
    else:
        hour = db.scalar(select(BusinessHour).where(BusinessHour.weekday == day.weekday()))
        if not hour or not hour.opens_at or not hour.closes_at:
            return None, []
        opens, closes = hour.opens_at, hour.closes_at
        pauses = [(b.starts_at, b.ends_at) for b in db.scalars(select(Break).where(Break.weekday == day.weekday())).all()]
    if not opens or not closes or closes <= opens:
        return None, []
    return (opens, closes), pauses


def get_slots(db: Session, day: date, service_id: int, ignore_id: int | None = None) -> list[datetime]:
    service = db.get(Service, service_id)
    if not service or not service.is_visible:
        return []
    interval = timedelta(minutes=settings.slot_minutes)
    hours, pauses = schedule_for(db, day)
    if not hours:
        return []
    opens, closes = hours
    zone = ZoneInfo(settings.app_timezone)
    cursor = datetime.combine(day, opens, zone)
    close_dt = datetime.combine(day, closes, zone)
    candidates = []
    while cursor + interval <= close_dt:
        finish = cursor + interval
        if not any(cursor.time() < pause_end and finish.time() > pause_start for pause_start, pause_end in pauses):
            candidates.append(cursor)
        cursor += interval
    today = datetime.now(zone)
    if day < today.date() or day > today.date() + timedelta(days=90):
        return []
    occupied = db.scalars(select(Appointment.starts_at).where(
        Appointment.status != AppointmentStatus.CANCELLED,
        Appointment.starts_at < datetime.combine(day, time.max, zone).astimezone(timezone.utc),
        Appointment.starts_at >= datetime.combine(day, time.min, zone).astimezone(timezone.utc),
        *([Appointment.id != ignore_id] if ignore_id is not None else [])
    )).all()
    occupied_utc = {x.replace(tzinfo=timezone.utc) if x.tzinfo is None else x.astimezone(timezone.utc) for x in occupied}
    now_utc = datetime.now(timezone.utc)
    return [slot for slot in candidates if slot.astimezone(timezone.utc) not in occupied_utc and slot.astimezone(timezone.utc) > now_utc]


def enqueue(db: Session, appointment: Appointment, recipient: str, template: str, payload: dict, dedupe_key: str):
    if not template or not recipient:
        return
    if db.scalar(select(NotificationOutbox.id).where(NotificationOutbox.dedupe_key == dedupe_key)):
        return
    db.add(NotificationOutbox(appointment_id=appointment.id, recipient=recipient, template_name=template,
        payload_json=json.dumps(payload, ensure_ascii=False), status=OutboxStatus.PENDING, dedupe_key=dedupe_key))


def new_cancel_token() -> str:
    return secrets.token_urlsafe(32)


def make_client(db: Session, name: str, phone: str) -> Client:
    normalized = normalize_phone(phone)
    client = db.scalar(select(Client).where(Client.phone_normalized == normalized))
    if client:
        client.name = name.strip()
        client.phone = phone.strip()
        return client
    client = Client(name=name.strip(), phone=phone.strip(), phone_normalized=normalized)
    db.add(client)
    db.flush()
    return client

import json
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.models import Appointment, AppointmentStatus, NotificationOutbox, OutboxStatus
from app.services import appointment_json, enqueue


async def send_whatsapp(item: NotificationOutbox):
    if not settings.whatsapp_ready:
        raise RuntimeError("WhatsApp Cloud API не настроен")
    payload = json.loads(item.payload_json)
    url = f"https://graph.facebook.com/{settings.whatsapp_api_version}/{settings.whatsapp_phone_number_id}/messages"
    parameters = [{"type": "text", "text": str(value)} for value in payload.get("parameters", [])]
    body = {"messaging_product": "whatsapp", "to": item.recipient, "type": "template",
            "template": {"name": item.template_name, "language": {"code": settings.whatsapp_language},
                         "components": [{"type": "body", "parameters": parameters}]}}
    async with httpx.AsyncClient(timeout=15) as client:
        response = await client.post(url, headers={"Authorization": f"Bearer {settings.whatsapp_token}"}, json=body)
        response.raise_for_status()


def schedule_due_reminders(db, now):
    window_end = now + timedelta(hours=2, minutes=2)
    rows = db.scalars(select(Appointment).where(Appointment.status == AppointmentStatus.BOOKED,
        Appointment.starts_at >= now + timedelta(hours=2), Appointment.starts_at < window_end)).all()
    for row in rows:
        exists = db.scalar(select(NotificationOutbox.id).where(NotificationOutbox.dedupe_key == f"reminder:{row.id}"))
        if exists or not settings.whatsapp_reminder_template:
            continue
        data = appointment_json(row)
        local = datetime.fromisoformat(data["starts_at"]).astimezone(__import__("zoneinfo").ZoneInfo(settings.app_timezone))
        enqueue(db, row, row.client.phone_normalized, settings.whatsapp_reminder_template,
                {"parameters": [row.client.name, row.service_name, local.strftime("%d.%m.%Y"), local.strftime("%H:%M")]},
                f"reminder:{row.id}")


async def worker_loop():
    import asyncio
    while True:
        with SessionLocal() as db:
            now = datetime.now(timezone.utc)
            schedule_due_reminders(db, now)
            db.commit()
            item = db.scalar(select(NotificationOutbox).where(NotificationOutbox.status == OutboxStatus.PENDING,
                NotificationOutbox.next_attempt_at <= now).order_by(NotificationOutbox.id).limit(1))
            if item:
                try:
                    await send_whatsapp(item)
                    item.status = OutboxStatus.SENT
                    item.sent_at = datetime.now(timezone.utc)
                    item.last_error = ""
                    item.payload_json = "{}"
                except Exception as exc:
                    item.attempts += 1
                    item.last_error = str(exc)[:1000]
                    item.status = OutboxStatus.FAILED if item.attempts >= 8 else OutboxStatus.PENDING
                    if item.status == OutboxStatus.FAILED:
                        item.payload_json = "{}"
                    item.next_attempt_at = datetime.now(timezone.utc) + timedelta(minutes=min(2 ** item.attempts, 180))
                db.commit()
        await asyncio.sleep(20)

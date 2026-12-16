import json
import secrets
import time as clock
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine, get_db
from app.core.security import (clear_session, get_session_user,
    hash_password, hash_token, require_csrf, set_session, verify_password)
from app.models import (AdminUser, Appointment, AppointmentStatus, Break,
    BusinessHour, Client, NotificationOutbox, PortfolioItem, Review,
    ScheduleException, Service)
from app.schemas import (AppointmentStatusIn, BookingIn, ClientNotesIn,
    LoginIn, ManualBookingIn, ReviewIn, ScheduleIn, ServiceIn)
from app.services import (appointment_json, enqueue, get_slots,
    make_client, new_cancel_token, normalize_phone)

@asynccontextmanager
async def lifespan(_: FastAPI):
    # Vercel instances are ephemeral. When no managed DATABASE_URL is set,
    # use /tmp so the app can still start and serve the public site.
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        if settings.admin_username and settings.admin_password:
            master = db.scalar(select(AdminUser).where(AdminUser.username == settings.admin_username))
            if master is None:
                db.add(AdminUser(
                    username=settings.admin_username,
                    password_hash=hash_password(settings.admin_password),
                ))
                db.commit()
        if db.scalar(select(Service.id).limit(1)) is None:
            for name, price, description in [
                ("Мужская стрижка", 500, "Аккуратная стрижка с учётом ваших пожеланий."),
                ("Fade haircut", 600, "Плавный переход и чистые контуры."),
                ("Оформление бороды", 300, "Форма, контур и аккуратный финиш."),
                ("Стрижка + борода", 800, "Стрижка и оформление бороды за один визит."),
                ("Детская стрижка", 400, "Комфортная стрижка для юных гостей."),
                ("Hair styling", 200, "Укладка и финальная текстура."),
            ]:
                db.add(Service(name=name, price_kgs=price, price_is_demo=True, description=description))
            db.commit()
    yield


app = FastAPI(title="FATIH BARBER CO. API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list,
    allow_credentials=True, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token"])
settings.upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(settings.upload_dir)), name="uploads")

_review_hits: dict[str, list[float]] = {}
_login_hits: dict[str, list[float]] = {}
_booking_hits: dict[str, list[float]] = {}


def admin(request: Request, db: Session = Depends(get_db)) -> AdminUser:
    return get_session_user(request, db)


def admin_write(request: Request, db: Session = Depends(get_db)) -> AdminUser:
    require_csrf(request)
    return get_session_user(request, db)


def trim_rate_limit(bucket: dict[str, list[float]], key: str, maximum: int, window: int):
    now = clock.monotonic()
    hits = [h for h in bucket.get(key, []) if now - h < window]
    if len(hits) >= maximum:
        raise HTTPException(429, "Слишком много попыток. Попробуйте позже.")
    hits.append(now)
    bucket[key] = hits
    if len(bucket) > 10000:
        for stale_key in [k for k, values in bucket.items() if not values or now - values[-1] >= window]:
            bucket.pop(stale_key, None)


def enqueue_booking_notifications(db: Session, row: Appointment, cancel_token: str):
    zone = ZoneInfo(settings.app_timezone)
    starts = row.starts_at.replace(tzinfo=timezone.utc) if row.starts_at.tzinfo is None else row.starts_at
    local = starts.astimezone(zone)
    if settings.whatsapp_master_booking_template:
        enqueue(db, row, normalize_phone(settings.whatsapp_master_phone), settings.whatsapp_master_booking_template,
            {"parameters": [row.client.name, row.client.phone, row.service_name,
                local.strftime("%d.%m.%Y"), local.strftime("%H:%M"), row.status.value, row.id]}, f"booking-master:{row.id}")
    if settings.whatsapp_client_booking_template:
        cancel_url = f"{settings.public_base_url.rstrip('/')}/cancel/{cancel_token}"
        enqueue(db, row, row.client.phone_normalized, settings.whatsapp_client_booking_template,
            {"parameters": [row.client.name, row.service_name, local.strftime("%d.%m.%Y"),
                local.strftime("%H:%M"), cancel_url]}, f"booking-client:{row.id}")


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/public-info")
def public_info(db: Session = Depends(get_db)):
    return {"name": "FATIH BARBER CO.", "master": "Abubakir Mirkamiljanow",
        "phone": "+996 554 457 525", "experience_years": 2,
        "timezone": settings.app_timezone, "slot_minutes": settings.slot_minutes,
        "prices_are_demo": bool(db.scalar(select(Service.id).where(Service.price_is_demo.is_(True)).limit(1))),
        "whatsapp_configured": settings.whatsapp_ready,
        "contacts": {"address": None, "instagram": None, "map_url": None}}


@app.get("/api/services")
def public_services(db: Session = Depends(get_db)):
    return db.scalars(select(Service).where(Service.is_visible.is_(True)).order_by(Service.id)).all()


@app.get("/api/portfolio")
def public_portfolio(db: Session = Depends(get_db)):
    return db.scalars(select(PortfolioItem).order_by(PortfolioItem.created_at.desc())).all()


@app.get("/api/reviews")
def public_reviews(db: Session = Depends(get_db)):
    return db.scalars(select(Review).where(Review.is_approved.is_(True)).order_by(Review.created_at.desc())).all()


@app.post("/api/reviews", status_code=202)
def submit_review(payload: ReviewIn, request: Request, db: Session = Depends(get_db)):
    trim_rate_limit(_review_hits, request.client.host if request.client else "unknown", 3, 3600)
    row = Review(author_name=payload.author_name.strip(), rating=payload.rating, text=payload.text.strip())
    db.add(row)
    db.commit()
    return {"message": "Спасибо! Отзыв появится после проверки мастером."}


@app.get("/api/availability")
def availability(service_id: int, day: date, db: Session = Depends(get_db)):
    if not db.get(Service, service_id) or not db.get(Service, service_id).is_visible:
        raise HTTPException(404, "Услуга не найдена")
    slots = get_slots(db, day, service_id)
    return {"date": day.isoformat(), "slot_minutes": settings.slot_minutes,
            "slots": [s.isoformat() for s in slots]}


def create_appointment(db: Session, payload: BookingIn, source: str, comment: str = ""):
    service = db.get(Service, payload.service_id)
    if not service or not service.is_visible:
        raise HTTPException(404, "Услуга недоступна")
    starts_local = payload.starts_at
    if starts_local.tzinfo is None:
        starts_local = starts_local.replace(tzinfo=ZoneInfo(settings.app_timezone))
    starts_utc = starts_local.astimezone(timezone.utc)
    local_date = starts_local.astimezone(ZoneInfo(settings.app_timezone)).date()
    allowed = {slot.astimezone(timezone.utc) for slot in get_slots(db, local_date, service.id)}
    if starts_utc not in allowed:
        raise HTTPException(409, "Это время уже занято или недоступно. Обновите список времени.")
    client = make_client(db, payload.name, payload.phone)
    token = new_cancel_token()
    row = Appointment(client=client, service=service, service_name=service.name,
        price_kgs=service.price_kgs, starts_at=starts_utc,
        ends_at=starts_utc + timedelta(minutes=settings.slot_minutes),
        status=AppointmentStatus.BOOKED, source=source, comment=comment,
        cancellation_token_hash=hash_token(token))
    db.add(row)
    try:
        db.flush()
        enqueue_booking_notifications(db, row, token)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Это время только что заняли. Выберите другой слот.")
    db.refresh(row)
    return row, token


@app.post("/api/appointments", status_code=201)
def book(payload: BookingIn, request: Request, db: Session = Depends(get_db)):
    trim_rate_limit(_booking_hits, request.client.host if request.client else "unknown", 10, 900)
    if not payload.consent:
        raise HTTPException(422, "Для записи нужно согласие на обработку контактных данных")
    row, token = create_appointment(db, payload, "website")
    return {"appointment": appointment_json(row), "cancellation_url": f"{settings.public_base_url.rstrip('/')}/cancel/{token}",
            "whatsapp_notification_queued": bool(settings.whatsapp_ready and settings.whatsapp_client_booking_template)}


@app.get("/api/cancellations/{token}")
def cancellation_details(token: str, db: Session = Depends(get_db)):
    row = db.scalar(select(Appointment).where(Appointment.cancellation_token_hash == hash_token(token)))
    if not row:
        raise HTTPException(404, "Ссылка отмены недействительна")
    return appointment_json(row)


@app.post("/api/cancellations/{token}")
def cancel_booking(token: str, db: Session = Depends(get_db)):
    row = db.scalar(select(Appointment).where(Appointment.cancellation_token_hash == hash_token(token)))
    if not row:
        raise HTTPException(404, "Ссылка отмены недействительна")
    if row.status == AppointmentStatus.CANCELLED:
        return {"message": "Запись уже отменена", "appointment": appointment_json(row)}
    row.status = AppointmentStatus.CANCELLED
    if settings.whatsapp_cancellation_template:
        start = row.starts_at.replace(tzinfo=timezone.utc) if row.starts_at.tzinfo is None else row.starts_at
        local = start.astimezone(ZoneInfo(settings.app_timezone))
        enqueue(db, row, normalize_phone(settings.whatsapp_master_phone), settings.whatsapp_cancellation_template,
            {"parameters": [row.id, row.client.name, row.client.phone, row.service_name,
                            local.strftime("%d.%m.%Y"), local.strftime("%H:%M"), row.status.value]}, f"cancel-master:{row.id}")
    db.commit()
    return {"message": "Запись отменена", "appointment": appointment_json(row)}


@app.post("/api/admin/auth/login")
def login(payload: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    if settings.jwt_secret == "development-only-change-before-deploy":
        raise HTTPException(503, "Сначала задайте JWT_SECRET в окружении")
    trim_rate_limit(_login_hits, request.client.host if request.client else "unknown", 8, 900)
    user = db.scalar(select(AdminUser).where(AdminUser.username == payload.username))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "Неверный логин или пароль")
    csrf = set_session(response, user)
    return {"username": user.username, "csrf_token": csrf}


@app.post("/api/admin/auth/logout")
def logout(request: Request, response: Response, _: AdminUser = Depends(admin_write)):
    clear_session(response)
    return {"message": "Вы вышли"}


@app.get("/api/admin/auth/me")
def whoami(user: AdminUser = Depends(admin)):
    return {"id": user.id, "username": user.username}


@app.get("/api/admin/dashboard")
def dashboard(db: Session = Depends(get_db), _: AdminUser = Depends(admin)):
    today = datetime.now(ZoneInfo(settings.app_timezone)).date()
    start = datetime.combine(today, datetime.min.time(), ZoneInfo(settings.app_timezone)).astimezone(timezone.utc)
    finish = start + timedelta(days=1)
    todays = db.scalars(select(Appointment).where(Appointment.starts_at >= start, Appointment.starts_at < finish).order_by(Appointment.starts_at)).all()
    upcoming = db.scalars(select(Appointment).where(Appointment.starts_at >= datetime.now(timezone.utc),
        Appointment.status == AppointmentStatus.BOOKED).order_by(Appointment.starts_at).limit(6)).all()
    return {"today_count": sum(x.status != AppointmentStatus.CANCELLED for x in todays),
        "client_count": db.scalar(select(func.count(Client.id))) or 0,
        "upcoming": [appointment_json(x) for x in upcoming],
        "today": [appointment_json(x) for x in todays]}


@app.get("/api/admin/appointments")
def admin_appointments(from_date: date | None = None, to_date: date | None = None,
                       status: str | None = None, db: Session = Depends(get_db), _: AdminUser = Depends(admin)):
    query = select(Appointment).order_by(Appointment.starts_at)
    zone = ZoneInfo(settings.app_timezone)
    if from_date:
        query = query.where(Appointment.starts_at >= datetime.combine(from_date, datetime.min.time(), zone).astimezone(timezone.utc))
    if to_date:
        query = query.where(Appointment.starts_at < datetime.combine(to_date + timedelta(days=1), datetime.min.time(), zone).astimezone(timezone.utc))
    if status:
        try:
            query = query.where(Appointment.status == AppointmentStatus(status))
        except ValueError:
            raise HTTPException(422, "Неизвестный статус")
    return [appointment_json(row) for row in db.scalars(query).all()]


@app.get("/api/admin/calendar/free-slots")
def calendar_free_slots(from_date: date, to_date: date, service_id: int,
                        db: Session = Depends(get_db), _: AdminUser = Depends(admin)):
    if to_date < from_date or (to_date - from_date).days > 30:
        raise HTTPException(422, "Период календаря должен быть не длиннее 31 дня")
    service = db.get(Service, service_id)
    if not service or not service.is_visible:
        raise HTTPException(404, "Выберите доступную услугу")
    days = []
    day = from_date
    while day <= to_date:
        days.append({"date": day.isoformat(), "slots": [x.isoformat() for x in get_slots(db, day, service_id)]})
        day += timedelta(days=1)
    return {"service_id": service_id, "slot_minutes": settings.slot_minutes, "days": days}


@app.post("/api/admin/appointments", status_code=201)
def manual_booking(payload: ManualBookingIn, request: Request, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    row, _token = create_appointment(db, payload, "admin", payload.comment)
    return appointment_json(row)


@app.patch("/api/admin/appointments/{appointment_id}")
def update_appointment(appointment_id: int, payload: AppointmentStatusIn, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    row = db.get(Appointment, appointment_id)
    if not row:
        raise HTTPException(404, "Запись не найдена")
    if payload.status:
        try:
            row.status = AppointmentStatus(payload.status)
        except ValueError:
            raise HTTPException(422, "Неизвестный статус")
    if payload.starts_at:
        start = payload.starts_at if payload.starts_at.tzinfo else payload.starts_at.replace(tzinfo=ZoneInfo(settings.app_timezone))
        start_utc = start.astimezone(timezone.utc)
        local_day = start.astimezone(ZoneInfo(settings.app_timezone)).date()
        allowed = {s.astimezone(timezone.utc) for s in get_slots(db, local_day, row.service_id or 0, ignore_id=row.id)}
        if start_utc not in allowed:
            raise HTTPException(409, "Новое время недоступно")
        row.starts_at = start_utc
        row.ends_at = start_utc + timedelta(minutes=settings.slot_minutes)
    if payload.comment is not None:
        row.comment = payload.comment
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Это время только что заняли")
    db.refresh(row)
    return appointment_json(row)


@app.get("/api/admin/clients")
def clients(q: str = "", db: Session = Depends(get_db), _: AdminUser = Depends(admin)):
    query = select(Client).order_by(Client.name)
    if q.strip():
        query = query.where((Client.name.ilike(f"%{q.strip()}%")) | (Client.phone.ilike(f"%{q.strip()}%")))
    result = []
    for client in db.scalars(query).all():
        appts = db.scalars(select(Appointment).where(Appointment.client_id == client.id).order_by(Appointment.starts_at.desc())).all()
        result.append({"id": client.id, "name": client.name, "phone": client.phone, "notes": client.notes,
            "appointments": [appointment_json(a) for a in appts], "visits": sum(a.status == AppointmentStatus.COMPLETED for a in appts),
            "cancellations": sum(a.status == AppointmentStatus.CANCELLED for a in appts), "no_shows": sum(a.status == AppointmentStatus.NO_SHOW for a in appts)})
    return result


@app.get("/api/admin/clients/{client_id}")
def client_detail(client_id: int, db: Session = Depends(get_db), _: AdminUser = Depends(admin)):
    client = db.get(Client, client_id)
    if not client:
        raise HTTPException(404, "Клиент не найден")
    appts = db.scalars(select(Appointment).where(Appointment.client_id == client_id).order_by(Appointment.starts_at.desc())).all()
    return {"id": client.id, "name": client.name, "phone": client.phone, "notes": client.notes,
        "appointments": [appointment_json(a) for a in appts]}


@app.patch("/api/admin/clients/{client_id}")
def client_notes(client_id: int, payload: ClientNotesIn, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    client = db.get(Client, client_id)
    if not client:
        raise HTTPException(404, "Клиент не найден")
    client.notes = payload.notes.strip()
    db.commit()
    return {"id": client.id, "notes": client.notes}


@app.get("/api/admin/services")
def admin_services(db: Session = Depends(get_db), _: AdminUser = Depends(admin)):
    return db.scalars(select(Service).order_by(Service.id)).all()


@app.post("/api/admin/services", status_code=201)
def add_service(payload: ServiceIn, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    row = Service(**payload.model_dump())
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@app.patch("/api/admin/services/{service_id}")
def edit_service(service_id: int, payload: ServiceIn, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    row = db.get(Service, service_id)
    if not row:
        raise HTTPException(404, "Услуга не найдена")
    for key, value in payload.model_dump().items():
        setattr(row, key, value)
    db.commit()
    return row


@app.delete("/api/admin/services/{service_id}", status_code=204)
def delete_service(service_id: int, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    row = db.get(Service, service_id)
    if not row:
        raise HTTPException(404, "Услуга не найдена")
    db.delete(row)
    db.commit()


def save_upload(data: bytes, upload: UploadFile) -> str:
    if not data or len(data) > settings.upload_max_bytes:
        raise HTTPException(413, "Файл пустой или превышает 6 МБ")
    signatures = {"image/jpeg": (".jpg", b"\xff\xd8\xff"), "image/png": (".png", b"\x89PNG\r\n\x1a\n"),
                  "image/webp": (".webp", b"RIFF")}
    kind = upload.content_type or ""
    if kind not in signatures or not data.startswith(signatures[kind][1]):
        raise HTTPException(415, "Загрузите изображение JPG, PNG или WebP")
    if kind == "image/webp" and data[8:12] != b"WEBP":
        raise HTTPException(415, "Повреждённый WebP файл")
    filename = secrets.token_hex(16) + signatures[kind][0]
    target = settings.upload_dir / filename
    target.write_bytes(data)
    return f"/uploads/{filename}"


@app.post("/api/admin/portfolio", status_code=201)
async def add_portfolio(file: UploadFile = File(...), caption: str = Form(""), db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    if len(caption) > 250:
        raise HTTPException(422, "Подпись слишком длинная")
    image_url = save_upload(await file.read(settings.upload_max_bytes + 1), file)
    row = PortfolioItem(image_url=image_url, caption=caption.strip())
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@app.post("/api/admin/services/{service_id}/image")
async def service_image(service_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    row = db.get(Service, service_id)
    if not row:
        raise HTTPException(404, "Услуга не найдена")
    image_url = save_upload(await file.read(settings.upload_max_bytes + 1), file)
    if row.image_url and row.image_url.startswith("/uploads/"):
        old = (settings.upload_dir / Path(row.image_url).name).resolve()
        if old.parent == settings.upload_dir.resolve() and old.exists():
            old.unlink()
    row.image_url = image_url
    db.commit()
    return {"id": row.id, "image_url": row.image_url}


@app.delete("/api/admin/portfolio/{item_id}", status_code=204)
def delete_portfolio(item_id: int, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    row = db.get(PortfolioItem, item_id)
    if not row:
        raise HTTPException(404, "Фото не найдено")
    file_name = Path(row.image_url).name
    target = (settings.upload_dir / file_name).resolve()
    if target.parent == settings.upload_dir.resolve() and target.exists():
        target.unlink()
    db.delete(row)
    db.commit()


@app.get("/api/admin/reviews")
def all_reviews(db: Session = Depends(get_db), _: AdminUser = Depends(admin)):
    return db.scalars(select(Review).order_by(Review.created_at.desc())).all()


@app.patch("/api/admin/reviews/{review_id}")
def moderate_review(review_id: int, moderation_status: str, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    row = db.get(Review, review_id)
    if not row:
        raise HTTPException(404, "Отзыв не найден")
    if moderation_status not in {"approved", "rejected", "pending"}:
        raise HTTPException(422, "Неизвестный статус модерации")
    row.moderation_status = moderation_status
    row.is_approved = moderation_status == "approved"
    db.commit()
    return row


def schedule_payload(db: Session):
    return {"hours": db.scalars(select(BusinessHour).order_by(BusinessHour.weekday)).all(),
        "breaks": db.scalars(select(Break).order_by(Break.weekday, Break.starts_at)).all(),
        "exceptions": db.scalars(select(ScheduleException).order_by(ScheduleException.exception_date)).all(),
        "slot_minutes": settings.slot_minutes, "timezone": settings.app_timezone}


@app.get("/api/admin/schedule")
def get_schedule(db: Session = Depends(get_db), _: AdminUser = Depends(admin)):
    return schedule_payload(db)


@app.put("/api/admin/schedule")
def put_schedule(payload: ScheduleIn, db: Session = Depends(get_db), _: AdminUser = Depends(admin_write)):
    seen = set()
    for hour in payload.hours:
        if hour.weekday in seen:
            raise HTTPException(422, "День недели может быть указан один раз")
        seen.add(hour.weekday)
        if bool(hour.opens_at) != bool(hour.closes_at) or (hour.opens_at and hour.closes_at <= hour.opens_at):
            raise HTTPException(422, "Проверьте время начала и окончания рабочего дня")
    for exception in payload.exceptions:
        if not exception.is_closed and (not exception.opens_at or not exception.closes_at or exception.closes_at <= exception.opens_at):
            raise HTTPException(422, "Для открытой даты укажите корректное время работы")
    for exception in payload.exceptions:
        if not exception.is_closed and (not exception.opens_at or not exception.closes_at or exception.closes_at <= exception.opens_at):
            raise HTTPException(422, "Для открытой даты укажите корректное время работы")
    for pause in payload.breaks:
        if pause.ends_at <= pause.starts_at:
            raise HTTPException(422, "Окончание перерыва должно быть позже начала")
    exception_dates = [x.exception_date for x in payload.exceptions]
    if len(exception_dates) != len(set(exception_dates)):
        raise HTTPException(422, "Дата исключения может быть указана один раз")
    for row in db.scalars(select(BusinessHour)).all(): db.delete(row)
    for row in db.scalars(select(Break)).all(): db.delete(row)
    for row in db.scalars(select(ScheduleException)).all(): db.delete(row)
    db.flush()
    db.add_all([BusinessHour(**item.model_dump()) for item in payload.hours])
    db.add_all([Break(**item.model_dump()) for item in payload.breaks])
    db.add_all([ScheduleException(**item.model_dump()) for item in payload.exceptions])
    db.commit()
    return schedule_payload(db)


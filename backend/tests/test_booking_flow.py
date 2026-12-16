from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models import AdminUser, Appointment, AppointmentStatus, Client, Service


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(settings, "jwt_secret", "local-test-jwt-secret-that-is-long-enough")
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    # The app lifespan seeds default services via its own session factory.
    # Point it at this fixture's isolated database instead of the local DB.
    monkeypatch.setattr("app.main.SessionLocal", Session)

    def override_get_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with Session() as db:
        db.add(AdminUser(username="master", password_hash=hash_password("local-test-pass-1234")))
        db.add(Service(name="Стрижка", description="Тестовая услуга", price_kgs=500, price_is_demo=True))
        db.commit()

    try:
        with TestClient(app) as test_client:
            login = test_client.post("/api/admin/auth/login", json={"username": "master", "password": "local-test-pass-1234"})
            assert login.status_code == 200
            test_client.headers.update({"X-CSRF-Token": login.json()["csrf_token"]})
            yield test_client, Session
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def setup_schedule(client, work_day):
    hours = [{"weekday": weekday, "opens_at": None, "closes_at": None} for weekday in range(7)]
    hours[work_day.weekday()] = {"weekday": work_day.weekday(), "opens_at": "09:00", "closes_at": "12:00"}
    response = client.put("/api/admin/schedule", json={"hours": hours, "breaks": [], "exceptions": []})
    assert response.status_code == 200, response.text


def test_booking_double_booking_cancellation_and_reopened_slot(client):
    api, Session = client
    work_day = datetime.now(ZoneInfo(settings.app_timezone)).date() + timedelta(days=1)
    setup_schedule(api, work_day)
    service_id = api.get("/api/services").json()[0]["id"]
    available = api.get("/api/availability", params={"service_id": service_id, "day": work_day.isoformat()}).json()["slots"]
    assert available
    calendar = api.get("/api/admin/calendar/free-slots", params={"service_id": service_id,
        "from_date": work_day.isoformat(), "to_date": work_day.isoformat()})
    assert calendar.status_code == 200 and len(calendar.json()["days"][0]["slots"]) == len(available)
    payload = {"service_id": service_id, "starts_at": available[0], "name": "Тестовый клиент", "phone": "0554 457 525", "consent": True}
    booked = api.post("/api/appointments", json=payload)
    assert booked.status_code == 201, booked.text
    assert booked.json()["appointment"]["status"] == "Записан"
    saved = booked.json()["appointment"]
    with Session() as db:
        db.add(Appointment(client_id=saved["client_id"], service_id=service_id,
            service_name="Стрижка", price_kgs=500,
            starts_at=datetime.fromisoformat(available[0]).astimezone(ZoneInfo("UTC")),
            ends_at=datetime.fromisoformat(available[0]).astimezone(ZoneInfo("UTC")) + timedelta(minutes=settings.slot_minutes),
            status=AppointmentStatus.BOOKED, source="test"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    duplicate = api.post("/api/appointments", json=payload)
    assert duplicate.status_code == 409
    refreshed_calendar = api.get("/api/admin/calendar/free-slots", params={"service_id": service_id,
        "from_date": work_day.isoformat(), "to_date": work_day.isoformat()})
    assert available[0] not in refreshed_calendar.json()["days"][0]["slots"]
    token = booked.json()["cancellation_url"].rsplit("/", 1)[-1]
    assert api.get(f"/api/cancellations/{token}").json()["status"] == "Записан"
    cancelled = api.post(f"/api/cancellations/{token}")
    assert cancelled.status_code == 200
    assert cancelled.json()["appointment"]["status"] == "Отменено"
    reopened = api.get("/api/availability", params={"service_id": service_id, "day": work_day.isoformat()}).json()["slots"]
    assert available[0] in reopened


def test_client_phone_match_and_no_show_history(client):
    api, Session = client
    work_day = datetime.now(ZoneInfo(settings.app_timezone)).date() + timedelta(days=2)
    setup_schedule(api, work_day)
    service_id = api.get("/api/services").json()[0]["id"]
    slots = api.get("/api/availability", params={"service_id": service_id, "day": work_day.isoformat()}).json()["slots"]
    assert len(slots) >= 2
    first = api.post("/api/appointments", json={"service_id": service_id, "starts_at": slots[0], "name": "Гость", "phone": "0554 457 525", "consent": True})
    second = api.post("/api/appointments", json={"service_id": service_id, "starts_at": slots[1], "name": "Гость", "phone": "+996 554 457 525", "consent": True})
    assert first.status_code == second.status_code == 201
    client_id = first.json()["appointment"]["client_id"]
    assert second.json()["appointment"]["client_id"] == client_id
    changed = api.patch(f"/api/admin/appointments/{first.json()['appointment']['id']}", json={"status": "Не пришёл"})
    assert changed.status_code == 200
    history = api.get("/api/admin/clients").json()
    assert len(history) == 1
    assert history[0]["no_shows"] == 1
    assert len(history[0]["appointments"]) == 2
    with Session() as db:
        assert db.scalar(select(Client.id).where(Client.id == client_id)) is not None
        assert db.scalar(select(Appointment.id).where(Appointment.client_id == client_id)) is not None


def test_admin_protection_and_review_approval(client):
    api, _ = client
    api.cookies.clear()
    assert api.get("/api/admin/dashboard").status_code == 401
    assert api.post("/api/admin/services", json={"name":"Новое","description":"","price_kgs":100}).status_code == 403
    review = api.post("/api/reviews", json={"author_name": "Гость", "rating": 5, "text": "Очень аккуратная стрижка!"})
    assert review.status_code == 202
    assert api.get("/api/reviews").json() == []
    login = api.post("/api/admin/auth/login", json={"username": "master", "password": "local-test-pass-1234"})
    api.headers.update({"X-CSRF-Token": login.json()["csrf_token"]})
    pending = api.get("/api/admin/reviews").json()
    assert len(pending) == 1 and pending[0]["moderation_status"] == "pending"
    approved = api.patch(f"/api/admin/reviews/{pending[0]['id']}?moderation_status=approved", json={})
    assert approved.status_code == 200
    assert len(api.get("/api/reviews").json()) == 1


def test_admin_services_schedule_clients_uploads_and_logout(client, monkeypatch, tmp_path):
    api, _ = client
    assert api.get("/api/health").json() == {"status": "ok"}
    info = api.get("/api/public-info").json()
    assert info["name"] == "FATIH BARBER CO."
    assert api.get("/api/portfolio").json() == []

    work_day = datetime.now(ZoneInfo(settings.app_timezone)).date() + timedelta(days=1)
    setup_schedule(api, work_day)
    schedule = api.get("/api/admin/schedule")
    assert schedule.status_code == 200 and len(schedule.json()["hours"]) == 7

    service_id = api.get("/api/services").json()[0]["id"]
    created = api.post("/api/admin/services", json={"name": "Тестовая", "description": "Проверка", "price_kgs": 250})
    assert created.status_code == 201
    new_service_id = created.json()["id"]
    edited = api.patch(f"/api/admin/services/{new_service_id}", json={"name": "Тестовая 2", "description": "", "price_kgs": 300, "is_visible": False})
    assert edited.status_code == 200 and edited.json()["name"] == "Тестовая 2"
    assert all(row["id"] != new_service_id for row in api.get("/api/services").json())

    hours = [{"weekday": day, "opens_at": None, "closes_at": None} for day in range(7)]
    hours[work_day.weekday()] = {"weekday": work_day.weekday(), "opens_at": "09:00", "closes_at": "12:00"}
    exception_day = work_day + timedelta(days=7)
    saved_schedule = api.put("/api/admin/schedule", json={
        "hours": hours,
        "breaks": [{"weekday": work_day.weekday(), "starts_at": "10:00", "ends_at": "10:30"}],
        "exceptions": [{"exception_date": exception_day.isoformat(), "is_closed": True, "note": "Выходной"}],
    })
    assert saved_schedule.status_code == 200
    slots = api.get("/api/availability", params={"service_id": service_id, "day": work_day.isoformat()}).json()["slots"]
    assert slots and all(datetime.fromisoformat(slot).astimezone(ZoneInfo(settings.app_timezone)).strftime("%H:%M") != "10:00" for slot in slots)
    assert api.get("/api/availability", params={"service_id": service_id, "day": exception_day.isoformat()}).json()["slots"] == []
    assert api.put("/api/admin/schedule", json={"hours": [hours[0], hours[0]], "breaks": [], "exceptions": []}).status_code == 422

    booked = api.post("/api/appointments", json={"service_id": service_id, "starts_at": slots[0], "name": "Клиент панели", "phone": "0554 457 525", "consent": True})
    assert booked.status_code == 201
    appointment = booked.json()["appointment"]
    assert api.get("/api/admin/dashboard").status_code == 200
    assert len(api.get("/api/admin/appointments", params={"status": "Записан"}).json()) == 1
    updated = api.patch(f"/api/admin/appointments/{appointment['id']}", json={"comment": "Проверочный комментарий", "status": "Завершено"})
    assert updated.status_code == 200 and updated.json()["comment"] == "Проверочный комментарий"
    client_id = appointment["client_id"]
    assert api.get(f"/api/admin/clients/{client_id}").status_code == 200
    assert len(api.get("/api/admin/clients", params={"q": "Клиент панели"}).json()) == 1
    assert api.patch(f"/api/admin/clients/{client_id}", json={"notes": "  Предпочитает коротко  "}).json()["notes"] == "Предпочитает коротко"

    manual = api.post("/api/admin/appointments", json={"service_id": service_id, "starts_at": slots[1], "name": "Ручная запись", "phone": "0554 111 222", "comment": "По телефону"})
    assert manual.status_code == 201 and manual.json()["source"] == "admin"

    monkeypatch.setattr(settings, "upload_dir", tmp_path)
    png = b"\x89PNG\r\n\x1a\n" + b"test-image-data"
    portfolio = api.post("/api/admin/portfolio", files={"file": ("work.png", png, "image/png")}, data={"caption": "Работа"})
    assert portfolio.status_code == 201
    image_url = portfolio.json()["image_url"]
    assert (tmp_path / image_url.rsplit("/", 1)[-1]).read_bytes() == png
    service_image = api.post(f"/api/admin/services/{service_id}/image", files={"file": ("service.png", png, "image/png")})
    assert service_image.status_code == 200
    assert api.delete(f"/api/admin/portfolio/{portfolio.json()['id']}").status_code == 204
    assert not (tmp_path / image_url.rsplit("/", 1)[-1]).exists()
    assert api.delete(f"/api/admin/services/{new_service_id}").status_code == 204

    assert api.post("/api/admin/auth/logout").status_code == 200
    assert api.get("/api/admin/auth/me").status_code == 401

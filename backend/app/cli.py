import getpass

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import AdminUser


def main():
    username = input("Логин мастера: ").strip()
    password = getpass.getpass("Пароль (не менее 10 символов): ")
    if len(password) < 10:
        raise SystemExit("Пароль должен содержать не менее 10 символов")
    with SessionLocal() as db:
        existing = db.scalar(select(AdminUser).where(AdminUser.username == username))
        if existing:
            existing.password_hash = hash_password(password)
        else:
            db.add(AdminUser(username=username, password_hash=hash_password(password)))
        db.commit()
    print("Учётная запись мастера сохранена.")


if __name__ == "__main__":
    main()

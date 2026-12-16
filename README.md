# FATIH BARBER CO.

Русскоязычный сайт барбершопа и система управления записями для одного мастера. Клиент выбирает услугу и свободное время без регистрации; мастер управляет расписанием, услугами, галереей, отзывами и карточками клиентов через закрытую панель.

## Реализовано

- Адаптивный сайт с приложенной фотографией Abubakir Mirkamiljanow. Официальный файл логотипа не найден, поэтому сейчас бренд показан текстовым написанием FATIH BARBER CO.
- Каталог услуг с демонстрационными ценами, которые можно изменить в панели.
- Онлайн-запись, согласие на обработку контактных данных, поиск существующего клиента по нормализованному телефону и отмена по случайному персональному токену.
- Серверный расчёт доступности по расписанию, перерывам, исключениям и записям. Один общий интервал задаётся `SLOT_MINUTES`, без настройки длительности отдельных услуг.
- PostgreSQL и частичный уникальный индекс активных записей на начало слота — защита от параллельного бронирования. Отменённая запись освобождает время.
- Панель мастера: dashboard, список и статусы записей, ручная запись, клиентская история и заметки, услуги, фотографии услуг и работ, модерация отзывов, календарные диапазоны и расписание.
- Пароль хранится в Argon2-хеше. Панель использует `HttpOnly` cookie с JWT и CSRF-проверку для изменяющих запросов. Публичной регистрации нет.
- Отдельный worker отправляет WhatsApp-шаблоны из постоянной очереди и повторяет временно неудачные запросы. Пока интеграция не настроена, приложение не утверждает, что сообщение отправлено.

## Запуск через Docker

1. Установите Docker Desktop с поддержкой Compose.
2. Скопируйте `.env.example` в `.env`. Установите длинные случайные `POSTGRES_PASSWORD` и `JWT_SECRET`. Для локального HTTP оставьте `COOKIE_SECURE=false`; при публикации с HTTPS установите `true`, а также поменяйте `PUBLIC_BASE_URL` и `CORS_ORIGINS` на адрес сайта.
3. Из корня проекта выполните `docker compose up --build -d`. Сайт откроется на `http://localhost` (либо на порту `HTTP_PORT`). Миграция создаст таблицы, а каталог услуг заполнится демонстрационными позициями.
4. Создайте аккаунт мастера: `docker compose exec backend python -m app.cli`. Введите логин и пароль длиной не менее 10 символов. Команда поддерживает также безопасный сброс пароля.
5. Откройте `http://localhost/admin`, задайте рабочие дни и часы, проверьте цены и загрузите фотографии работ. Пока расписание пустое, слоты для записи не показываются.

Команда `docker compose down` останавливает сервисы и сохраняет данные. PostgreSQL и загруженные изображения лежат в именованных Docker volumes.

## Локальная разработка в Windows

Установите Python 3.12+ и Node.js 22+. Для разработки можно использовать SQLite; PostgreSQL и Docker для этого режима не нужны.

В PowerShell из корня проекта выполните:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item ..\.env.example .env
```

Откройте `backend/.env`: задайте собственный длинный `JWT_SECRET` и поменяйте `PUBLIC_BASE_URL` на `http://localhost:5173`. SQLite выбрана по умолчанию (`sqlite:///./fatih.db`). В том же окне PowerShell примените миграции, создайте аккаунт мастера и запустите API:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.cli
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

В новом окне PowerShell из корня проекта запустите фронтенд:

```powershell
cd frontend
npm ci
npm run dev
```

Откройте `http://localhost:5173`. Vite направляет `/api` и `/uploads` на локальный API на порту 8000. SQLite и локальные фотографии сохраняются в `backend/fatih.db` и `backend/uploads`.

Для продакшена используйте PostgreSQL: его транзакция и частичный уникальный индекс защищают от гонки параллельных записей.

## Vercel

`vercel.json` builds the Vite frontend and `server.py` exposes the FastAPI endpoints and client-side routes in one Vercel project. Set a unique `JWT_SECRET` and the master `ADMIN_USERNAME` / `ADMIN_PASSWORD` in Vercel Environment Variables. If no user exists, the app creates the configured master account on startup. For real bookings, configure `DATABASE_URL` to a managed PostgreSQL database; Vercel's `/tmp` fallback and uploaded files are temporary and not persistent. File uploads and WhatsApp queue delivery need persistent object storage and a scheduled worker before those production features are enabled.

## WhatsApp Cloud API

Нужны Meta Business, настроенный WhatsApp Business Platform, номер отправителя, серверный access token и одобренные шаблоны. Задайте `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_MASTER_PHONE`, `WHATSAPP_MASTER_BOOKING_TEMPLATE`, `WHATSAPP_CLIENT_BOOKING_TEMPLATE`, `WHATSAPP_REMINDER_TEMPLATE`, `WHATSAPP_CANCELLATION_TEMPLATE`. Версия Graph API настраивается через `WHATSAPP_API_VERSION`. После изменения конфигурации пересоздайте backend и worker.

Переменные шаблонов должны соответствовать порядку: мастер — имя клиента, телефон, услуга, дата, время, статус, ID; клиентское подтверждение — имя, услуга, дата, время, ссылка отмены; напоминание — имя, услуга, дата, время; отмена — ID, имя, телефон, услуга, дата, время, статус. Настройте русскую локаль шаблонов в Meta. Пока нет валидного токена и опубликованных шаблонов, реальные сообщения не отправляются.

## Начальные настройки

- Часовой пояс по умолчанию `Asia/Bishkek` (UTC+6), выбран по коду `+996`. Его можно поменять через `APP_TIMEZONE`.
- Общий слот — 30 минут (`SLOT_MINUTES`); отдельной настройки длительности услуг нет.
- График изначально пуст. Адрес, Instagram, карта и официальный логотип не выдуманы; их можно добавить после получения данных.
- Цена и название услуги сохраняются в записи на момент бронирования.

## API

Документация FastAPI доступна по `/docs`, проверка состояния — `/api/health`. Основные публичные маршруты: `GET /api/services`, `GET /api/availability`, `POST /api/appointments`, `GET/POST /api/cancellations/{token}`, `GET/POST /api/reviews`. Административные маршруты находятся под `/api/admin` и требуют сессию мастера; изменяющие запросы дополнительно проверяют CSRF-токен.

## Проверка

Из каталога `backend` после установки зависимостей выполните `python -m pytest -q`. Интеграционные проверки используют отдельную временную SQLite-базу; они покрывают защиту панели, занятый слот и прямое ограничение базы, отмену и освобождение времени, распознавание клиента, историю неявки и модерацию отзывов. WhatsApp-доставка требует настоящего Meta аккаунта и шаблонов, поэтому проверяется отдельно после подключения.

## Что нужно перед публикацией

Подтвердите демонстрационные цены, единый интервал слота и часовой пояс; задайте часы и перерывы мастера; предоставьте официальный логотип, адрес/ссылки, если они должны показываться; настройте домен и HTTPS; подключите WhatsApp Business и одобрите шаблоны. Для продакшена следует настроить резервное копирование PostgreSQL и постоянного хранилища изображений.

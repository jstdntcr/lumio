# Lumio

Lumio — платформа онлайн-репетиторства с каталогом преподавателей, заявками,
расписанием, индивидуальными и групповыми занятиями. В комнате занятия доступны
видеозвонок, чат, материалы и общая доска с рисованием, перемещением по полотну
и загрузкой изображений. Ученик сдаёт домашние работы и видит результаты тестов.
Репетитор проверяет работы, создаёт тесты с одним или несколькими правильными
вариантами и проверяет текстовые ответы. Запись занятия можно расшифровать
и получить краткий конспект через Groq.

В приложении четыре роли — ученик, родитель, репетитор и администратор.
Интерфейс доступен на русском, английском и белорусском языках, в светлой и тёмной темах.

**Стек** — React, TypeScript, Vite, Node.js, Express, PostgreSQL, MongoDB,
Socket.IO и WebRTC.

## Локальная разработка

Нужны Node.js 24, npm и Docker Compose. Из корня проекта запустите базы
в контейнерах. Backend и frontend запускаются в отдельных терминалах и
перезагружаются при изменении кода.

```bash
npm ci
cp -n .env.example backend/.env
docker compose up -d --wait postgres mongo
```

В `backend/.env` задайте разные `JWT_SECRET`, `JWT_REFRESH_SECRET` и
`MFA_ENCRYPTION_KEY`, сгенерировав каждое значение через `openssl rand -hex 32`.
Порты по умолчанию — `5432` для PostgreSQL и `27017` для MongoDB. Если порт
занят, задайте `POSTGRES_PORT` или `MONGO_PORT` в корневом `.env` и измените
соответствующий порт в `DATABASE_URL` или `MONGO_URI` в `backend/.env`.
Для просмотра данных в DBeaver и MongoDB Compass используйте параметры этих строк.

Запустите backend из корня проекта. На новой демонстрационной базе выполните
`npm run db:seed` после миграций, чтобы создать демоаккаунты.

```bash
cd backend
npm ci
npm run db:migrate
npm run dev
```

Из корня проекта в другом терминале запустите frontend.

```bash
cd frontend
npm ci
npm run dev
```

Сайт открывается на `http://localhost:5173`. Готовность API и баз проверяется
по `http://localhost:5000/ready`.

В режиме разработки на странице входа доступны кнопки демоаккаунтов.
Пароль демоаккаунтов — `password123`. Для репетитора и администратора требуется
Authenticator. Дополнительный набор загружается командой `npm run db:seed:demo`
из `backend/` при запущенных базах. Он включает 24 репетиторов, 40 учеников,
16 родителей, занятия и 180 отзывов. Можно войти как `student.01@lumio.example.test`,
`tutor.01@lumio.example.test` или `parent.01@lumio.example.test` с тем же паролем.

## Запуск всего приложения в Docker

Скопируйте `.env.docker.example` в `.env.docker.local`. Задайте пароли обеих баз,
два JWT-секрета и ключ MFA. Для новой установки сгенерируйте каждое значение
через `openssl rand -hex 32`. Чтобы использовать уже созданные тома PostgreSQL
и MongoDB, укажите текущие логины и пароли этих баз. Существующие загрузки
из `backend/uploads` при переносе локальной базы скопируйте в том приложения.

```bash
cp -n .env.docker.example .env.docker.local
# Заполните .env.docker.local перед запуском.
docker compose --env-file .env.docker.local \
  -f docker-compose.yml -f docker-compose.app.yml \
  up -d --build --wait
```

Сайт открывается на `http://localhost:8080`, а `/ready` проверяет готовность API
и обеих баз. Контейнер `migrate` применяет миграции и завершается с кодом `0`.
Для доступа через браузер на этом компьютере используются
`CLIENT_URL=http://localhost:8080` и `COOKIE_SECURE=false`.
Если порты баз уже менялись или заняты, задайте `POSTGRES_PORT` и при необходимости
`MONGO_PORT` в `.env.docker.local`.

## Публичный запуск на OVHcloud VPS

На сервере с Docker Engine и Docker Compose направьте DNS-запись домена или
поддомена на публичный IP VPS. Откройте TCP-порты `80` и `443` для Caddy.
Для администрирования оставьте SSH доступным со своего адреса.

В каталоге проекта на VPS скопируйте `.env.docker.example` в `.env.production`.
Укажите имя хоста без `https://` в `LUMIO_DOMAIN` и заполните реквизиты баз,
два JWT-секрета и ключ MFA. При обновлении используйте существующие параметры.

```bash
cp -n .env.docker.example .env.production
# Заполните .env.production перед запуском.
docker compose --env-file .env.production \
  -f docker-compose.yml -f docker-compose.app.yml -f docker-compose.public.yml \
  up -d --build --wait
```

Compose применяет миграции и заполняет справочник предметов. Caddy выдаёт HTTPS
для указанного домена. PostgreSQL и MongoDB доступны внутри сети Compose.
Данные, загрузки и сертификаты хранятся в именованных томах. Для демонстрационных
аккаунтов используйте отдельное тестовое окружение с `db:seed`.

После запуска откройте `https://<ваш-домен>/ready`, проверьте вход и загрузку
файла через браузер. Чтобы обновить приложение, повторите команду запуска
из каталога с новой версией проекта.

## HTTPS и телефон

Из корня, после установки зависимостей обоих приложений:

```bash
npm run dev:https:setup
npm run dev:https
```

Для настройки нужны `mkcert` и `certutil`. Лаунчер выводит HTTPS-адрес сайта
и страницу установки сертификата для iPhone. Телефон и ноутбук должны находиться
в одной сети. На iPhone установите профиль CA и включите полное доверие ему
в «Настройки → Основные → Об этом устройстве → Доверие сертификатам».
При смене IP повторите настройку. Остановите обычные dev-серверы перед HTTPS-запуском.

## Внешние сервисы

Ключи задаются в `backend/.env` при разработке, `.env.docker.local` при локальном
запуске всего приложения в Docker или `.env.production` на VPS.

- **Google:** создайте OAuth-клиент типа Web application в Google Cloud,
  настройте экран согласия и тестовых пользователей. Задайте `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET` и `GOOGLE_CALLBACK_URL`. При разработке адрес возврата —
  `http://localhost:5000/api/auth/google/callback`, в локальном Docker —
  `http://localhost:8080/api/auth/google/callback`. На VPS Compose формирует
  `https://<ваш-домен>/api/auth/google/callback` из `LUMIO_DOMAIN`. Зарегистрируйте
  точный адрес возврата в Google Cloud, включая схему, порт и путь.
  [Инструкция Google](https://developers.google.com/identity/protocols/oauth2/web-server).
- **Письма Gmail:** включите двухэтапную проверку Google и создайте
  [пароль приложения](https://myaccount.google.com/apppasswords).
  Укажите `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`,
  `SMTP_USER`, `SMTP_PASSWORD` и `SMTP_FROM`. После изменения настроек перезапустите
  backend. Проверка `npm run mail:verify` из `backend/` подтверждает TLS-соединение
  и аутентификацию. В Docker выполните ту же команду внутри контейнера через
  `docker compose … exec backend npm run mail:verify`, используя параметры Compose
  из команды запуска. Доставку можно проверить тестовой заявкой.
- **Подтверждение регистрации:** после подключения SMTP установите
  `REQUIRE_EMAIL_VERIFICATION=true` и примените миграции. При регистрации с паролем
  пользователь получает одноразовую ссылку, действующую 24 часа, и вводит
  указанный при регистрации пароль. Для входа через Google используется адрес,
  подтверждённый Google.
- **ИИ:** задайте `GROQ_API_KEY`. Модели указаны в `.env.example`.
  Запись идёт через вкладку репетитора; аудио хранится 30 дней, тексты — до удаления.
  Белорусская расшифровка требует ручной проверки качества.
- **Звонки между разными сетями:** настройте TURN через `RTC_TURN_URLS`
  и `RTC_TURN_SECRET`.

## Команды и структура

| Каталог | Команда | Назначение |
| --- | --- | --- |
| корень | `npm run format:check` | Проверка форматирования |
| корень | `npm run test:https` | Проверка HTTPS-лаунчера |
| backend | `npm run db:migrate` | Обновление схемы БД |
| backend | `npm run test:integration` | Интеграционные тесты на отдельных тестовых БД |
| frontend | `npm test` | Модульные тесты |
| frontend | `npm run test:e2e` | Браузерные тесты; нужен Chromium Playwright |
| frontend | `npm run build` | Проверка TypeScript и сборка в `dist/` |
| frontend | `npm run screenshots:help` | Обновление снимков для помощи |

`backend/` — API и данные, `frontend/` — интерфейс, `scripts/` — локальный HTTPS.
Помощь со скриншотами, условия использования и политика конфиденциальности:
`/help`, `/terms`, `/privacy`. Админ-панель: `/admin`.

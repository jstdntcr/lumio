# Lumio

Платформа онлайн-репетиторства: поиск преподавателей, заявки, групповые занятия,
расписание, видеозвонки, чат, материалы и ИИ-саммари. Роли: ученик, родитель,
репетитор и администратор. Интерфейс: RU / EN / BY, светлая и тёмная темы.

**Стек:** React, TypeScript, Vite; Node.js, Express, PostgreSQL, MongoDB, Socket.IO, WebRTC.

## Запуск

Нужны Node.js 24, npm и Docker Compose. Команды выполняются из корня проекта.

```bash
npm ci
cp .env.example backend/.env
docker compose up -d
```

В `backend/.env` задайте разные `JWT_SECRET`, `JWT_REFRESH_SECRET` и
`MFA_ENCRYPTION_KEY`, сгенерировав каждое значение через `openssl rand -hex 32`.
Проверьте порты и реквизиты баз в `DATABASE_URL` и `MONGO_URI`.
Существующий `.env` при обновлении не перезаписывайте.

Backend:

```bash
cd backend
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Frontend в другом терминале:

```bash
cd frontend
npm ci
npm run dev
```

Сайт: `http://localhost:5173`, проверка backend: `http://localhost:5000/health`.
Демо-вход доступен кнопками на странице авторизации; пароль демоаккаунтов —
`password123`. Для репетиторов и администраторов обязателен Authenticator.
При обновлении применяйте миграции и перезапускайте серверы; seed нужен для
первоначального заполнения демоданными.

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

Все ключи хранятся только в `backend/.env`.

- **Google:** создайте OAuth-клиент типа Web application в Google Cloud,
  настройте экран согласия и тестовых пользователей. Задайте `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`. Для локального HTTP callback:
  `http://localhost:5000/api/auth/google/callback`, `CLIENT_URL=http://localhost:5173`.
  Callback должен точно совпадать с разрешённым в Google. Для телефона нужен
  публичный HTTPS-домен: локальный IP с mkcert для Google OAuth не подходит.
  [Инструкция Google](https://developers.google.com/identity/protocols/oauth2/web-server).
- **Письма Gmail:** включите двухэтапную проверку Google и создайте
  [пароль приложения](https://myaccount.google.com/apppasswords).
  Укажите `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`,
  `SMTP_USER`, `SMTP_PASSWORD` и `SMTP_FROM`. Затем выполните
  `cd backend && npm run mail:verify` и перезапустите backend.
  Проверка подтверждает подключение, реальную доставку проверяйте тестовой заявкой.
  Без пароля отправка выключена; очередь и повторы доступны администратору.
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

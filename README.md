# Lumio — Tutoring Platform

Платформа для онлайн-репетиторства: расписание, видеозанятия, учебные материалы.

## Быстрый старт

```bash
# 1. Поднять базы данных
docker compose up -d

# 2. Настроить бэкенд
cd backend
cp ../.env.example .env   # и заполнить переменные
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

## Структура

```
lumio/
├── backend/      Node.js + Express + PostgreSQL + MongoDB
├── frontend/     React + Vite + TypeScript (этап 6+)
└── docker-compose.yml
```

## npm scripts (backend)

| Команда | Описание |
|---------|----------|
| `npm run dev` | Запуск с nodemon |
| `npm start` | Запуск без watch |
| `npm run db:migrate` | Применить миграции |
| `npm run db:migrate:undo` | Откатить последнюю миграцию |
| `npm run db:seed` | Заполнить тестовыми данными |
| `npm run db:seed:undo` | Удалить тестовые данные |
| `npm run db:reset` | migrate:undo:all + migrate + seed |

## API

Base URL: `http://localhost:5000/api`

| Ресурс | Методы |
|--------|--------|
| `GET /health` | Проверка сервера |
| `/api/subjects` | CRUD |
| `/api/tutors` | CRUD + фильтрация |
| `/api/students` | CRUD |
| `/api/lessons` | CRUD + смена статуса |
| `/api/bookings` | CRUD + смена статуса |
| `/api/materials` | CRUD |

## Состояние этапов 0–1

Готовы Express API, PostgreSQL/Sequelize, 7 моделей, 8 миграций,
демонстрационные данные, фильтрация и пагинация. MongoDB пока только
описана в Compose; подключение приложения появится на этапе 3.
Авторизация и RBAC относятся к этапу 2: текущий API предназначен для локальной разработки.
Frontend пока содержит только заготовку каталога.
Языки будущего интерфейса: RU, EN, BY (техническая локаль белорусского — `be`).

Требования: Node.js 20+ и npm; Docker Compose для баз или локальный PostgreSQL.
Зависимости воспроизводимо устанавливаются командой `npm ci` в `backend/`.
При использовании локальной БД укажите её URL в `backend/.env`.
Пользователь БД должен владеть базой и иметь право создавать таблицы в `public`.
Сервер запускается только после успешного подключения к PostgreSQL.
`GET /health` расположен в корне сервера, вне `/api`.

Compose публикует базы только на localhost. При занятом порту можно выполнить
`POSTGRES_PORT=5434 docker compose up -d postgres`, указав тот же порт в `DATABASE_URL`.
MongoDB для этапов 0–1 не обязательна.

### Бронирования

`POST /api/bookings` принимает `tutorId`, `studentId`, необязательные
`subjectId`, `message`, `requestedAt` (ISO 8601 с временем).
`requestedAt` используется как предложенное время занятия.

Принятие: `PATCH /api/bookings/:id/status` с телом:

```json
{"status":"accepted","topic":"Пробное занятие","scheduledAt":"2026-12-01T12:00:00+03:00","durationMinutes":60}
```

`scheduledAt` можно опустить, если задан `requestedAt`. Тема обязательна при первом принятии.
Ответ содержит `id`, `status`, `lessonId`. Заявка и занятие сохраняются атомарно.
Повторное принятие возвращает прежний `lessonId`, включая одновременные запросы.
Отклонение: `{"status":"rejected"}`. Изменить окончательное решение нельзя (409).
Удаление заявки не удаляет созданное занятие.

### Параметры и ошибки

Идентификаторы — положительные целые числа. `limit` — положительное целое,
`offset` — неотрицательное; максимум `limit`: 50 для репетиторов, 100 для занятий.
Ответ пагинации содержит фактически применённые `limit` и `offset`.
Даты запросов `from`/`to` и тела запросов передаются в ISO 8601 с временем.
Некорректные данные и ссылки на отсутствующие записи возвращают 400,
отсутствующий ресурс — 404. Внутренние ошибки не раскрывают детали БД.

### Миграции и демонстрационные данные

Сиды выполняются транзакционно; выполненные сиды учитываются в `SequelizeData`.
Повторный `npm run db:seed` не дублирует данные. Пароль демонстрационных пользователей:
`password123` (проверка входа появится на этапе 2).
Пути `/uploads/demo/*` — примеры метаданных: сами файлы ещё не предоставляются.
Команды `db:seed:undo` и `db:reset` предназначены для одноразовых учебных баз:
они удаляют данные, поэтому не используйте их для базы с нужными записями.

### Интеграционная проверка

Создайте отдельную пустую БД с `test` или `stage01` в имени и выполните из `backend/`:

```bash
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/lumio_test npm run db:migrate
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/lumio_test npm run db:seed
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/lumio_test npm run test:integration
```

Тест проверяет CRUD, фильтры, валидацию, связь родителя с ребёнком,
откат неудачного принятия заявки и отсутствие дубликатов при параллельном принятии.

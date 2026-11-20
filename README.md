# Lumio — Tutoring Platform

Платформа для онлайн-репетиторства: расписание, видеозанятия, учебные материалы.

## Быстрый старт

```bash
# 1. Поднять базы данных
docker compose up -d

# 2. Настроить бэкенд
cd backend
cp ../.env.example .env   # и заполнить переменные
npm install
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

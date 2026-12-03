# Sweety — Blood Glucose Tracker

Sweety is a small full-stack app for recording up to four daily blood glucose readings and reviewing daily and monthly summaries. The API is Node.js, Express, and PostgreSQL; the client is React with Vite.

## Requirements

- Node.js 18 or newer and npm
- PostgreSQL 13 or newer

## Setup

1. Create a PostgreSQL role/database (or use your existing local PostgreSQL account):

   ```sql
   CREATE DATABASE sweety;
   CREATE DATABASE sweety_test;
   ```

2. Copy `.env.example` to `server/.env` and update the database credentials and `JWT_SECRET`. Keep `TEST_DATABASE_URL` pointed at a dedicated test database; tests truncate its tables.
3. Install and initialize the API:

   ```powershell
   cd server
   npm install
   npm run migrate
   npm run seed
   npm run dev
   ```

   The API listens at `http://localhost:4000`. The demo login is `demo@sweety.app` / `Demo@1234`.
4. In another terminal, start the React client:

   ```powershell
   cd client
   npm install
   npm run dev
   ```

   Open `http://localhost:5173`. To override the defaults, create `client/.env.local` with `VITE_API_URL` and `VITE_APP_TIMEZONE`.

## Tests

With the test database configured in `server/.env`, initialize its schema and run the API tests:

```powershell
cd server
node -e "require('dotenv').config(); process.env.DATABASE_URL=process.env.TEST_DATABASE_URL; require('./src/scripts/migrate')"
npm test
```

The test setup independently sets `DATABASE_URL` to `TEST_DATABASE_URL` before loading the API.

## Features

- Sign up and log in; passwords are stored as bcrypt hashes and protected API routes use signed JWTs.
- Add, edit, list, and delete readings. The server validates date, time slot, whole-number value, one-per-slot, and four-per-day limits.
- Each account can access only its own readings and reports.
- Daily, month-to-date, and previous-calendar-month summaries include highest, lowest, average (one decimal place), and count. Daily reports list each time slot.
- Paginated readings endpoint: `GET /readings?page=1&limit=20`.

## Screenshots

### Login

![Sweety login screen](./screenshots/login.png)

### Dashboard

![Sweety dashboard with a daily glucose report and reading](./screenshots/dashboard.png)

## API overview

Protected routes require `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/auth/register` | Register with `{ name, email, password }` |
| `POST` | `/auth/login` | Log in with `{ email, password }` |
| `GET` | `/readings` | List readings; supports date range and pagination query parameters |
| `POST` | `/readings` | Add `{ date: "YYYY-MM-DD", slot, value }` |
| `PUT` | `/readings/:id` | Edit a reading |
| `DELETE` | `/readings/:id` | Delete a reading |
| `GET` | `/reports?type=daily&date=YYYY-MM-DD` | Get a daily, month-to-date, or previous-month summary |

Valid slots are `MORNING`, `AFTER_BREAKFAST`, `AFTER_LUNCH`, and `AFTER_DINNER`. Validation errors are returned as `{ "error": "message", "field": "fieldName" }`.

## Notes

- Dates use the configured `APP_TIMEZONE` (default `Asia/Kolkata`) for the future-date check; the browser date picker uses the same configured timezone.
- A full day reports the four-reading limit before a duplicate-slot error.
- Reports allow a future selected date and show available data (normally an empty result).
- Passwords must be 8–72 characters; JWTs expire after seven days.
- The seed script safely resets the demo user's readings and inserts varied sample data for the most recent 45 days.
- With more time: add refresh/password-reset flows, rate limiting, and frontend interaction tests.

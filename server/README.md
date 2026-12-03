# Sweety API (Node.js + Express + PostgreSQL)

## Setup
```powershell
cd server
npm install
Copy-Item ..\.env.example .env  # then edit JWT_SECRET and the database URLs
createdb sweety && createdb sweety_test
npm run migrate               # creates tables in the dev DB
DATABASE_URL=<TEST_DATABASE_URL> npm run migrate   # tables in the test DB
npm run seed                  # demo user: demo@sweety.app / Demo@1234
npm run dev                   # http://localhost:4000
npm test                      # runs against TEST_DATABASE_URL
```

## API
All routes except `/auth/*` need `Authorization: Bearer <token>`.

| Method | Route | Notes |
|---|---|---|
| POST | /auth/register | `{ name, email, password }` -> `{ token, user }` |
| POST | /auth/login | `{ email, password }` -> `{ token, user }` |
| GET | /readings | `?date=`, `?from=&to=`, `?page=1&limit=20` -> `{ data, page, limit, total }` |
| POST | /readings | `{ date: "YYYY-MM-DD", slot, value }` |
| PUT | /readings/:id | same body as POST |
| DELETE | /readings/:id | 204 |
| GET | /reports | `?type=daily\|month_to_date\|monthly&date=YYYY-MM-DD` |

Slots: `MORNING`, `AFTER_BREAKFAST`, `AFTER_LUNCH`, `AFTER_DINNER`.
Errors look like `{ "error": "message", "field": "value" }`.
Reports return `stats: null` when there are no readings.

## Assumptions (copy into the main README Notes)
- "Today" for the future-date rule uses `APP_TIMEZONE` (default Asia/Kolkata). Dates are plain `YYYY-MM-DD` strings, never JS Date objects.
- The max-4 check runs before the duplicate-slot check, so a full day shows the max-4 message.
- Reports for a future selected date are allowed and simply return what exists.
- Passwords must be 8-72 characters. JWTs expire after 7 days.
- Not handled: refresh tokens, rate limiting, password reset.

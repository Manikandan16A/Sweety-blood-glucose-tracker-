// Runs before every test file. Tests TRUNCATE tables, so they must never touch the dev database.
require('dotenv').config();

if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Tests need their own database (see .env.example).');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.APP_TIMEZONE = 'Asia/Kolkata';

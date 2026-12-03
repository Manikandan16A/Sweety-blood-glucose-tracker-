require('dotenv').config();

const config = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};

if (!config.databaseUrl) throw new Error('DATABASE_URL is not set (see .env.example)');
if (!config.jwtSecret) throw new Error('JWT_SECRET is not set (see .env.example)');

module.exports = config;

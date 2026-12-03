const express = require('express');
const cors = require('cors');
const config = require('./config');
const { errorHandler } = require('./middleware/errorHandler');
const { HttpError } = require('./errors');

const app = express();

const clientOrigins = new Set([config.clientOrigin]);
const configuredOrigin = new URL(config.clientOrigin);
if (configuredOrigin.hostname === 'localhost' || configuredOrigin.hostname === '127.0.0.1') {
  configuredOrigin.hostname = configuredOrigin.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
  clientOrigins.add(configuredOrigin.origin);
}

app.use(cors({ origin: (origin, callback) => callback(null, !origin || clientOrigins.has(origin)) }));
app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/auth', require('./routes/auth'));
app.use('/readings', require('./routes/readings'));
app.use('/reports', require('./routes/reports'));

app.use((req, res, next) => {
  throw new HttpError(404, 'Route not found.');
});
app.use(errorHandler);

module.exports = app;

const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../errors');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Please log in to continue.');
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = { id: payload.sub };
    next();
  } catch {
    throw new HttpError(401, 'Your session has expired. Please log in again.');
  }
}

module.exports = { requireAuth };

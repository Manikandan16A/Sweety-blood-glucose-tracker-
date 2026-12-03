const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db');
const { HttpError } = require('../errors');
const { validateRegistration } = require('../utils/validation');

const router = express.Router();
const SALT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: '7d' });
}

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email });

router.post('/register', async (req, res) => {
  const problem = validateRegistration(req.body);
  if (problem) throw new HttpError(400, problem.message, problem.field);

  const name = req.body.name.trim();
  const email = req.body.email.trim().toLowerCase();

  const existing = await query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (existing.rowCount > 0) {
    throw new HttpError(409, 'An account with this email already exists.', 'email');
  }

  const passwordHash = await bcrypt.hash(req.body.password, SALT_ROUNDS);
  const { rows } = await query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
    [name, email, passwordHash]
  );

  res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw new HttpError(400, 'Please enter your email and password.');
  }

  const { rows } = await query('SELECT * FROM users WHERE email = $1', [email.trim().toLowerCase()]);
  const user = rows[0];

  // Same message for "no such user" and "wrong password" so emails can't be probed
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) throw new HttpError(401, 'Invalid email or password.');

  res.json({ token: signToken(user), user: publicUser(user) });
});

module.exports = router;

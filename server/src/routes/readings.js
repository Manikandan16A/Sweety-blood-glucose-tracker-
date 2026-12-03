const express = require('express');
const config = require('../config');
const { query, withTransaction } = require('../db');
const { HttpError } = require('../errors');
const { requireAuth } = require('../middleware/auth');
const { SLOTS, SLOT_LABELS, MAX_READINGS_PER_DAY } = require('../constants');
const { validateReading, parseWholeNumber } = require('../utils/validation');
const { isValidDateString, todayInTimezone } = require('../utils/dates');

const router = express.Router();
router.use(requireAuth);

const toReading = (row) => ({
  id: row.id,
  date: row.reading_date,
  slot: row.slot,
  slotLabel: SLOT_LABELS[row.slot],
  value: row.value,
});

function parseId(raw) {
  if (!/^\d+$/.test(raw)) throw new HttpError(404, 'Reading not found.');
  return Number(raw);
}

// Validates the body and returns clean { date, slot, value }.
function readBody(body) {
  const problem = validateReading(body, todayInTimezone(config.timezone));
  if (problem) throw new HttpError(400, problem.message, problem.field);
  return { date: body.date, slot: body.slot, value: parseWholeNumber(body.value) };
}

// Rules that need the database. Run inside a transaction holding a per-user lock,
// so two simultaneous requests cannot both slip past the "max 4" check.
// excludeId lets an edit ignore the row being edited.
async function assertCanSave(client, userId, { date, slot }, excludeId = null) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [userId]);

  const count = await client.query(
    `SELECT COUNT(*)::int AS n FROM readings
      WHERE user_id = $1 AND reading_date = $2 AND ($3::int IS NULL OR id <> $3)`,
    [userId, date, excludeId]
  );
  // Checked before the duplicate-slot rule: with 4 slots, a full day would
  // otherwise always report "already have a reading" and never the max-4 message.
  if (count.rows[0].n >= MAX_READINGS_PER_DAY) {
    throw new HttpError(409, `You can add only ${MAX_READINGS_PER_DAY} readings per day.`, 'date');
  }

  const dup = await client.query(
    `SELECT 1 FROM readings
      WHERE user_id = $1 AND reading_date = $2 AND slot = $3 AND ($4::int IS NULL OR id <> $4)`,
    [userId, date, slot, excludeId]
  );
  if (dup.rowCount > 0) {
    throw new HttpError(409, `You already have an ${SLOT_LABELS[slot]} reading for this date.`, 'slot');
  }
}

// GET /readings?date=YYYY-MM-DD&from=...&to=...&page=1&limit=20
router.get('/', async (req, res) => {
  const { date, from, to } = req.query;
  const conditions = ['user_id = $1'];
  const params = [req.user.id];

  for (const [name, value, op] of [['date', date, '='], ['from', from, '>='], ['to', to, '<=']]) {
    if (value === undefined) continue;
    if (!isValidDateString(value)) {
      throw new HttpError(400, `"${name}" must be a valid date in YYYY-MM-DD format.`, name);
    }
    params.push(value);
    conditions.push(`reading_date ${op} $${params.length}`);
  }

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const where = conditions.join(' AND ');

  const total = await query(`SELECT COUNT(*)::int AS n FROM readings WHERE ${where}`, params);
  const { rows } = await query(
    `SELECT * FROM readings WHERE ${where}
      ORDER BY reading_date DESC, array_position($${params.length + 1}::text[], slot)
      LIMIT $${params.length + 2} OFFSET $${params.length + 3}`,
    [...params, SLOTS, limit, (page - 1) * limit]
  );

  res.json({ data: rows.map(toReading), page, limit, total: total.rows[0].n });
});

router.post('/', async (req, res) => {
  const input = readBody(req.body || {});

  const row = await withTransaction(async (client) => {
    await assertCanSave(client, req.user.id, input);
    const result = await client.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user.id, input.date, input.slot, input.value]
    );
    return result.rows[0];
  });

  res.status(201).json(toReading(row));
});

router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const input = readBody(req.body || {});

  const row = await withTransaction(async (client) => {
    const existing = await client.query(
      'SELECT id FROM readings WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );
    if (existing.rowCount === 0) throw new HttpError(404, 'Reading not found.');

    await assertCanSave(client, req.user.id, input, id);
    const result = await client.query(
      `UPDATE readings
          SET reading_date = $1, slot = $2, value = $3, updated_at = now()
        WHERE id = $4 AND user_id = $5 RETURNING *`,
      [input.date, input.slot, input.value, id, req.user.id]
    );
    return result.rows[0];
  });

  res.json(toReading(row));
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const result = await query('DELETE FROM readings WHERE id = $1 AND user_id = $2', [id, req.user.id]);
  if (result.rowCount === 0) throw new HttpError(404, 'Reading not found.');
  res.status(204).end();
});

module.exports = router;

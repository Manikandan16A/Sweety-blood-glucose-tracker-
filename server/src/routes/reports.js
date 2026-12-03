const express = require('express');
const config = require('../config');
const { query } = require('../db');
const { HttpError } = require('../errors');
const { requireAuth } = require('../middleware/auth');
const { SLOTS, SLOT_LABELS } = require('../constants');
const { isValidDateString, todayInTimezone, getReportRange, REPORT_TYPES } = require('../utils/dates');

const router = express.Router();
router.use(requireAuth);

// GET /reports?type=daily|month_to_date|monthly&date=YYYY-MM-DD
// "date" is the selected date and defaults to today.
router.get('/', async (req, res) => {
  const { type } = req.query;
  if (!REPORT_TYPES.includes(type)) {
    throw new HttpError(400, `type must be one of: ${REPORT_TYPES.join(', ')}.`, 'type');
  }

  const date = req.query.date ?? todayInTimezone(config.timezone);
  if (!isValidDateString(date)) {
    throw new HttpError(400, 'Please provide a valid date in YYYY-MM-DD format.', 'date');
  }

  const { from, to } = getReportRange(type, date);

  const { rows } = await query(
    `SELECT MAX(value)::int AS highest,
            MIN(value)::int AS lowest,
            ROUND(AVG(value)::numeric, 1) AS average,
            COUNT(*)::int AS count
       FROM readings
      WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3`,
    [req.user.id, from, to]
  );
  const agg = rows[0];

  // No readings -> stats is null and the UI shows its empty state
  const stats =
    agg.count === 0
      ? null
      : { highest: agg.highest, lowest: agg.lowest, average: Number(agg.average), count: agg.count };

  const report = { type, date, from, to, stats };

  if (type === 'daily') {
    const list = await query(
      `SELECT id, slot, value FROM readings
        WHERE user_id = $1 AND reading_date = $2
        ORDER BY array_position($3::text[], slot)`,
      [req.user.id, date, SLOTS]
    );
    report.readings = list.rows.map((r) => ({
      id: r.id,
      slot: r.slot,
      slotLabel: SLOT_LABELS[r.slot],
      value: r.value,
    }));
  }

  res.json(report);
});

module.exports = router;

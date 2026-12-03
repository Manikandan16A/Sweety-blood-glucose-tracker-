// Creates a demo user with about 6 weeks of sample readings.
// Safe to re-run: it resets the demo user's readings each time.
const bcrypt = require('bcrypt');
const config = require('../config');
const { pool } = require('../db');
const { SLOTS } = require('../constants');
const { todayInTimezone, addDays } = require('../utils/dates');

const DEMO = { name: 'Demo Patient', email: 'demo@sweety.app', password: 'Demo@1234' };

// Typical readings per slot (mg/dl) plus a small deterministic wobble, so the data
// looks realistic but is the same on every run.
const BASE = { MORNING: 105, AFTER_BREAKFAST: 150, AFTER_LUNCH: 140, AFTER_DINNER: 155 };
const wobble = (dayIndex, slotIndex) => ((dayIndex * 7 + slotIndex * 13) % 41) - 20;

(async () => {
  const hash = await bcrypt.hash(DEMO.password, 10);
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
     RETURNING id`,
    [DEMO.name, DEMO.email, hash]
  );
  const userId = rows[0].id;
  await pool.query('DELETE FROM readings WHERE user_id = $1', [userId]);

  const today = todayInTimezone(config.timezone);
  let inserted = 0;

  for (let i = 0; i < 45; i++) {
    const date = addDays(today, -i);
    for (let s = 0; s < SLOTS.length; s++) {
      // Skip some slots so reports and empty states look varied
      if ((i + s) % 5 === 0) continue;
      const slot = SLOTS[s];
      const value = Math.min(600, Math.max(40, BASE[slot] + wobble(i, s)));
      await pool.query(
        'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
        [userId, date, slot, value]
      );
      inserted += 1;
    }
  }

  await pool.end();
  console.log(`Seeded ${DEMO.email} / ${DEMO.password} with ${inserted} readings.`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

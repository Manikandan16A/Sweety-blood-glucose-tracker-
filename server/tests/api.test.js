const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/db');
const { todayInTimezone, addDays } = require('../src/utils/dates');

const today = todayInTimezone('Asia/Kolkata');
const user = { name: 'Asha', email: 'asha@example.com', password: 'password123' };

async function registerAndGetToken(overrides = {}) {
  const res = await request(app).post('/auth/register').send({ ...user, ...overrides });
  return res.body.token;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const addReading = (token, body) => request(app).post('/readings').set(auth(token)).send(body);

beforeEach(async () => {
  await pool.query('TRUNCATE readings, users RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await pool.end();
});

describe('auth', () => {
  test('register stores a bcrypt hash, never the plain password', async () => {
    const res = await request(app).post('/auth/register').send(user);
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();

    const { rows } = await pool.query('SELECT password_hash FROM users WHERE email = $1', [user.email]);
    expect(rows[0].password_hash).not.toBe(user.password);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/);
  });

  test('rejects a duplicate email', async () => {
    await registerAndGetToken();
    const res = await request(app).post('/auth/register').send(user);
    expect(res.status).toBe(409);
  });

  test('login works with the right password and fails with the wrong one', async () => {
    await registerAndGetToken();
    const ok = await request(app).post('/auth/login').send({ email: user.email, password: user.password });
    expect(ok.status).toBe(200);
    const bad = await request(app).post('/auth/login').send({ email: user.email, password: 'nope-nope' });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toBe('Invalid email or password.');
  });

  test('readings require a token', async () => {
    const res = await request(app).get('/readings');
    expect(res.status).toBe(401);
  });
});

describe('readings validation', () => {
  let token;
  beforeEach(async () => {
    token = await registerAndGetToken();
  });

  test('creates a valid reading', async () => {
    const res = await addReading(token, { date: today, slot: 'MORNING', value: 110 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ date: today, slot: 'MORNING', value: 110 });
  });

  test('value is required', async () => {
    const res = await addReading(token, { date: today, slot: 'MORNING' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Please enter a glucose value.');
  });

  test('value must be a whole number between 40 and 600', async () => {
    for (const value of [39, 601, 99.5]) {
      const res = await addReading(token, { date: today, slot: 'MORNING', value });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Value must be between 40 and 600 mg/dl.');
    }
  });

  test('date cannot be in the future', async () => {
    const res = await addReading(token, { date: addDays(today, 1), slot: 'MORNING', value: 100 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Date cannot be in the future.');
  });

  test('only one reading per slot per day', async () => {
    await addReading(token, { date: today, slot: 'AFTER_LUNCH', value: 140 });
    const res = await addReading(token, { date: today, slot: 'AFTER_LUNCH', value: 150 });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('You already have an After lunch reading for this date.');
  });

  test('maximum 4 readings per day', async () => {
    for (const slot of ['MORNING', 'AFTER_BREAKFAST', 'AFTER_LUNCH', 'AFTER_DINNER']) {
      const ok = await addReading(token, { date: today, slot, value: 120 });
      expect(ok.status).toBe(201);
    }
    const res = await addReading(token, { date: today, slot: 'MORNING', value: 120 });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('You can add only 4 readings per day.');
  });

  test('same slot on a different day is fine', async () => {
    await addReading(token, { date: today, slot: 'MORNING', value: 100 });
    const res = await addReading(token, { date: addDays(today, -1), slot: 'MORNING', value: 100 });
    expect(res.status).toBe(201);
  });
});

describe('edit and delete', () => {
  let token;
  beforeEach(async () => {
    token = await registerAndGetToken();
  });

  test('can edit a reading without tripping the duplicate rule on itself', async () => {
    const created = await addReading(token, { date: today, slot: 'MORNING', value: 100 });
    const res = await request(app)
      .put(`/readings/${created.body.id}`)
      .set(auth(token))
      .send({ date: today, slot: 'MORNING', value: 130 });
    expect(res.status).toBe(200);
    expect(res.body.value).toBe(130);
  });

  test('cannot edit into a slot that is already taken', async () => {
    await addReading(token, { date: today, slot: 'MORNING', value: 100 });
    const second = await addReading(token, { date: today, slot: 'AFTER_LUNCH', value: 140 });
    const res = await request(app)
      .put(`/readings/${second.body.id}`)
      .set(auth(token))
      .send({ date: today, slot: 'MORNING', value: 140 });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('You already have an Morning (fasting) reading for this date.');
  });

  test('can edit a reading on a day that already has 4 readings', async () => {
    const slots = ['MORNING', 'AFTER_BREAKFAST', 'AFTER_LUNCH', 'AFTER_DINNER'];
    let last;
    for (const slot of slots) last = await addReading(token, { date: today, slot, value: 120 });
    const res = await request(app)
      .put(`/readings/${last.body.id}`)
      .set(auth(token))
      .send({ date: today, slot: 'AFTER_DINNER', value: 160 });
    expect(res.status).toBe(200);
  });

  test('can delete a reading, then it is gone', async () => {
    const created = await addReading(token, { date: today, slot: 'MORNING', value: 100 });
    const del = await request(app).delete(`/readings/${created.body.id}`).set(auth(token));
    expect(del.status).toBe(204);
    const again = await request(app).delete(`/readings/${created.body.id}`).set(auth(token));
    expect(again.status).toBe(404);
  });
});

describe('data isolation', () => {
  test("a user cannot see, edit or delete another user's readings", async () => {
    const tokenA = await registerAndGetToken();
    const tokenB = await registerAndGetToken({ email: 'ben@example.com', name: 'Ben' });

    const created = await addReading(tokenA, { date: today, slot: 'MORNING', value: 100 });

    const list = await request(app).get('/readings').set(auth(tokenB));
    expect(list.body.data).toHaveLength(0);

    const put = await request(app)
      .put(`/readings/${created.body.id}`)
      .set(auth(tokenB))
      .send({ date: today, slot: 'MORNING', value: 200 });
    expect(put.status).toBe(404);

    const del = await request(app).delete(`/readings/${created.body.id}`).set(auth(tokenB));
    expect(del.status).toBe(404);

    const report = await request(app).get('/reports').query({ type: 'daily', date: today }).set(auth(tokenB));
    expect(report.body.stats).toBeNull();
  });
});

describe('reports', () => {
  let token;
  beforeEach(async () => {
    token = await registerAndGetToken();
    // Selected date 2025-10-15 -> previous month is September 2025
    const rows = [
      ['2025-09-05', 'MORNING', 90],
      ['2025-09-30', 'AFTER_DINNER', 200],
      ['2025-10-01', 'MORNING', 100],
      ['2025-10-01', 'AFTER_LUNCH', 101],
      ['2025-10-15', 'MORNING', 101],
      ['2025-10-16', 'MORNING', 500], // after the selected date: must not count
    ];
    for (const [date, slot, value] of rows) await addReading(token, { date, slot, value });
  });

  const getReport = (type, date) => request(app).get('/reports').query({ type, date }).set(auth(token));

  test('daily report lists readings with their slots', async () => {
    const res = await getReport('daily', '2025-10-01');
    expect(res.body.stats).toEqual({ highest: 101, lowest: 100, average: 100.5, count: 2 });
    expect(res.body.readings.map((r) => r.slot)).toEqual(['MORNING', 'AFTER_LUNCH']);
  });

  test('month-to-date covers the 1st up to the selected date', async () => {
    const res = await getReport('month_to_date', '2025-10-15');
    expect(res.body.from).toBe('2025-10-01');
    expect(res.body.to).toBe('2025-10-15');
    expect(res.body.stats).toEqual({ highest: 101, lowest: 100, average: 100.7, count: 3 });
  });

  test('monthly covers the whole previous month', async () => {
    const res = await getReport('monthly', '2025-10-15');
    expect(res.body.from).toBe('2025-09-01');
    expect(res.body.to).toBe('2025-09-30');
    expect(res.body.stats).toEqual({ highest: 200, lowest: 90, average: 145, count: 2 });
  });

  test('returns null stats (empty state) when there are no readings', async () => {
    const res = await getReport('daily', '2025-10-10');
    expect(res.status).toBe(200);
    expect(res.body.stats).toBeNull();
    expect(res.body.readings).toEqual([]);
  });

  test('rejects an unknown report type', async () => {
    const res = await getReport('weekly', '2025-10-15');
    expect(res.status).toBe(400);
  });
});

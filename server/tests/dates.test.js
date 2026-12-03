process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://unused';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'x';
const { getReportRange, isValidDateString, addDays } = require('../src/utils/dates');

describe('getReportRange', () => {
  test('daily is just the selected date', () => {
    expect(getReportRange('daily', '2026-10-15')).toEqual({ from: '2026-10-15', to: '2026-10-15' });
  });

  test('month_to_date runs from the 1st to the selected date', () => {
    expect(getReportRange('month_to_date', '2026-10-15')).toEqual({ from: '2026-10-01', to: '2026-10-15' });
  });

  test('monthly is the whole previous month', () => {
    expect(getReportRange('monthly', '2026-10-15')).toEqual({ from: '2026-09-01', to: '2026-09-30' });
  });

  test('monthly rolls back across the year boundary in January', () => {
    expect(getReportRange('monthly', '2026-01-20')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  test('monthly handles February in a leap year and a non-leap year', () => {
    expect(getReportRange('monthly', '2024-03-10').to).toBe('2024-02-29');
    expect(getReportRange('monthly', '2026-03-10').to).toBe('2026-02-28');
  });

  test('unknown type throws', () => {
    expect(() => getReportRange('weekly', '2026-10-15')).toThrow();
  });
});

describe('isValidDateString', () => {
  test.each(['2026-10-15', '2024-02-29'])('accepts %s', (d) => expect(isValidDateString(d)).toBe(true));
  test.each(['2026-02-30', '2026-13-01', '15-10-2026', '2026-1-5', '', null, undefined])(
    'rejects %s',
    (d) => expect(isValidDateString(d)).toBe(false)
  );
});

test('addDays moves across month boundaries', () => {
  expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});

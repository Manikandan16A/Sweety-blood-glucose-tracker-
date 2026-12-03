const { validateReading } = require('../src/utils/validation');

const TODAY = '2026-10-15';
const valid = { date: '2026-10-15', slot: 'MORNING', value: 120 };

describe('validateReading', () => {
  test('accepts a valid reading', () => {
    expect(validateReading(valid, TODAY)).toBeNull();
  });

  test('accepts the boundaries 40 and 600', () => {
    expect(validateReading({ ...valid, value: 40 }, TODAY)).toBeNull();
    expect(validateReading({ ...valid, value: 600 }, TODAY)).toBeNull();
  });

  test.each([undefined, null, '', '   '])('requires a value (%p)', (value) => {
    expect(validateReading({ ...valid, value }, TODAY).message).toBe('Please enter a glucose value.');
  });

  test.each([39, 601, 0, -5, 12.5, '12.5', 'abc', NaN])('rejects bad value %p', (value) => {
    expect(validateReading({ ...valid, value }, TODAY).message).toBe('Value must be between 40 and 600 mg/dl.');
  });

  test('accepts a numeric string from a form input', () => {
    expect(validateReading({ ...valid, value: '120' }, TODAY)).toBeNull();
  });

  test('rejects a future date but allows today', () => {
    expect(validateReading({ ...valid, date: '2026-10-16' }, TODAY).message).toBe('Date cannot be in the future.');
    expect(validateReading({ ...valid, date: TODAY }, TODAY)).toBeNull();
  });

  test('rejects an unknown slot and an invalid date', () => {
    expect(validateReading({ ...valid, slot: 'MIDNIGHT' }, TODAY).field).toBe('slot');
    expect(validateReading({ ...valid, date: '2026-02-31' }, TODAY).field).toBe('date');
  });
});

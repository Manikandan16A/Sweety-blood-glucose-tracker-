const { SLOTS, MIN_VALUE, MAX_VALUE } = require('../constants');
const { isValidDateString } = require('./dates');

const VALUE_RANGE_MSG = `Value must be between ${MIN_VALUE} and ${MAX_VALUE} mg/dl.`;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Returns the value as an integer, or null when it is not a whole number.
// Accepts 120 and "120"; rejects 12.5, "12.5", "abc", NaN.
function parseWholeNumber(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

function isEmpty(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

// Validates the fields of a reading. Returns null when valid,
// otherwise { field, message } for the first problem found.
// "today" is passed in (YYYY-MM-DD) so this stays easy to test.
function validateReading({ date, slot, value } = {}, today) {
  if (!SLOTS.includes(slot)) {
    return { field: 'slot', message: 'Please choose a time slot.' };
  }

  if (!isValidDateString(date)) {
    return { field: 'date', message: 'Please enter a valid date.' };
  }
  // String comparison works because the format is YYYY-MM-DD
  if (date > today) {
    return { field: 'date', message: 'Date cannot be in the future.' };
  }

  if (isEmpty(value)) {
    return { field: 'value', message: 'Please enter a glucose value.' };
  }
  const parsed = parseWholeNumber(value);
  if (parsed === null || parsed < MIN_VALUE || parsed > MAX_VALUE) {
    return { field: 'value', message: VALUE_RANGE_MSG };
  }

  return null;
}

function validateRegistration({ name, email, password } = {}) {
  if (typeof name !== 'string' || name.trim() === '') {
    return { field: 'name', message: 'Please enter your name.' };
  }
  if (name.trim().length > 100) {
    return { field: 'name', message: 'Name must be 100 characters or fewer.' };
  }
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
    return { field: 'email', message: 'Please enter a valid email address.' };
  }
  if (typeof password !== 'string' || password.length < 8) {
    return { field: 'password', message: 'Password must be at least 8 characters.' };
  }
  if (password.length > 72) {
    // bcrypt ignores everything after 72 bytes
    return { field: 'password', message: 'Password must be 72 characters or fewer.' };
  }
  return null;
}

module.exports = { validateReading, validateRegistration, parseWholeNumber };

// All dates in this app are plain 'YYYY-MM-DD' strings.
// We never compare JS Date objects built from local time, which avoids timezone bugs.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n) => String(n).padStart(2, '0');

function isValidDateString(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  // Round-trip check rejects things like 2026-02-31
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Today's date as 'YYYY-MM-DD' in the given IANA timezone.
function todayInTimezone(timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// Date range for each report type, based on the selected date.
//  daily          -> the selected date
//  month_to_date  -> 1st of the selected month .. selected date
//  monthly        -> the whole PREVIOUS month
function getReportRange(type, dateStr) {
  const [y, m] = dateStr.split('-').map(Number);

  switch (type) {
    case 'daily':
      return { from: dateStr, to: dateStr };

    case 'month_to_date':
      return { from: `${y}-${pad(m)}-01`, to: dateStr };

    case 'monthly': {
      const prevYear = m === 1 ? y - 1 : y;
      const prevMonth = m === 1 ? 12 : m - 1;
      // Day 0 of the *next* month is the last day of prevMonth (months are 1-based here)
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      return {
        from: `${prevYear}-${pad(prevMonth)}-01`,
        to: `${prevYear}-${pad(prevMonth)}-${pad(lastDay)}`,
      };
    }

    default:
      throw new Error(`Unknown report type: ${type}`);
  }
}

const REPORT_TYPES = ['daily', 'month_to_date', 'monthly'];

module.exports = { isValidDateString, todayInTimezone, addDays, getReportRange, REPORT_TYPES };

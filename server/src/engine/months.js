// Calendar months are passed around as "YYYY-MM" strings, e.g. "2027-01".
const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isMonth(value) {
  return typeof value === 'string' && MONTH_PATTERN.test(value);
}

function toIndex(month) {
  const [, year, mon] = month.match(MONTH_PATTERN);
  return Number(year) * 12 + Number(mon) - 1;
}

function fromIndex(index) {
  const year = Math.floor(index / 12);
  const mon = (index % 12) + 1;
  return `${year}-${String(mon).padStart(2, '0')}`;
}

// addMonths("2027-01", 13) === "2028-02"
export function addMonths(month, count) {
  return fromIndex(toIndex(month) + count);
}

// How many payment months from start to end, both included.
// monthsBetween("2027-01", "2027-12") === 12
export function monthsBetween(start, end) {
  return toIndex(end) - toIndex(start) + 1;
}

// The month after the given date. The first EMI is usually due next month.
// The caller passes the date in, so the engine itself never reads the clock.
export function nextMonthOf(date) {
  return fromIndex(date.getFullYear() * 12 + date.getMonth() + 1);
}

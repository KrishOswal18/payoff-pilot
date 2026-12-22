const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const rupeesWithPaise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// ₹1,23,456 (Indian digit grouping). Pass { paise: true } for ₹1,23,456.78
export function formatINR(value, { paise = false } = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) return '-';
  return paise ? rupeesWithPaise.format(value) : rupees.format(Math.round(value));
}

// Short form for chart axes: ₹8.2L, ₹45K
export function formatINRShort(value) {
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(1)}Cr`;
  if (value >= 1e5) return `₹${(value / 1e5).toFixed(1)}L`;
  if (value >= 1e3) return `₹${Math.round(value / 1e3)}K`;
  return `₹${Math.round(value)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2029-08" -> "Aug 2029"
export function formatMonth(month) {
  if (!month) return '-';
  const [year, mon] = month.split('-');
  return `${MONTHS[Number(mon) - 1]} ${year}`;
}

// 27 -> "2 years 3 months"
export function formatDuration(months) {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [];
  if (years) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
  if (rest || !years) parts.push(`${rest} ${rest === 1 ? 'month' : 'months'}`);
  return parts.join(' ');
}

export function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// The month after today, as "YYYY-MM" (first EMI is usually due next month)
export function nextMonth(date = new Date()) {
  const next = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export const DEBT_TYPES = {
  credit_card: 'Credit card',
  personal_loan: 'Personal loan',
  education_loan: 'Education loan',
  vehicle_loan: 'Vehicle loan',
  home_loan: 'Home loan',
  emi_bnpl: 'EMI / BNPL',
  other: 'Other',
};

export const STRATEGY_INFO = {
  avalanche: { label: 'Avalanche', blurb: 'Highest interest rate first', color: '#257de0' },
  snowball: { label: 'Snowball', blurb: 'Smallest balance first', color: '#f47230' },
  smart: { label: 'Smart', blurb: 'Best order found by trying them all', color: '#00b894' },
};

// addMonths("2027-11", 3) === "2028-02"
export function addMonths(month, count) {
  const [year, mon] = month.split('-').map(Number);
  const index = year * 12 + (mon - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

// Label for month n of a plan: 0 is today, 1 is the first payment month
export function planMonthLabel(startMonth, n) {
  return n === 0 ? 'Now' : formatMonth(addMonths(startMonth, n - 1));
}

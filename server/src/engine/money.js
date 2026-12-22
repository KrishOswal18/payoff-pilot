// All money inside the engine is an integer number of paise (₹1 = 100 paise).
// Floats like 0.1 + 0.2 drift over hundreds of months; integers do not.

export const toPaise = (rupees) => Math.round(Number(rupees) * 100);

export const toRupees = (paise) => paise / 100;

// Interest for one month on an opening balance, rounded to the nearest paisa.
// APR 42 means 42% a year, so the monthly rate is 42 / 12 / 100 = 0.035.
export function monthlyInterest(balancePaise, apr) {
  return Math.round((balancePaise * apr) / 1200);
}

// Rounds up to the next multiple of ₹100 (10,000 paise). Used by the budget finder.
export const ceilToHundredRupees = (paise) => Math.ceil(paise / 10000) * 10000;

const wholeRupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const withPaise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// For error messages: ₹1,23,456 (or ₹2,975.50 when there are paise)
export function formatPaise(paise) {
  return paise % 100 === 0 ? wholeRupees.format(paise / 100) : withPaise.format(paise / 100);
}

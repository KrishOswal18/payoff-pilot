// Sample debts for the demo account. Used by `npm run seed` and by the tests.
// Rates and minimums are typical for Indian lenders in 2026; the names are generic.
export const DEMO_DEBTS = [
  {
    name: 'HDFC credit card',
    type: 'credit_card',
    balance: 85000,
    apr: 42,
    minPayment: 4250,
    note: 'Revolving balance from the laptop purchase',
  },
  {
    name: 'Personal loan',
    type: 'personal_loan',
    balance: 240000,
    apr: 14,
    minPayment: 8200,
    note: 'Taken for the wedding in the family',
  },
  {
    name: 'Education loan',
    type: 'education_loan',
    balance: 410000,
    apr: 9.5,
    minPayment: 6100,
    note: 'Repayment started after the moratorium',
  },
  { name: 'Bike loan', type: 'vehicle_loan', balance: 62000, apr: 11, minPayment: 3100, note: '' },
  {
    name: 'Phone EMI',
    type: 'emi_bnpl',
    balance: 18000,
    apr: 16,
    minPayment: 2000,
    note: 'No-cost EMI that is not',
  },
];

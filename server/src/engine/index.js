// The payoff engine. Pure functions only: no Express, no MongoDB, no clock.
// Everything here can be tested with plain numbers.
export { buildPlan, whatIf, findBudgetForTarget } from './plan.js';
export { PlanError } from './PlanError.js';
export { MAX_MONTHS } from './simulate.js';
export { SMART_SEARCH_LIMIT } from './smartSearch.js';
export { STRATEGIES } from './strategies.js';
export { nextMonthOf, isMonth, addMonths, monthsBetween } from './months.js';

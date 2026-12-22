import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, fieldErrors } from '../lib/api.js';
import { STRATEGY_INFO, formatINR, formatMonth, nextMonth } from '../lib/format.js';
import Field from '../components/Field.jsx';
import StrategyCards from '../components/StrategyCards.jsx';
import BalanceChart from '../components/BalanceChart.jsx';
import PayoffTimeline from '../components/PayoffTimeline.jsx';
import ScheduleTable from '../components/ScheduleTable.jsx';
import WhatIfPanel from '../components/WhatIfPanel.jsx';
import TargetFinder from '../components/TargetFinder.jsx';
import SavePlanForm from '../components/SavePlanForm.jsx';
import { Loading, ErrorBox, EmptyState } from '../components/Status.jsx';

// A starting budget: 25% above the minimums, rounded up to ₹500
const suggestBudget = (minimums) => Math.ceil((minimums * 1.25) / 500) * 500;

function checkBudget(text, minimums) {
  const value = Number(text);
  if (text.trim() === '') return 'Enter your monthly budget';
  if (!Number.isFinite(value) || value <= 0) return 'Monthly budget must be more than ₹0';
  if (/\.\d{3,}$/.test(text)) return 'Use at most 2 decimal places';
  if (value < minimums) return `Your minimums add up to ${formatINR(minimums)}. The budget must cover them.`;
  return null;
}

export default function PlanPage() {
  const [params, setParams] = useSearchParams();
  const [debts, setDebts] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [budgetText, setBudgetText] = useState(params.get('budget') || '');
  const [startMonth, setStartMonth] = useState(params.get('start') || nextMonth());
  const [inputErrors, setInputErrors] = useState({});
  const [plan, setPlan] = useState(null);
  const [planError, setPlanError] = useState(null);
  const [building, setBuilding] = useState(false);
  const [selected, setSelected] = useState(null);

  const minimums = debts ? debts.reduce((sum, d) => sum + (d.balance > 0 ? d.minPayment : 0), 0) : 0;

  const build = useCallback(async (budget, start) => {
    setBuilding(true);
    setPlanError(null);
    try {
      const data = await api('/plan', { method: 'POST', body: { budget, startMonth: start } });
      setPlan(data);
      setSelected(data.best);
      localStorage.setItem('lastBudget', String(budget));
    } catch (err) {
      setPlan(null);
      setInputErrors(fieldErrors(err));
      setPlanError(err);
    } finally {
      setBuilding(false);
    }
  }, []);

  const loadDebts = useCallback(() => {
    api('/debts')
      .then(({ debts: list }) => {
        setDebts(list);
        const open = list.filter((d) => d.balance > 0);
        if (open.length === 0) return;
        // Build straight away, so the page is useful the moment it opens
        const mins = open.reduce((sum, d) => sum + d.minPayment, 0);
        const fromUrl = Number(params.get('budget'));
        const remembered = Number(localStorage.getItem('lastBudget'));
        const budget = fromUrl > 0 ? fromUrl : remembered >= mins ? remembered : suggestBudget(mins);
        setBudgetText(String(budget));
        build(budget, params.get('start') || nextMonth());
      })
      .catch(setLoadError);
    // Only on first load: later changes to the URL come from this page itself
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build]);
  useEffect(() => {
    loadDebts();
  }, [loadDebts]);

  function handleSubmit(e) {
    e.preventDefault();
    const budgetError = checkBudget(budgetText, minimums);
    const monthError = /^\d{4}-\d{2}$/.test(startMonth) ? null : 'Pick the month of your first payment';
    setInputErrors({ budget: budgetError, startMonth: monthError });
    if (budgetError || monthError) return;
    const budget = Number(budgetText);
    setParams({ budget: String(budget), start: startMonth }, { replace: true });
    build(budget, startMonth);
  }

  function applyBudget(budget) {
    setBudgetText(String(budget));
    setInputErrors({});
    setParams({ budget: String(budget), start: startMonth }, { replace: true });
    build(budget, startMonth);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (loadError)
    return (
      <ErrorBox
        error={loadError}
        onRetry={() => {
          setLoadError(null);
          loadDebts();
        }}
      />
    );
  if (!debts) return <Loading label="Loading your debts" />;
  if (!debts.some((d) => d.balance > 0)) {
    return (
      <EmptyState
        title="Nothing to plan yet"
        action={
          <Link to="/" className="btn btn-primary">
            Add a debt
          </Link>
        }
      >
        Add at least one debt with money still owed, then come back to see your payoff plan.
      </EmptyState>
    );
  }

  const strategy = plan && plan.strategies[selected];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Your payoff plan</h1>
          <p className="muted">
            {debts.filter((d) => d.balance > 0).length} debts, minimums {formatINR(minimums)} a month.
            Anything above that goes to one target debt at a time.
          </p>
        </div>
      </div>

      <form className="card plan-form" onSubmit={handleSubmit} noValidate>
        <Field
          label="Monthly budget for all debts (₹)"
          error={inputErrors.budget}
          hint={`At least ${formatINR(minimums)}`}
        >
          <input
            inputMode="decimal"
            value={budgetText}
            onChange={(e) => {
              setBudgetText(e.target.value);
              setInputErrors({ ...inputErrors, budget: undefined });
            }}
          />
        </Field>
        <Field label="First payment month" error={inputErrors.startMonth}>
          <input type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-primary" disabled={building}>
          {building ? 'Simulating…' : 'Build plan'}
        </button>
      </form>

      {planError && !planError.details?.length && <ErrorBox error={planError} />}
      {building && !plan && <Loading label="Simulating every month" />}

      {plan && (
        <div className={building ? 'is-loading' : undefined}>
          <p className="baseline-note">
            {plan.baseline.paysOff ? (
              <>
                Paying only the minimums, you would be debt-free in{' '}
                <strong>{formatMonth(plan.baseline.debtFreeDate)}</strong> and pay{' '}
                <strong>{formatINR(plan.baseline.totalInterest)}</strong> in interest. With{' '}
                {formatINR(plan.budget)} a month you put {formatINR(plan.extraPerMonth)} extra to work.
              </>
            ) : (
              <>Paying only the minimums, at least one debt would never be cleared. Your budget fixes that.</>
            )}
          </p>

          <StrategyCards plan={plan} selected={selected} onSelect={setSelected} />

          <section className="card" aria-labelledby="chart-title">
            <div className="section-head">
              <h2 id="chart-title">Balance over time</h2>
              <SavePlanForm
                key={`${plan.budget}-${plan.startMonth}`}
                budget={plan.budget}
                startMonth={plan.startMonth}
              />
            </div>
            <BalanceChart plan={plan} />
          </section>

          <div className="two-col">
            <section className="card" aria-labelledby="order-title">
              <h2 id="order-title">Payoff order: {STRATEGY_INFO[selected].label}</h2>
              <p className="muted small">Pick another strategy card above to compare.</p>
              <PayoffTimeline strategy={strategy} />
            </section>
            <div className="stack">
              <WhatIfPanel budget={plan.budget} startMonth={plan.startMonth} strategy={selected} />
              <TargetFinder startMonth={plan.startMonth} strategy={selected} onUseBudget={applyBudget} />
            </div>
          </div>

          <ScheduleTable key={selected} strategy={strategy} debts={plan.debts} />
        </div>
      )}
    </>
  );
}

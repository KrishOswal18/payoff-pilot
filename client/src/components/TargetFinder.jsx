import { useState } from 'react';
import { api, fieldErrors } from '../lib/api.js';
import { STRATEGY_INFO, addMonths, formatINR, formatMonth } from '../lib/format.js';
import Field from './Field.jsx';

// "I want to be free by March 2029. How much do I need to pay each month?"
export default function TargetFinder({ startMonth, strategy, onUseBudget }) {
  const [target, setTarget] = useState(() => addMonths(startMonth, 23));
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setResult(null);
    if (!/^\d{4}-\d{2}$/.test(target)) {
      setError({ targetMonth: 'Pick a month' });
      return;
    }
    setBusy(true);
    try {
      setResult(
        await api('/plan/target', { method: 'POST', body: { targetMonth: target, startMonth, strategy } }),
      );
    } catch (err) {
      setError({ targetMonth: fieldErrors(err).targetMonth || err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="target-title">
      <h2 id="target-title">Debt-free by a date</h2>
      <p className="muted small">
        Finds the smallest monthly budget, to the nearest ₹100, that gets you there.
      </p>
      <form className="inline-form" onSubmit={handleSubmit} noValidate>
        <Field label="Target month" error={error?.targetMonth}>
          <input type="month" value={target} min={startMonth} onChange={(e) => setTarget(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Searching…' : 'Find budget'}
        </button>
      </form>

      <div aria-live="polite">
        {result && !result.possible && <p className="alert alert-warning">{result.reason}</p>}
        {result && result.possible && (
          <div className="target-result">
            <p>
              Pay <strong className="big-inline">{formatINR(result.budget)}</strong> a month with{' '}
              {STRATEGY_INFO[result.strategy].label} to be debt-free in{' '}
              <strong>{formatMonth(result.debtFreeDate)}</strong>.
            </p>
            <p className="muted small">
              {result.limitedByMinimums
                ? 'Your minimum payments alone already get you there by that month.'
                : `₹100 less would miss ${formatMonth(result.targetMonth)}. Checked ${result.budgetsTried} budgets.`}
            </p>
            <button
              type="button"
              className="btn btn-small btn-secondary"
              onClick={() => onUseBudget(result.budget)}
            >
              Use this budget
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

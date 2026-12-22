import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { STRATEGY_INFO, formatDate, formatINR, formatMonth } from '../lib/format.js';
import { Loading, ErrorBox, EmptyState } from '../components/Status.jsx';

function SavedPlanCard({ plan, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <li className="card saved-plan">
      <div className="saved-plan-head">
        <div>
          <h2>{plan.name}</h2>
          <p className="muted small">
            Saved {formatDate(plan.createdAt)} · {plan.debts.length} debts, {formatINR(plan.totalBalance)}{' '}
            owed
          </p>
        </div>
        <p className="saved-budget">
          {formatINR(plan.budget)}
          <span className="muted small block">a month from {formatMonth(plan.startMonth)}</span>
        </p>
      </div>
      <table className="mini-table">
        <caption className="sr-only">Results per strategy</caption>
        <thead>
          <tr>
            <th scope="col">Strategy</th>
            <th scope="col">Debt-free</th>
            <th scope="col">Interest</th>
          </tr>
        </thead>
        <tbody>
          {plan.strategies.map((s) => (
            <tr key={s.strategy} className={plan.best === s.strategy ? 'is-best' : undefined}>
              <th scope="row">
                {STRATEGY_INFO[s.strategy].label}
                {plan.best === s.strategy && <span className="chip chip-accent">Best</span>}
                {s.sameAs && <span className="muted small"> (same as {STRATEGY_INFO[s.sameAs].label})</span>}
              </th>
              <td>{formatMonth(s.debtFreeDate)}</td>
              <td>{formatINR(s.totalInterest)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="card-actions">
        <Link
          className="btn btn-small btn-secondary"
          to={`/plan?budget=${plan.budget}&start=${plan.startMonth}`}
        >
          Open with today&apos;s debts
        </Link>
        {confirming ? (
          <>
            <button
              type="button"
              className="btn btn-small btn-danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onDelete(plan);
                } catch {
                  setBusy(false);
                  setConfirming(false);
                }
              }}
            >
              {busy ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setConfirming(true)}>
            Delete<span className="sr-only"> {plan.name}</span>
          </button>
        )}
      </div>
    </li>
  );
}

export default function SavedPlansPage() {
  const [plans, setPlans] = useState(null);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  // State is only set when the request finishes, never synchronously inside the effect
  const load = useCallback(
    () =>
      api('/plans')
        .then((data) => setPlans(data.plans))
        .catch(setError),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  function retry() {
    setError(null);
    load();
  }

  async function handleDelete(plan) {
    setActionError(null);
    try {
      await api(`/plans/${plan.id}`, { method: 'DELETE' });
      setPlans((list) => list.filter((p) => p.id !== plan.id));
    } catch (err) {
      setActionError(err);
      throw err;
    }
  }

  if (error) return <ErrorBox error={error} onRetry={retry} />;
  if (!plans) return <Loading label="Loading saved plans" />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Saved plans</h1>
          <p className="muted">Snapshots of past plans, with the debts as they were when you saved them.</p>
        </div>
      </div>
      <ErrorBox error={actionError} />
      {plans.length === 0 ? (
        <EmptyState
          title="No saved plans yet"
          action={
            <Link to="/plan" className="btn btn-primary">
              Build a plan
            </Link>
          }
        >
          Build a plan and press Save plan to keep a snapshot you can compare with later.
        </EmptyState>
      ) : (
        <ul className="saved-list">
          {plans.map((plan) => (
            <SavedPlanCard key={plan.id} plan={plan} onDelete={handleDelete} />
          ))}
        </ul>
      )}
    </>
  );
}

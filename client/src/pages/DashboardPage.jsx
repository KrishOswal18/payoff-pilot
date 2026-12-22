import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { DEBT_TYPES, formatINR } from '../lib/format.js';
import { useAuth } from '../AuthContext.jsx';
import DebtForm from '../components/DebtForm.jsx';
import Modal from '../components/Modal.jsx';
import { Loading, ErrorBox, EmptyState } from '../components/Status.jsx';

// Interest rate weighted by how much is owed on each debt
function summarise(debts) {
  const totalBalance = debts.reduce((sum, d) => sum + d.balance, 0);
  const totalMinimums = debts.reduce((sum, d) => sum + (d.balance > 0 ? d.minPayment : 0), 0);
  const weightedApr = totalBalance ? debts.reduce((sum, d) => sum + d.balance * d.apr, 0) / totalBalance : 0;
  const monthlyInterest = debts.reduce((sum, d) => sum + (d.balance * d.apr) / 1200, 0);
  return { totalBalance, totalMinimums, weightedApr, monthlyInterest };
}

function DebtCard({ debt, onEdit, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      await onDelete(debt);
    } catch {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <li className="card debt-card">
      <div className="debt-card-head">
        <div>
          <h3>{debt.name}</h3>
          <span className="chip">{DEBT_TYPES[debt.type]}</span>
          {debt.balance === 0 && <span className="chip chip-good">Paid off</span>}
        </div>
        <p className="debt-balance">{formatINR(debt.balance)}</p>
      </div>
      <dl className="debt-facts">
        <div>
          <dt>APR</dt>
          <dd>{debt.apr}%</dd>
        </div>
        <div>
          <dt>Minimum</dt>
          <dd>{formatINR(debt.minPayment)}/mo</dd>
        </div>
        <div>
          <dt>Interest now</dt>
          <dd>{formatINR((debt.balance * debt.apr) / 1200)}/mo</dd>
        </div>
      </dl>
      {debt.note && <p className="muted small">{debt.note}</p>}
      <div className="card-actions">
        {confirming ? (
          <>
            <span className="small">Delete this debt?</span>
            <button type="button" className="btn btn-small btn-danger" onClick={remove} disabled={busy}>
              {busy ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-small btn-secondary" onClick={() => onEdit(debt)}>
              Edit<span className="sr-only"> {debt.name}</span>
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setConfirming(true)}>
              Delete<span className="sr-only"> {debt.name}</span>
            </button>
          </>
        )}
      </div>
    </li>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [debts, setDebts] = useState(null);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, debt = edit

  // State is only set when the request finishes, never synchronously inside the effect
  const load = useCallback(
    () =>
      api('/debts')
        .then((data) => setDebts(data.debts))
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

  const closeForm = useCallback(() => setEditing(null), []);

  function handleSaved(saved) {
    setDebts((list) => {
      const exists = list.some((d) => d.id === saved.id);
      return exists ? list.map((d) => (d.id === saved.id ? saved : d)) : [...list, saved];
    });
    setEditing(null);
  }

  async function handleDelete(debt) {
    setActionError(null);
    try {
      await api(`/debts/${debt.id}`, { method: 'DELETE' });
      setDebts((list) => list.filter((d) => d.id !== debt.id));
    } catch (err) {
      setActionError(err);
      throw err;
    }
  }

  if (error) return <ErrorBox error={error} onRetry={retry} />;
  if (!debts) return <Loading label="Loading your debts" />;

  const stats = summarise(debts);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hi {user.name.split(' ')[0]}, here is what you owe</h1>
          <p className="muted">Keep balances current, then build a plan to see when you will be debt-free.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
          + Add debt
        </button>
      </div>

      {debts.length === 0 ? (
        <EmptyState
          title="No debts yet"
          action={
            <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
              Add your first debt
            </button>
          }
        >
          Start with the one that worries you most: a credit card, a personal loan or a phone EMI.
        </EmptyState>
      ) : (
        <>
          <section className="stats" aria-label="Summary">
            <div className="stat card">
              <span className="stat-label">Total balance</span>
              <span className="stat-value">{formatINR(stats.totalBalance)}</span>
            </div>
            <div className="stat card">
              <span className="stat-label">Minimums per month</span>
              <span className="stat-value">{formatINR(stats.totalMinimums)}</span>
            </div>
            <div className="stat card">
              <span className="stat-label">Weighted APR</span>
              <span className="stat-value">{stats.weightedApr.toFixed(1)}%</span>
            </div>
            <div className="stat card">
              <span className="stat-label">Interest this month</span>
              <span className="stat-value">{formatINR(stats.monthlyInterest)}</span>
            </div>
          </section>

          <div className="cta card">
            <p>
              <strong>Paying only the minimums?</strong> See how much sooner you could be free with a fixed
              monthly budget.
            </p>
            <Link to="/plan" className="btn btn-primary">
              Build my payoff plan
            </Link>
          </div>

          <ErrorBox error={actionError} />
          <ul className="debt-grid" aria-label="Your debts">
            {debts.map((debt) => (
              <DebtCard key={debt.id} debt={debt} onEdit={setEditing} onDelete={handleDelete} />
            ))}
          </ul>
        </>
      )}

      {editing && (
        <Modal title={editing.id ? `Edit ${editing.name}` : 'Add a debt'} onClose={closeForm}>
          <DebtForm debt={editing.id ? editing : null} onSaved={handleSaved} onCancel={closeForm} />
        </Modal>
      )}
    </>
  );
}

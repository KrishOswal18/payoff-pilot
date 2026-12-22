import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fieldErrors } from '../lib/api.js';
import { formatINR } from '../lib/format.js';

// Saves a snapshot of the current plan (the server recomputes it from your debts).
export default function SavePlanForm({ budget, startMonth }) {
  const [name, setName] = useState(`Budget ${formatINR(budget)} a month`);
  const [status, setStatus] = useState({ state: 'idle' });

  async function handleSubmit(e) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setStatus({ state: 'error', message: 'Plan name must be at least 2 characters' });
      return;
    }
    setStatus({ state: 'saving' });
    try {
      await api('/plans', { method: 'POST', body: { name: name.trim(), budget, startMonth } });
      setStatus({ state: 'saved' });
    } catch (err) {
      setStatus({ state: 'error', message: fieldErrors(err).name || err.message });
    }
  }

  return (
    <form className="save-plan" onSubmit={handleSubmit} noValidate>
      <label htmlFor="plan-name" className="sr-only">
        Plan name
      </label>
      <input
        id="plan-name"
        value={name}
        maxLength={60}
        onChange={(e) => {
          setName(e.target.value);
          setStatus({ state: 'idle' });
        }}
        aria-invalid={status.state === 'error' || undefined}
        aria-describedby="save-plan-status"
      />
      <button type="submit" className="btn btn-secondary" disabled={status.state === 'saving'}>
        {status.state === 'saving' ? 'Saving…' : 'Save plan'}
      </button>
      <span id="save-plan-status" className="small" aria-live="polite">
        {status.state === 'saved' && (
          <span className="good">
            Saved. <Link to="/plans">See saved plans</Link>
          </span>
        )}
        {status.state === 'error' && <span className="field-error">{status.message}</span>}
      </span>
    </form>
  );
}

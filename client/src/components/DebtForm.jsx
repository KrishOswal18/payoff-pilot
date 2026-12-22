import { useState } from 'react';
import { api, fieldErrors } from '../lib/api.js';
import { DEBT_TYPES, formatINR } from '../lib/format.js';
import Field from './Field.jsx';
import { ErrorBox } from './Status.jsx';

const EMPTY = { name: '', type: 'credit_card', balance: '', apr: '', minPayment: '', note: '' };

const hasMoreThanTwoDecimals = (text) => /\.\d{3,}$/.test(text);

// Mirrors the server's zod rules so most mistakes are caught while typing.
// The server checks again anyway; its messages are shown the same way.
function checkDebt(form) {
  const errors = {};
  const balance = Number(form.balance);
  const apr = Number(form.apr);
  const minPayment = Number(form.minPayment);

  if (form.name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  else if (form.name.trim().length > 60) errors.name = 'Name can be at most 60 characters';

  if (form.balance === '') errors.balance = 'Enter how much you still owe';
  else if (!Number.isFinite(balance) || balance < 0) errors.balance = 'Balance cannot be negative';
  else if (hasMoreThanTwoDecimals(form.balance)) errors.balance = 'Balance can have at most 2 decimal places';

  if (form.apr === '') errors.apr = 'Enter the yearly interest rate';
  else if (!Number.isFinite(apr) || apr < 0) errors.apr = 'APR cannot be negative';
  else if (apr > 100) errors.apr = 'APR must be 100% or less';

  if (form.minPayment === '') errors.minPayment = 'Enter the minimum monthly payment';
  else if (!Number.isFinite(minPayment) || minPayment < 1)
    errors.minPayment = 'Minimum payment must be at least ₹1';
  else if (hasMoreThanTwoDecimals(form.minPayment))
    errors.minPayment = 'Minimum payment can have at most 2 decimal places';

  if (form.note.length > 200) errors.note = 'Note can be at most 200 characters';
  return errors;
}

export default function DebtForm({ debt, onSaved, onCancel }) {
  const [form, setForm] = useState(() =>
    debt
      ? {
          name: debt.name,
          type: debt.type,
          balance: String(debt.balance),
          apr: String(debt.apr),
          minPayment: String(debt.minPayment),
          note: debt.note || '',
        }
      : EMPTY,
  );
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [serverError, setServerError] = useState(null);
  const [saving, setSaving] = useState(false);

  const liveErrors = checkDebt(form);
  const shown = (key) => errors[key] || (touched[key] ? liveErrors[key] : undefined);

  const update = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value });
    setErrors({ ...errors, [key]: undefined });
  };
  const touch = (key) => () => setTouched({ ...touched, [key]: true });

  // A friendly warning (not an error): the minimum does not even cover the interest
  const monthlyInterest = (Number(form.balance) * Number(form.apr)) / 1200;
  const growing =
    !liveErrors.balance &&
    !liveErrors.apr &&
    !liveErrors.minPayment &&
    Number(form.minPayment) < monthlyInterest;

  async function handleSubmit(e) {
    e.preventDefault();
    setTouched({ name: true, balance: true, apr: true, minPayment: true, note: true });
    setServerError(null);
    if (Object.keys(liveErrors).length) return;

    setSaving(true);
    const body = {
      name: form.name.trim(),
      type: form.type,
      balance: Number(form.balance),
      apr: Number(form.apr),
      minPayment: Number(form.minPayment),
      note: form.note.trim(),
    };
    try {
      const data = await api(debt ? `/debts/${debt.id}` : '/debts', { method: debt ? 'PUT' : 'POST', body });
      onSaved(data.debt);
    } catch (err) {
      setErrors(fieldErrors(err));
      setServerError(err);
      setSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="debt-form">
      <Field label="Name" error={shown('name')}>
        <input
          value={form.name}
          onChange={update('name')}
          onBlur={touch('name')}
          placeholder="e.g. HDFC credit card"
        />
      </Field>
      <Field label="Type">
        <select value={form.type} onChange={update('type')}>
          {Object.entries(DEBT_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <div className="form-row">
        <Field label="Balance owed (₹)" error={shown('balance')}>
          <input
            inputMode="decimal"
            value={form.balance}
            onChange={update('balance')}
            onBlur={touch('balance')}
            placeholder="85000"
          />
        </Field>
        <Field label="Interest rate (APR %)" error={shown('apr')}>
          <input
            inputMode="decimal"
            value={form.apr}
            onChange={update('apr')}
            onBlur={touch('apr')}
            placeholder="42"
          />
        </Field>
      </div>
      <Field
        label="Minimum monthly payment (₹)"
        error={shown('minPayment')}
        hint="The EMI, or the minimum due on your card statement"
      >
        <input
          inputMode="decimal"
          value={form.minPayment}
          onChange={update('minPayment')}
          onBlur={touch('minPayment')}
          placeholder="4250"
        />
      </Field>
      <Field label="Note (optional)" error={shown('note')}>
        <textarea
          rows="2"
          value={form.note}
          onChange={update('note')}
          onBlur={touch('note')}
          maxLength={220}
        />
      </Field>

      {growing && (
        <p className="alert alert-warning" role="status">
          This minimum is below the first month&apos;s interest of {formatINR(monthlyInterest)}, so the
          balance grows until extra money reaches it.
        </p>
      )}
      <ErrorBox error={serverError} />

      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : debt ? 'Save changes' : 'Add debt'}
        </button>
      </div>
    </form>
  );
}

import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { fieldErrors } from '../lib/api.js';
import Field from '../components/Field.jsx';
import { ErrorBox } from '../components/Status.jsx';

const DEMO = { email: 'demo@payoffpilot.app', password: 'demo1234' };

// Same rules as the server, checked here first so mistakes show up without a round trip
function check(mode, form) {
  const errors = {};
  if (mode === 'register' && form.name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Enter a valid email';
  if (mode === 'register' && form.password.length < 8)
    errors.password = 'Password must be at least 8 characters';
  if (mode === 'login' && !form.password) errors.password = 'Enter your password';
  return errors;
}

export default function AuthPage({ mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';
  const goTo = location.state?.from || '/';

  if (user) return <Navigate to={goTo} replace />;

  const update = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value });
    if (errors[key]) setErrors({ ...errors, [key]: undefined });
  };

  async function submit(values) {
    const found = check(mode, values);
    setErrors(found);
    setServerError(null);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      if (isLogin) await login(values.email.trim(), values.password);
      else await register(values.name.trim(), values.email.trim(), values.password);
      navigate(goTo, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setServerError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-layout">
      <section className="auth-pitch" aria-label="About PayoffPilot">
        <h1>Know the month you will be debt-free.</h1>
        <p>
          Add your credit card, loans and EMIs. PayoffPilot runs your payments month by month and shows which
          order clears them fastest and with the least interest.
        </p>
        <ul className="ticks">
          <li>Avalanche, Snowball and a Smart order that tries every option</li>
          <li>Exact to the paisa, with a full month-by-month schedule</li>
          <li>Find the budget you need to be free by a date you pick</li>
        </ul>
      </section>

      <section className="card auth-card">
        <h2>{isLogin ? 'Log in' : 'Create your account'}</h2>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit(form);
          }}
        >
          {!isLogin && (
            <Field label="Name" error={errors.name}>
              <input value={form.name} onChange={update('name')} autoComplete="name" />
            </Field>
          )}
          <Field label="Email" error={errors.email}>
            <input type="email" value={form.email} onChange={update('email')} autoComplete="email" />
          </Field>
          <Field
            label="Password"
            error={errors.password}
            hint={isLogin ? undefined : 'At least 8 characters'}
          >
            <input
              type="password"
              value={form.password}
              onChange={update('password')}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
            />
          </Field>

          <ErrorBox error={serverError} />

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
          </button>
        </form>

        {isLogin && (
          <button
            type="button"
            className="btn btn-secondary btn-block"
            disabled={busy}
            onClick={() => {
              const demo = { name: '', ...DEMO };
              setForm(demo);
              submit(demo);
            }}
          >
            Try the demo account
          </button>
        )}

        <p className="muted center small">
          {isLogin ? 'New here? ' : 'Already have an account? '}
          <Link to={isLogin ? '/register' : '/login'} state={location.state}>
            {isLogin ? 'Create an account' : 'Log in'}
          </Link>
        </p>
      </section>
    </div>
  );
}

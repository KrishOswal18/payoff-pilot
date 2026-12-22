import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useDebounced } from '../lib/useDebounced.js';
import { STRATEGY_INFO, formatINR, formatMonth } from '../lib/format.js';

// "What if I paid ₹X more every month?" The slider waits 300 ms after you stop
// dragging, and an older answer arriving late can never overwrite a newer one.
export default function WhatIfPanel({ budget, startMonth, strategy }) {
  const [extra, setExtra] = useState(5000);
  const debouncedExtra = useDebounced(extra, 300);
  // The answer is stored with the inputs it belongs to; while they differ from the
  // current inputs, the panel shows the old answer faded as "loading".
  const [answer, setAnswer] = useState({ key: null, data: null, error: null });
  const key = `${budget}|${debouncedExtra}|${strategy}|${startMonth}`;
  const loading = answer.key !== key || extra !== debouncedExtra;
  const result = answer.data;
  const error = answer.error;
  const max = Math.max(50000, Math.ceil(budget / 1000) * 1000);

  useEffect(() => {
    const controller = new AbortController();
    const requestKey = `${budget}|${debouncedExtra}|${strategy}|${startMonth}`;
    api('/plan/what-if', {
      method: 'POST',
      body: { budget, extra: debouncedExtra, strategy, startMonth },
      signal: controller.signal,
    })
      .then((data) => setAnswer({ key: requestKey, data, error: null }))
      .catch((err) => {
        if (err.name !== 'AbortError') setAnswer((old) => ({ key: requestKey, data: old.data, error: err }));
      });
    return () => controller.abort();
  }, [budget, debouncedExtra, strategy, startMonth]);

  return (
    <section className="card" aria-labelledby="whatif-title">
      <h2 id="whatif-title">What if I paid more?</h2>
      <p className="muted small">Using the {STRATEGY_INFO[strategy].label} order.</p>
      <label htmlFor="whatif-slider" className="field-label">
        Extra each month: <strong>{formatINR(extra)}</strong>
      </label>
      <input
        id="whatif-slider"
        type="range"
        min="0"
        max={max}
        step="500"
        value={extra}
        onChange={(e) => setExtra(Number(e.target.value))}
        aria-valuetext={`${formatINR(extra)} extra per month`}
      />
      <div className="range-ends muted small" aria-hidden="true">
        <span>₹0</span>
        <span>{formatINR(max)}</span>
      </div>

      <div className={`whatif-result${loading ? ' is-loading' : ''}`} aria-live="polite">
        {error && <p className="field-error">{error.message}</p>}
        {result && !error && (
          <>
            <div className="whatif-numbers">
              <div>
                <span className="stat-label">Months sooner</span>
                <span className="stat-value">{result.monthsSaved}</span>
              </div>
              <div>
                <span className="stat-label">Interest saved</span>
                <span className="stat-value good">{formatINR(result.interestSaved)}</span>
              </div>
            </div>
            <p className="small">
              {formatINR(result.boosted.budget)} a month makes you debt-free in{' '}
              <strong>{formatMonth(result.boosted.debtFreeDate)}</strong> instead of{' '}
              {formatMonth(result.current.debtFreeDate)}.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

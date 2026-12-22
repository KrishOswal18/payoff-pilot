import { STRATEGY_INFO, formatINR, formatMonth, formatDuration } from '../lib/format.js';

function SearchNote({ search }) {
  if (!search) return null;
  if (search.skipped) return <p className="search-note">{search.reason}</p>;
  return (
    <p className="search-note">
      Simulated {search.ordersEvaluated} complete orders out of {search.totalOrders.toLocaleString('en-IN')}{' '}
      possible, cut {search.branchesPruned} branches early, in {search.searchMs} ms.
    </p>
  );
}

// One card per strategy. Clicking a card shows its timeline and schedule below.
export default function StrategyCards({ plan, selected, onSelect }) {
  return (
    <div className="strategy-grid" role="group" aria-label="Strategies">
      {['avalanche', 'snowball', 'smart'].map((key) => {
        const s = plan.strategies[key];
        const info = STRATEGY_INFO[key];
        const isBest = plan.best === key;
        return (
          <button
            type="button"
            key={key}
            className={`card strategy-card${isBest ? ' is-best' : ''}${selected === key ? ' is-selected' : ''}`}
            aria-pressed={selected === key}
            onClick={() => onSelect(key)}
          >
            <span className="strategy-top">
              <span className="strategy-name">
                <span className="swatch" style={{ background: info.color }} aria-hidden="true" />
                {info.label}
              </span>
              {isBest && <span className="chip chip-accent">Best</span>}
            </span>
            <span className="muted small">{info.blurb}</span>
            <span className="strategy-date">{formatMonth(s.debtFreeDate)}</span>
            <span className="muted small">Debt-free in {formatDuration(s.monthsToDebtFree)}</span>
            <span className="strategy-row">
              <span>Total interest</span>
              <strong>{formatINR(s.totalInterest)}</strong>
            </span>
            {s.interestSaved !== null && (
              <span className="strategy-row">
                <span>Saved vs minimums</span>
                <strong className="good">{formatINR(s.interestSaved)}</strong>
              </span>
            )}
            {key === 'smart' && s.sameAs && (
              <span className="same-as">
                Smart matches {STRATEGY_INFO[s.sameAs].label}: no order beats it for these debts.
              </span>
            )}
            {key === 'smart' && <SearchNote search={s.search} />}
          </button>
        );
      })}
    </div>
  );
}

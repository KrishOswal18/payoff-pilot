import { formatMonth } from '../lib/format.js';

// The order in which debts close under one strategy.
export default function PayoffTimeline({ strategy }) {
  return (
    <ol className="timeline">
      {strategy.payoffOrder.map((item, i) => (
        <li key={item.debtId}>
          <span className="timeline-dot" aria-hidden="true">
            {i + 1}
          </span>
          <span className="timeline-body">
            <strong>{item.name}</strong>
            <span className="muted small">
              Paid off in {formatMonth(item.date)} (month {item.month})
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

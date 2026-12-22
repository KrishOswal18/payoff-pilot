import { useState } from 'react';
import { formatINR, formatMonth } from '../lib/format.js';

const PAGE_SIZE = 12; // one year per page

// Month-by-month payments and balances. Collapsed by default because it is long.
export default function ScheduleTable({ strategy, debts }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const rows = strategy.schedule;
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const current = Math.min(page, pages - 1);
  const visible = rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  return (
    <section className="card">
      <button
        type="button"
        className="collapse-toggle"
        aria-expanded={open}
        aria-controls="schedule-table"
        onClick={() => setOpen(!open)}
      >
        <span>Month-by-month schedule ({rows.length} months)</span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>

      {open && (
        <div id="schedule-table">
          <div className="table-wrap" tabIndex={0} aria-label="Schedule, scrolls sideways on small screens">
            <table className="schedule">
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  {debts.map((d) => (
                    <th scope="col" key={d.id}>
                      {d.name}
                    </th>
                  ))}
                  <th scope="col">Paid</th>
                  <th scope="col">Interest</th>
                  <th scope="col">Left</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const byId = new Map(row.debts.map((d) => [d.debtId, d]));
                  const interest = row.debts.reduce((sum, d) => sum + d.interest, 0);
                  return (
                    <tr key={row.month}>
                      <th scope="row">
                        {formatMonth(row.date)}
                        <span className="muted small block">#{row.month}</span>
                      </th>
                      {debts.map((d) => {
                        const item = byId.get(d.id);
                        return (
                          <td key={d.id}>
                            {item ? (
                              <>
                                {formatINR(item.payment)}
                                <span className={`small block ${item.balance === 0 ? 'good' : 'muted'}`}>
                                  {item.balance === 0 ? 'Paid off' : `${formatINR(item.balance)} left`}
                                </span>
                              </>
                            ) : (
                              <span className="muted">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td>{formatINR(row.totalPaid)}</td>
                      <td>{formatINR(interest, { paise: true })}</td>
                      <td>{formatINR(row.totalBalance)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav className="pager" aria-label="Schedule pages">
              <button
                type="button"
                className="btn btn-small btn-secondary"
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                Previous year
              </button>
              <span aria-live="polite">
                Year {current + 1} of {pages}
              </span>
              <button
                type="button"
                className="btn btn-small btn-secondary"
                disabled={current === pages - 1}
                onClick={() => setPage(current + 1)}
              >
                Next year
              </button>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}

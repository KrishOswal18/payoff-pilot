import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="empty card narrow">
      <p className="big-number">404</p>
      <h1>Page not found</h1>
      <p className="muted">
        The page you asked for does not exist. Your debts are still where you left them.
      </p>
      <Link to="/" className="btn btn-primary">
        Back to my debts
      </Link>
    </div>
  );
}

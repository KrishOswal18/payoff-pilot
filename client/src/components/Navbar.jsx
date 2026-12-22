import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" aria-label="PayoffPilot home">
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <span>PayoffPilot</span>
        </Link>
        {user && (
          <nav aria-label="Main" className="nav-links">
            <NavLink to="/" end>
              Debts
            </NavLink>
            <NavLink to="/plan">Plan</NavLink>
            <NavLink to="/plans">Saved</NavLink>
            <button type="button" className="btn btn-ghost btn-small" onClick={handleLogout}>
              Log out
            </button>
          </nav>
        )}
      </div>
    </header>
  );
}

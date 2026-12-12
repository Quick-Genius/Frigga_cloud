import { NavLink, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const initial = user?.email ? user.email.slice(0, 1).toUpperCase() : '?';

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to={isAuthenticated ? '/dashboard' : '/login'} className="brand">
          <span className="brand-mark">
            <ShieldCheck size={17} />
          </span>
          <span>ExpiryWatch</span>
        </NavLink>

        {isAuthenticated ? (
          <>
            <nav className="nav-pills" aria-label="Main navigation">
              <NavLink to="/dashboard" className="nav-link">
                Dashboard
              </NavLink>
              <NavLink to="/items" className="nav-link">
                Items
              </NavLink>
              <NavLink to="/settings" className="nav-link">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Bell size={13} />
                  Alerts
                </span>
              </NavLink>
            </nav>

            <div className="nav-actions">
              <NavLink to="/items/new" className="btn btn-primary btn-sm">
                <Plus size={14} />
                Add Item
              </NavLink>

              <div className="user-chip">
                <span className="user-avatar" aria-hidden="true">
                  {initial}
                </span>
                <span>{user?.email}</span>
                <span className="role-tag">{user?.role}</span>
              </div>

              <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
                <LogOut size={14} />
                Logout
              </button>
            </div>
          </>
        ) : (
          <nav className="nav-actions" aria-label="Authentication navigation">
            <NavLink to="/login" className="btn btn-ghost btn-sm">
              Sign In
            </NavLink>
            <NavLink to="/register" className="btn btn-primary btn-sm">
              Create Account
            </NavLink>
          </nav>
        )}
      </div>
    </header>
  );
}

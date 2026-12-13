import { NavLink } from 'react-router-dom';
import { UserButton } from '@clerk/clerk-react';
import { Bell, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, isAuthenticated } = useAuth();

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to={isAuthenticated ? '/dashboard' : '/'} className="brand">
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

              {user?.role && <span className="role-tag">{user.role}</span>}
              <UserButton afterSignOutUrl="/" />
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

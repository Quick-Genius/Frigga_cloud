import { NavLink, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogOut, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to={isAuthenticated ? '/items' : '/login'} className="brand">
          <ShieldCheck size={20} color="#2563eb" />
          <span>ExpiryWatch</span>
        </NavLink>

        {isAuthenticated ? (
          <>
            <nav className="nav-links" aria-label="Main navigation">
              <NavLink to="/dashboard" className="nav-link">
                Dashboard
              </NavLink>
              <NavLink to="/items" className="nav-link">
                Items
              </NavLink>
              <NavLink to="/items/new" className="btn btn-primary btn-sm">
                <Plus size={15} />
                Add Item
              </NavLink>
            </nav>

            <div className="nav-user">
              <span>{user?.email}</span>
              <span className="badge badge-unknown">{user?.role}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                <LogOut size={14} />
                Logout
              </button>
            </div>
          </>
        ) : (
          <nav className="nav-links" aria-label="Authentication navigation">
            <NavLink to="/login" className="nav-link">
              Login
            </NavLink>
            <NavLink to="/register" className="btn btn-primary btn-sm">
              Register
            </NavLink>
          </nav>
        )}
      </div>
    </header>
  );
}

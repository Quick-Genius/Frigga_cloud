import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useClerk } from '@clerk/react';
import { Bell, ChevronDown, KeyRound, LayoutGrid, List, LogOut, Plug, Plus } from 'lucide-react';
import { useClerkAvailable } from '../context/ClerkBridgeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { BrandLockup } from './BrandMark.jsx';
import ThemeToggle from './ThemeToggle.jsx';

/** Auth screens render their own branded layout, so the global bar stays out of the way. */
const BARE_ROUTES = new Set(['/login', '/register', '/sso-callback', '/sso-complete']);

const AVATAR_TINTS = 6;

function avatarTint(email = '') {
  let hash = 0;
  for (let i = 0; i < email.length; i += 1) {
    hash = (hash * 31 + email.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_TINTS;
}

function Avatar({ email, size = 'md' }) {
  const initial = email ? email.slice(0, 1).toUpperCase() : '?';
  return (
    <span className={`avatar avatar-${size}`} data-tint={avatarTint(email)} aria-hidden="true">
      {initial}
    </span>
  );
}

function UserMenuView({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="user-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="avatar-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        <Avatar email={user?.email} />
        <ChevronDown size={14} className="avatar-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div className="menu" role="menu" aria-label="Account">
          <div className="menu-header">
            <Avatar email={user?.email} size="lg" />
            <div className="menu-identity">
              <span className="menu-email" title={user?.email}>
                {user?.email}
              </span>
              <span className="role-tag">{user?.role}</span>
            </div>
          </div>
          <div className="menu-divider" role="separator" />
          <NavLink
            to="/settings"
            end
            role="menuitem"
            className="menu-item"
            onClick={() => setOpen(false)}
          >
            <Bell size={16} />
            Notification settings
          </NavLink>
          <NavLink
            to="/settings/api-keys"
            role="menuitem"
            className="menu-item"
            onClick={() => setOpen(false)}
          >
            <KeyRound size={16} />
            API keys
          </NavLink>
          <button
            type="button"
            role="menuitem"
            className="menu-item menu-item-danger"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
          >
            <LogOut size={16} />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

function ClerkUserMenu({ user, onLogout }) {
  const { signOut } = useClerk();
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await signOut();
    } catch {
      // Ignore if user signed in via local password session
    } finally {
      onLogout();
      navigate('/login');
    }
  }

  return <UserMenuView user={user} onLogout={handleLogout} />;
}

function LocalUserMenu({ user, onLogout }) {
  const navigate = useNavigate();

  function handleLogout() {
    onLogout();
    navigate('/login');
  }

  return <UserMenuView user={user} onLogout={handleLogout} />;
}

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const clerkAvailable = useClerkAvailable();
  const { pathname } = useLocation();

  if (BARE_ROUTES.has(pathname)) {
    return null;
  }

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <Link to={isAuthenticated ? '/dashboard' : '/'} className="brand">
            <BrandLockup />
          </Link>

          {isAuthenticated ? (
            <>
              <nav className="nav-segment" aria-label="Main navigation">
                <NavLink to="/dashboard" className="nav-link">
                  Dashboard
                </NavLink>
                <NavLink to="/items" className="nav-link">
                  Items
                </NavLink>
                <NavLink to="/settings" end className="nav-link">
                  Alerts
                </NavLink>
                <NavLink to="/integrations" className="nav-link">
                  Integrations
                </NavLink>
              </nav>

              <div className="nav-actions">
                <ThemeToggle />
                <NavLink to="/items/new" className="btn btn-primary btn-sm nav-add">
                  <Plus size={15} strokeWidth={2.5} />
                  Add item
                </NavLink>
                {clerkAvailable ? (
                  <ClerkUserMenu user={user} onLogout={logout} />
                ) : (
                  <LocalUserMenu user={user} onLogout={logout} />
                )}
              </div>
            </>
          ) : (
            <nav className="nav-actions" aria-label="Authentication navigation">
              <ThemeToggle />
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

      {isAuthenticated && (
        <nav className="tabbar" aria-label="Mobile navigation">
          <NavLink to="/dashboard" className="tab">
            <LayoutGrid size={21} />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/items" end className="tab">
            <List size={21} />
            <span>Items</span>
          </NavLink>
          <NavLink to="/items/new" className="tab tab-add">
            <Plus size={22} strokeWidth={2.5} />
            <span>Add</span>
          </NavLink>
          <NavLink to="/settings" end className="tab">
            <Bell size={21} />
            <span>Alerts</span>
          </NavLink>
          <NavLink to="/integrations" className="tab">
            <Plug size={21} />
            <span>Integrations</span>
          </NavLink>
        </nav>
      )}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import Toaster from './Toaster';
import Logo from './Logo';
import Icon from './Icon';

const NAV = {
  player: [
    { to: '/search', label: 'Explore', icon: 'search' },
    { to: '/games', label: 'Find games', icon: 'users' },
    { to: '/my-bookings', label: 'My bookings', icon: 'ticket' },
    { to: '/my-games', label: 'My games', icon: 'whistle' },
  ],
  owner: [
    { to: '/my-facilities', label: 'My facilities', icon: 'building' },
    { to: '/owner-bookings', label: 'Bookings', icon: 'calendar' },
  ],
  admin: [
    { to: '/admin/facilities', label: 'Facilities', icon: 'building' },
    { to: '/admin/users', label: 'Users', icon: 'users' },
  ],
};

const ROLE_HOME = { player: '/search', owner: '/my-facilities', admin: '/admin/facilities' };

function initials(name) {
  return String(name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  // a menu stays open only on the page where it was opened, so changing page closes it
  const [menuFor, setMenuFor] = useState(null);
  const [mobileFor, setMobileFor] = useState(null);
  const menuOpen = menuFor === location.pathname;
  const mobileOpen = mobileFor === location.pathname;
  const setMenuOpen = (open) => setMenuFor(open ? location.pathname : null);
  const setMobileOpen = (open) => setMobileFor(open ? location.pathname : null);
  const menuRef = useRef(null);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 8);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    function closeOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuFor(null);
    }
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const links = user ? NAV[user.role] || [] : [];
  const logoTarget = user ? ROLE_HOME[user.role] || '/' : '/';

  return (
    <header
      className={
        'sticky top-0 z-50 transition-all duration-300 border-b ' +
        (scrolled
          ? 'bg-base/85 backdrop-blur-xl border-line shadow-[0_10px_30px_-20px_#000]'
          : 'bg-base/40 backdrop-blur-md border-transparent')
      }
    >
      <div className="container-x flex items-center justify-between h-16 gap-4">
        <div className="flex items-center gap-8 min-w-0">
          <Link to={logoTarget} aria-label="PlaySync home" className="shrink-0">
            <Logo />
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  'relative px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 ' +
                  (isActive ? 'text-white bg-white/7' : 'text-soft hover:text-white hover:bg-white/5')
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon name={l.icon} className={'w-4 h-4 ' + (isActive ? 'text-brand-hot' : '')} />
                    {l.label}
                    {isActive && (
                      <span className="absolute left-3 right-3 -bottom-[13px] h-0.5 rounded-full bg-brand-hot shadow-[0_0_10px_#ff3347]" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1 sm:gap-3">
          {user ? (
            <>
              {user.role !== 'admin' && (
                <div className="p-2 rounded-xl text-soft hover:text-white hover:bg-white/5 transition-colors">
                  <NotificationBell />
                </div>
              )}

              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="flex items-center gap-2.5 pl-1 pr-1 sm:pl-1.5 sm:pr-2.5 py-1.5 rounded-xl hover:bg-white/5 transition-colors"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                >
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-hot to-brand-deep grid place-items-center text-xs font-bold text-white ring-2 ring-white/10">
                    {initials(user.full_name)}
                  </span>
                  <span className="hidden sm:block text-left leading-tight">
                    <span className="block text-sm font-semibold text-ink max-w-32 truncate">{user.full_name}</span>
                    <span className="block text-[11px] uppercase tracking-wider text-muted">{user.role}</span>
                  </span>
                  <Icon name="chevron" className={'hidden sm:block w-4 h-4 text-muted transition-transform ' + (menuOpen ? 'rotate-180' : '')} />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 card p-1.5 pop-in" style={{ zIndex: 1100 }}>
                    <div className="px-3 py-2 border-b border-line mb-1">
                      <p className="text-sm font-semibold truncate">{user.full_name}</p>
                      <p className="text-xs text-muted capitalize">{user.role}</p>
                    </div>
                    {user.role !== 'admin' && (
                      <Link
                        to="/notifications"
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-soft hover:bg-white/6 hover:text-white"
                      >
                        <Icon name="bell" className="w-4 h-4" /> Notifications
                      </Link>
                    )}
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-bad hover:bg-brand/15 text-left"
                    >
                      <Icon name="logout" className="w-4 h-4" /> Log out
                    </button>
                  </div>
                )}
              </div>

              <button
                className="lg:hidden p-2 rounded-xl text-soft hover:bg-white/5"
                onClick={() => setMobileOpen(!mobileOpen)}
                aria-label="Menu"
              >
                <Icon name={mobileOpen ? 'x' : 'menu'} className="w-6 h-6" />
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">
                Log in
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>

      {user && mobileOpen && (
        <nav className="lg:hidden border-t border-line bg-base/95 backdrop-blur-xl pop-in">
          <div className="container-x py-3 grid gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  'flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold ' +
                  (isActive ? 'bg-brand/15 text-white' : 'text-soft hover:bg-white/5')
                }
              >
                <Icon name={l.icon} className="w-5 h-5" />
                {l.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}

function Footer() {
  const { user } = useAuth();
  const year = new Date().getFullYear();
  return (
    <footer className="mt-auto border-t border-line bg-surface/60">
      <div className="container-x py-10 grid gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo size="sm" />
          <p className="text-sm text-muted mt-3 max-w-sm">
            Book sports facilities, find players and play more. One platform for players and facility owners.
          </p>
        </div>
        <div>
          <p className="label">Platform</p>
          <ul className="grid gap-2 text-sm text-soft">
            <li><Link to="/" className="hover:text-white">Home</Link></li>
            {user && user.role === 'player' && (
              <>
                <li><Link to="/search" className="hover:text-white">Explore facilities</Link></li>
                <li><Link to="/games" className="hover:text-white">Find games</Link></li>
              </>
            )}
            {!user && (
              <>
                <li><Link to="/login" className="hover:text-white">Log in</Link></li>
                <li><Link to="/register" className="hover:text-white">Create an account</Link></li>
              </>
            )}
          </ul>
        </div>
        <div>
          <p className="label">Project</p>
          <ul className="grid gap-2 text-sm text-soft">
            <li>Built for ProCourt Ventures</li>
            <li>IBA Karachi · Software Engineering</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line-soft">
        <div className="container-x py-4 text-xs text-muted flex flex-wrap justify-between gap-2">
          <span>© {year} PlaySync. All rights reserved.</span>
          <span>Payments are in test mode.</span>
        </div>
      </div>
    </footer>
  );
}

// the frame around every page: sticky header, the page itself, footer, toasts
function Layout() {
  const location = useLocation();

  // every new page starts at the top
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="app-bg min-h-screen flex flex-col">
      <Header />
      <div className="flex-1 flex flex-col">
        <Outlet />
      </div>
      <Footer />
      <Toaster />
    </div>
  );
}

export default Layout;

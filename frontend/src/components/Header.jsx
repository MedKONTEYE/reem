import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './Icon.jsx';
import { Logo } from './Logo.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Accueil', end: true },
  { to: '/actualites', label: 'Actualités' },
  { to: '/evenements', label: 'Événements' },
  { to: '/opportunites', label: 'Opportunités' },
  { to: '/elections', label: 'Élections' },
  { to: '/presentation', label: 'Le REEM' },
];

function navClass({ isActive }) {
  return `rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-brand-100 text-brand-950'
      : 'text-ink-700 hover:bg-brand-50 hover:text-brand-950'
  }`;
}

export function Header() {
  const { user, status, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  async function handleLogout() {
    await logout();
    navigate('/', { replace: true });
  }

  const member = user?.member;
  const displayName = member?.firstName ?? user?.email?.split('@')[0] ?? '';
  const initials = member
    ? `${member.firstName?.[0] ?? ''}${member.lastName?.[0] ?? ''}`.toUpperCase()
    : user?.email?.[0]?.toUpperCase() ?? '?';

  return (
    <header className="sticky top-0 z-40 border-b border-sand-200 bg-sand-50/90 backdrop-blur-md">
      <div
        aria-hidden="true"
        className="h-0.5 bg-gradient-to-r from-brand-800 via-gold-500 to-brand-800"
      />

      <div className="mx-auto flex h-[4.5rem] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />

        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Navigation principale">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {status === 'loading' && (
            <span
              className="h-11 w-32 animate-pulse rounded-full bg-sand-200 motion-reduce:animate-none"
              aria-hidden="true"
            />
          )}

          {status === 'anonymous' && (
            <>
              <Link to="/connexion" className="btn-secondary px-5 py-2.5">
                Connexion
              </Link>
              <Link to="/inscription" className="btn-primary px-5 py-2.5">
                Rejoindre
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
            </>
          )}

          {status === 'authenticated' && user && (
            <>
              <Link
                to="/tableau-de-bord"
                className="flex min-h-11 items-center gap-2.5 rounded-full border border-sand-200 bg-white pr-4 pl-1.5 shadow-sm transition-colors hover:border-brand-700/30 hover:bg-brand-50"
              >
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-800 text-xs font-bold text-white"
                >
                  {initials}
                </span>
                <span className="max-w-28 truncate text-sm font-semibold text-ink-900">
                  {displayName}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex h-11 w-11 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-brand-50 hover:text-brand-900"
                aria-label="Se déconnecter"
                title="Se déconnecter"
              >
                <Icon name="logout" className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-800 transition-colors hover:bg-brand-50 lg:hidden"
          aria-expanded={open}
          aria-controls="menu-mobile"
          aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
        >
          <Icon name={open ? 'close' : 'menu'} className="h-6 w-6" />
        </button>
      </div>

      {open && (
        <div id="menu-mobile" className="border-t border-sand-200 bg-white lg:hidden">
          <nav
            className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4"
            aria-label="Navigation mobile"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-11 items-center rounded-xl px-4 py-2.5 text-base font-medium ${
                    isActive ? 'bg-brand-100 text-brand-950' : 'text-ink-700 hover:bg-brand-50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            <div className="mt-3 border-t border-sand-200 pt-4">
              {status === 'authenticated' && user ? (
                <div className="space-y-2">
                  <Link
                    to="/tableau-de-bord"
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center gap-3 rounded-xl bg-sand-50 px-4 py-2.5"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-800 text-xs font-bold text-white"
                    >
                      {initials}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink-900">{displayName}</span>
                      <span className="block text-xs text-ink-600">Mon espace personnel</span>
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-secondary w-full"
                  >
                    <Icon name="logout" className="h-4 w-4" />
                    Se déconnecter
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/connexion"
                    onClick={() => setOpen(false)}
                    className="btn-secondary"
                  >
                    Connexion
                  </Link>
                  <Link
                    to="/inscription"
                    onClick={() => setOpen(false)}
                    className="btn-primary"
                  >
                    Rejoindre
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

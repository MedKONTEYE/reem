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
  return `relative rounded-full px-3 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors ${
    isActive
      ? 'text-brand-950 after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-gold-500'
      : 'text-ink-700 hover:bg-white/70 hover:text-brand-950'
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
    <header className="sticky top-0 z-40">
      {/* Bandeau institutionnel */}
      <div className="section-dark bg-brand-950 text-brand-100">
        <div className="mx-auto flex h-8 max-w-6xl items-center justify-between gap-4 px-4 text-[11px] font-semibold tracking-[0.08em] whitespace-nowrap sm:px-6">
          <p className="flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rotate-45 bg-gold-400" />
            <span className="hidden sm:inline">Rassembler · Accompagner · Faire réussir</span>
            <span className="sm:hidden">Plateforme officielle</span>
          </p>
          <div className="flex flex-none items-center gap-3 text-brand-200">
            <span className="hidden md:inline">Missirah, Sénégal</span>
            <span aria-hidden="true" className="hidden h-3 w-px bg-white/20 md:inline" />
            <span className="inline-flex items-center gap-1.5 text-gold-300">
              <Icon name="shield" className="hidden h-3 w-3 sm:block" />
              <span className="hidden sm:inline">Données protégées — Loi n° 2008-12</span>
              <span className="sm:hidden">Loi n° 2008-12</span>
            </span>
          </div>
        </div>
      </div>

      {/* Barre de navigation principale */}
      <div className="border-b border-brand-950/10 bg-sand-50/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[4.6rem] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo />

          <nav className="hidden items-center gap-0 xl:flex" aria-label="Navigation principale">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 xl:flex">
            {status === 'loading' && (
              <span
                className="h-11 w-32 animate-pulse rounded-full bg-sand-200 motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}

            {status === 'anonymous' && (
              <>
                <Link
                  to="/connexion"
                  className="rounded-full px-3 py-2.5 text-[13px] font-semibold whitespace-nowrap text-brand-900 transition-colors hover:bg-white hover:text-brand-950"
                >
                  Connexion
                </Link>
                <Link to="/inscription" className="btn-primary px-4 py-2.5 text-[13px] whitespace-nowrap">
                  Rejoindre
                  <Icon name="arrow-right" className="h-4 w-4" />
                </Link>
              </>
            )}

            {status === 'authenticated' && user && (
              <>
                <Link
                  to="/tableau-de-bord"
                  className="flex min-h-11 items-center gap-2.5 rounded-full border border-brand-950/10 bg-white pr-4 pl-1.5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-gold-500/60 hover:shadow-soft"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-900 text-xs font-bold text-gold-300"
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
                  className="flex h-11 w-11 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-white hover:text-brand-900"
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
            className="flex h-11 w-11 items-center justify-center rounded-full border border-brand-950/10 bg-white/70 text-ink-800 transition-colors hover:border-gold-500/60 hover:text-brand-900 xl:hidden"
            aria-expanded={open}
            aria-controls="menu-mobile"
            aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          >
            <Icon name={open ? 'close' : 'menu'} className="h-5 w-5" />
          </button>
        </div>

        {open && (
          <div
            id="menu-mobile"
            className="border-t border-sand-200 bg-white/95 shadow-lift backdrop-blur-xl xl:hidden"
          >
            <nav
              className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 sm:px-6"
              aria-label="Navigation mobile"
            >
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center justify-between rounded-2xl px-4 py-2.5 text-base font-semibold transition-colors ${
                      isActive
                        ? 'bg-brand-950 text-white'
                        : 'text-ink-700 hover:bg-sand-100 hover:text-brand-950'
                    }`
                  }
                >
                  {item.label}
                  <Icon name="arrow-right" className="h-4 w-4 opacity-50" />
                </NavLink>
              ))}

              <div className="mt-3 border-t border-sand-200 pt-4">
                {status === 'authenticated' && user ? (
                  <div className="space-y-2">
                    <Link
                      to="/tableau-de-bord"
                      onClick={() => setOpen(false)}
                      className="flex min-h-11 items-center gap-3 rounded-2xl bg-sand-50 px-4 py-2.5"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-900 text-xs font-bold text-gold-300"
                      >
                        {initials}
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-ink-900">{displayName}</span>
                        <span className="block text-xs text-ink-600">Mon espace personnel</span>
                      </span>
                    </Link>
                    <button type="button" onClick={handleLogout} className="btn-secondary w-full">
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
      </div>
    </header>
  );
}

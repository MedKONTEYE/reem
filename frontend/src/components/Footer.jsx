import { Link } from 'react-router-dom';
import { Logo } from './Logo.jsx';
import { Icon } from './Icon.jsx';

const COLUMNS = [
  {
    title: 'La plateforme',
    links: [
      { to: '/actualites', label: 'Actualités' },
      { to: '/evenements', label: 'Événements' },
      { to: '/opportunites', label: 'Opportunités' },
      { to: '/documents', label: 'Bibliothèque' },
    ],
  },
  {
    title: 'Gouvernance',
    links: [
      { to: '/elections', label: 'Élections' },
      { to: '/elections/resultats', label: 'Résultats' },
      { to: '/presentation', label: 'Statuts et règlement' },
      { to: '/inscription', label: 'Adhérer' },
    ],
  },
  {
    title: 'Mon espace',
    links: [
      { to: '/connexion', label: 'Connexion' },
      { to: '/tableau-de-bord', label: 'Tableau de bord' },
      { to: '/ma-carte', label: 'Ma carte de membre' },
      { to: '/cotisations', label: 'Mes cotisations' },
      { to: '/parametres', label: 'Paramètres du compte' },
    ],
  },
];

export function Footer() {
  return (
    <footer className="section-dark relative mt-24 overflow-hidden bg-brand-950 text-brand-50">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-400 to-transparent"
      />
      <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -right-24 h-96 w-96 rounded-full bg-gold-400/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-56 -left-32 h-[28rem] w-[28rem] rounded-full bg-brand-500/20 blur-3xl"
      />
      <p
        aria-hidden="true"
        className="pointer-events-none absolute -right-4 -bottom-16 hidden font-display text-[15rem] leading-none font-bold tracking-tighter text-white/[0.025] select-none lg:block"
      >
        REEM
      </p>

      <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="grid gap-12 lg:grid-cols-[1.35fr_1.65fr] lg:gap-16">
          <div>
            <Logo tone="light" />
            <p className="mt-7 max-w-sm font-display text-2xl leading-snug text-white sm:text-[1.75rem]">
              Rassembler, accompagner et faire réussir les élèves et étudiants de Missirah.
            </p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-brand-100/85">
              Un espace numérique unique pour suivre la vie de l’association, accéder aux
              opportunités et participer à des scrutins transparents.
            </p>
            <p className="mt-7 inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-brand-100">
              <Icon name="shield" className="h-4 w-4 flex-none text-gold-400" />
              Données protégées — loi sénégalaise n° 2008-12
            </p>
          </div>

          <div className="grid gap-8 sm:grid-cols-3">
            {COLUMNS.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <h2 className="font-sans text-[11px] font-bold tracking-[0.18em] text-gold-400 uppercase">
                  {column.title}
                </h2>
                <ul className="mt-5 space-y-3">
                  {column.links.map((link) => (
                    <li key={link.to + link.label}>
                      <Link
                        to={link.to}
                        className="inline-flex items-center gap-1.5 rounded text-sm text-brand-100/90 transition-colors hover:text-white hover:underline hover:decoration-gold-400 hover:underline-offset-4"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="ornament-divider mt-14" aria-hidden="true" />

        <div className="mt-6 flex flex-col gap-3 text-xs text-brand-200 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} REEM — Rassemblement des Élèves et Étudiants de Missirah.
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-gold-400" />
              Plateforme officielle de l’association
            </span>
            <Link
              to="/presentation#donnees-personnelles"
              className="rounded underline decoration-gold-400/50 underline-offset-4 transition-colors hover:text-white"
            >
              Données personnelles
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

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
    <footer className="mt-20 bg-brand-950 text-brand-50">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo tone="light" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-brand-100">
              Un espace numérique unique pour rassembler, accompagner et faire réussir les élèves et
              étudiants originaires de Missirah.
            </p>
            <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-brand-200">
              <Icon name="shield" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
              Données protégées — loi sénégalaise n° 2008-12.
            </p>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="text-xs font-semibold tracking-[0.14em] text-gold-400 uppercase">
                {column.title}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.to + link.label}>
                    <Link
                      to={link.to}
                      className="inline-block rounded text-sm text-brand-100 transition-colors hover:text-white hover:underline hover:decoration-gold-400 hover:underline-offset-4"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/15 pt-6 text-xs text-brand-200 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} REEM — Rassemblement des Élèves et Étudiants de Missirah.
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>Plateforme officielle de l’association</span>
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

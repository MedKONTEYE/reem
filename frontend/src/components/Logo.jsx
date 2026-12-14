import { Link } from 'react-router-dom';
import logoUrl from '../logo.jpeg';

/**
 * Logo officiel du REEM (`frontend/src/logo.jpeg`).
 * Le fichier est présenté dans un médaillon blanc : le logo officiel est un
 * emblème sur fond blanc, ses couleurs et proportions sont inchangées.
 */
export function Logo({ compact = false, tone = 'dark' }) {
  const light = tone === 'light';

  return (
    <Link
      to="/"
      className="group inline-flex items-center gap-3 rounded-xl"
      aria-label="REEM — Retour à l’accueil"
    >
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-white p-1 shadow-sm ring-1 ring-sand-200">
        <img
          src={logoUrl}
          alt=""
          aria-hidden="true"
          className="h-full w-full rounded-xl object-contain"
          width="44"
          height="44"
        />
      </span>
      <span className="leading-tight">
        <span
          className={`block font-display text-xl font-bold tracking-tight ${
            light ? 'text-white' : 'text-brand-950'
          }`}
        >
          REEM
        </span>
        {!compact && (
          <span
            className={`block text-[11px] font-medium tracking-wide ${
              light ? 'text-brand-100' : 'text-ink-600'
            }`}
          >
            Élèves &amp; étudiants de Missirah
          </span>
        )}
      </span>
    </Link>
  );
}

import { Link } from 'react-router-dom';
import logoUrl from '../logo.jpeg';

/**
 * Logo officiel du REEM (`frontend/src/logo.jpeg`).
 * Le fichier est présenté dans un médaillon blanc cerclé d'or : le logo
 * officiel est un emblème sur fond blanc, ses couleurs et proportions sont
 * inchangées.
 */
export function Logo({ compact = false, tone = 'dark' }) {
  const light = tone === 'light';

  return (
    <Link
      to="/"
      className="group inline-flex flex-none items-center gap-2.5 rounded-2xl"
      aria-label="REEM — Retour à l’accueil"
    >
      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-gold-300 via-gold-500 to-brand-700 p-[2px] shadow-[0_10px_24px_-12px_rgba(2,44,29,0.55)] transition-transform duration-300 group-hover:-rotate-2 group-hover:scale-[1.03]">
        <span className="flex h-full w-full items-center justify-center rounded-[calc(1rem-2px)] bg-white p-1.5">
          <img
            src={logoUrl}
            alt=""
            aria-hidden="true"
            className="h-full w-full rounded-lg object-contain"
            width="48"
            height="48"
          />
        </span>
      </span>
      <span className="leading-none">
        <span
          className={`block font-display text-[1.6rem] leading-none font-bold tracking-[-0.03em] ${
            light ? 'text-white' : 'text-brand-950'
          }`}
        >
          REEM
        </span>
        {!compact && (
          <span
            className={`mt-1 block text-[8.5px] font-bold tracking-[0.12em] whitespace-nowrap uppercase ${
              light ? 'text-gold-200' : 'text-ink-600'
            }`}
          >
            Élèves &amp; étudiants de Missirah
          </span>
        )}
      </span>
    </Link>
  );
}

import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';

/**
 * Gabarit commun aux écrans d'authentification : panneau institutionnel à
 * gauche (desktop), formulaire à droite. Le panneau devient un simple rappel
 * en haut sur mobile ; le formulaire reste toujours le premier contenu utile.
 */
export function AuthLayout({ asideTitle, asideText, asidePoints = [], wide = false, children }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[0.92fr_1.08fr] lg:gap-14 lg:py-16">
      <aside className="relative order-2 overflow-hidden rounded-[2rem] bg-brand-950 p-8 text-brand-50 sm:p-10 lg:order-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-gold-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-brand-500/20 blur-3xl"
        />

        <div className="relative flex h-full flex-col">
          <Link
            to="/"
            className="inline-flex w-fit items-center gap-2 rounded-full px-1 py-1 text-sm font-medium text-brand-100 transition-colors hover:text-white"
          >
            <Icon name="arrow-left" className="h-4 w-4" />
            Retour à l’accueil
          </Link>

          <p className="mt-10 text-xs font-semibold tracking-[0.16em] text-gold-400 uppercase">
            Espace personnel REEM
          </p>
          <h2 className="mt-4 font-display text-3xl leading-tight text-white sm:text-4xl">
            {asideTitle}
          </h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-brand-100">{asideText}</p>

          {asidePoints.length > 0 && (
            <ul className="mt-8 space-y-4">
              {asidePoints.map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm leading-relaxed text-brand-50">
                  <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-white/10 text-gold-400">
                    <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          )}

          <p className="mt-10 flex items-start gap-2 text-sm leading-relaxed text-brand-200 lg:mt-auto lg:pt-10">
            <Icon name="shield" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
            Données protégées conformément à la loi sénégalaise n° 2008-12.
          </p>
        </div>
      </aside>

      <section aria-label="Formulaire" className="order-1 flex items-center lg:order-2">
        <div className={`mx-auto w-full ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>{children}</div>
      </section>
    </div>
  );
}


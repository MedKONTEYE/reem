import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';

/**
 * Gabarit commun aux écrans d'authentification : panneau institutionnel à
 * gauche (desktop), formulaire à droite. Le panneau devient un simple rappel
 * en haut sur mobile ; le formulaire reste toujours le premier contenu utile.
 */
export function AuthLayout({ asideTitle, asideText, asidePoints = [], wide = false, children }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-14">
      <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-12">
        <aside className="section-dark relative order-2 overflow-hidden rounded-[2.25rem] bg-brand-950 p-8 text-brand-50 shadow-lift sm:p-10 lg:order-1">
          <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -right-20 h-80 w-80 rounded-full bg-gold-400/18 blur-[90px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-brand-500/25 blur-[100px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -right-40 h-[28rem] w-[28rem] -translate-y-1/2 rounded-full border border-gold-400/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -right-24 h-72 w-72 -translate-y-1/2 rounded-full border border-gold-400/10"
          />

          <div className="relative flex h-full flex-col">
            <Link
              to="/"
              className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-sm font-medium text-brand-100 transition-colors hover:border-gold-400/50 hover:text-white"
            >
              <Icon name="arrow-left" className="h-4 w-4" />
              Retour à l’accueil
            </Link>

            <p className="eyebrow-light mt-10">Espace personnel REEM</p>
            <h2 className="mt-5 font-display text-3xl leading-[1.12] font-semibold text-white sm:text-4xl">
              {asideTitle}
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-brand-100/85">{asideText}</p>

            {asidePoints.length > 0 && (
              <ul className="mt-8 space-y-4">
                {asidePoints.map((point) => (
                  <li key={point} className="flex items-start gap-3 text-sm leading-relaxed text-brand-50">
                    <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full border border-gold-400/30 bg-gold-400/10 text-gold-300">
                      <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.05] p-4">
              <p className="flex items-start gap-2.5 text-sm leading-relaxed text-brand-100/85">
                <Icon name="shield" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
                Données protégées conformément à la loi sénégalaise n° 2008-12.
              </p>
            </div>
          </div>
        </aside>

        <section aria-label="Formulaire" className="order-1 flex items-center lg:order-2">
          <div className={`mx-auto w-full ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>{children}</div>
        </section>
      </div>
    </div>
  );
}

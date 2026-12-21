import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';

/**
 * Page d'attente pour les modules à livrer dans les phases suivantes.
 * Elle documente clairement ce qui existe déjà et ce qui reste à faire,
 * plutôt que d'afficher des données factices.
 */
export function ModulePage({ title, description, phase, icon = 'building', items = [] }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-16">
      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-full border border-brand-950/10 bg-white/70 px-4 py-2 text-sm font-semibold text-brand-900 shadow-sm transition-colors hover:border-gold-500/60 hover:bg-white"
      >
        <Icon name="arrow-left" className="h-4 w-4" />
        Retour à l’accueil
      </Link>

      <header className="section-dark relative mt-6 overflow-hidden rounded-[2.25rem] bg-brand-950 p-8 text-white shadow-lift sm:p-10">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-gold-400/20 blur-[90px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-brand-500/25 blur-[100px]"
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start">
          <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-gold-400 text-brand-950 shadow-gold">
            <Icon name={icon} className="h-7 w-7" />
          </span>
          <div>
            <p className="eyebrow-light">{phase}</p>
            <h1 className="mt-4 font-display text-3xl leading-[1.08] font-semibold text-white sm:text-4xl lg:text-[2.9rem]">
              {title}
            </h1>
          </div>
        </div>
        <p className="relative mt-6 max-w-2xl text-base leading-relaxed text-brand-100/85">
          {description}
        </p>
      </header>

      {items.length > 0 && (
        <section className="card mt-8 p-7 sm:p-8" aria-labelledby="module-items-titre">
          <h2 id="module-items-titre" className="font-display text-2xl font-semibold text-brand-950">
            Ce que ce module permettra
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {items.map((item, index) => (
              <li
                key={item}
                className="flex items-start gap-3 rounded-2xl bg-sand-50 px-4 py-3.5 text-sm leading-relaxed text-ink-700"
              >
                <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-brand-950 font-display text-[11px] font-bold text-gold-300">
                  {index + 1}
                </span>
                {item}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="alert alert-warning mt-6" role="note">
        <Icon name="clock" className="mt-0.5 h-5 w-5 flex-none" />
        <div>
          <p className="font-semibold">En construction</p>
          <p className="mt-1 leading-relaxed">
            Le socle technique (API, base de données, rôles et permissions) est opérationnel. Les
            écrans de ce module seront branchés sur les routes correspondantes au cours de la phase
            indiquée ci-dessus.
          </p>
        </div>
      </div>
    </div>
  );
}

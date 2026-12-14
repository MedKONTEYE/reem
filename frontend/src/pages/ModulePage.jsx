import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';

/**
 * Page d'attente pour les modules à livrer dans les phases suivantes.
 * Elle documente clairement ce qui existe déjà et ce qui reste à faire,
 * plutôt que d'afficher des données factices.
 */
export function ModulePage({ title, description, phase, icon = 'building', items = [] }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-full text-sm font-semibold text-brand-800 hover:text-brand-900"
      >
        <Icon name="arrow-left" className="h-4 w-4" />
        Retour à l’accueil
      </Link>

      <header className="mt-6 flex items-start gap-4">
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-brand-100 text-brand-900">
          <Icon name={icon} className="h-6 w-6" />
        </span>
        <div>
          <p className="eyebrow">{phase}</p>
          <h1 className="mt-2 text-3xl text-brand-950 sm:text-4xl">{title}</h1>
        </div>
      </header>

      <p className="prose-reem mt-5">{description}</p>

      {items.length > 0 && (
        <section className="card mt-8" aria-labelledby="module-items-titre">
          <h2 id="module-items-titre" className="font-sans text-base font-semibold text-ink-900">
            Ce que ce module permettra
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink-700">
                <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-brand-700" strokeWidth={2.4} />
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

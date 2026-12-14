import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';

export function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center sm:px-6">
      <p aria-hidden="true" className="font-display text-7xl font-bold text-brand-200">
        404
      </p>
      <h1 className="mt-4 text-3xl text-brand-950 sm:text-4xl">Page introuvable</h1>
      <p className="mt-4 text-base leading-relaxed text-ink-700">
        La page que vous cherchez n’existe pas ou a été déplacée. Vérifiez l’adresse ou revenez à
        l’accueil.
      </p>
      <Link to="/" className="btn-primary mt-8">
        <Icon name="arrow-left" className="h-4 w-4" />
        Retour à l’accueil
      </Link>
    </div>
  );
}

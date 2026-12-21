import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';

export function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6 lg:py-28">
      <div className="section-dark relative overflow-hidden rounded-[2.25rem] bg-brand-950 px-6 py-14 text-white shadow-lift sm:px-10">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-12 h-56 w-56 rounded-full bg-gold-400/20 blur-[80px]"
        />
        <p aria-hidden="true" className="relative font-display text-8xl leading-none font-bold text-gold-400/90">
          404
        </p>
        <h1 className="relative mt-5 font-display text-3xl font-semibold text-white sm:text-4xl">
          Page introuvable
        </h1>
        <p className="relative mx-auto mt-4 max-w-sm text-base leading-relaxed text-brand-100/85">
          La page que vous cherchez n’existe pas ou a été déplacée. Vérifiez l’adresse ou revenez à
          l’accueil.
        </p>
        <Link to="/" className="btn-gold relative mt-8">
          <Icon name="arrow-left" className="h-4 w-4" />
          Retour à l’accueil
        </Link>
      </div>
    </div>
  );
}

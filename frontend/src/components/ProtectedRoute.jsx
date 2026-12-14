import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';

/** Petit indicateur de chargement accessible (annoncé aux lecteurs d'écran). */
export function PageLoader({ label = 'Chargement…' }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4" role="status" aria-live="polite">
      <span
        aria-hidden="true"
        className="h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-700 motion-reduce:animate-none"
      />
      <p className="text-sm font-medium text-ink-700">{label}</p>
    </div>
  );
}

/**
 * Protège une route côté client.
 * La véritable barrière reste le serveur : chaque appel API vérifie le cookie
 * de session et les permissions. Cette redirection n'est qu'un confort d'usage.
 */
export function ProtectedRoute({ children }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <PageLoader label="Vérification de votre session…" />;
  }

  if (status !== 'authenticated') {
    return <Navigate to="/connexion" replace state={{ from: location.pathname }} />;
  }

  return children;
}

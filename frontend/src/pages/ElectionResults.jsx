import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';
import { api } from '../services/api.js';
import { formatDateTime } from '../lib/electionLabels.js';

export function ElectionResults() {
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get('/elections?limit=50');
      setElections((data.data ?? []).filter((election) => Boolean(election.resultsPublishedAt)));
    } catch (requestError) {
      setError(requestError.message);
      setElections([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-16">
      <header className="section-dark relative overflow-hidden rounded-[2.25rem] bg-brand-950 p-8 text-white shadow-lift sm:p-12">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-gold-400/20 blur-[90px]"
        />
        <div className="relative max-w-2xl">
          <p className="eyebrow-light">Transparence</p>
          <h1 className="mt-5 font-display text-3xl leading-[1.08] font-semibold text-white sm:text-4xl">
            Résultats <span className="italic text-gold-400">électoraux</span>
          </h1>
          <p className="mt-5 text-base leading-relaxed text-brand-100/85">
            Retrouvez les scrutins dont les résultats ont été officiellement publiés par la
            commission électorale : voix obtenues, pourcentages, sièges attribués et taux de
            participation.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/elections" className="btn-gold">
              <Icon name="ballot" className="h-4 w-4" />
              Tous les scrutins
            </Link>
            <button type="button" className="btn-outline-light" onClick={() => setRefreshKey((key) => key + 1)}>
              <Icon name="refresh" className="h-4 w-4" />
              Actualiser
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="alert alert-error mt-8" role="alert">
          <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
          <div className="flex-1">
            <p>{error}</p>
            <button type="button" className="link mt-2 font-semibold" onClick={() => setRefreshKey((key) => key + 1)}>
              Réessayer
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <PageLoader label="Chargement des résultats…" />
      ) : !error && elections.length === 0 ? (
        <div className="card mt-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-950 text-gold-300">
            <Icon name="chart" className="h-6 w-6" />
          </span>
          <h2 className="mt-5 font-display text-2xl text-brand-950">Aucun résultat publié</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-ink-600">
            Les résultats apparaîtront ici après le décompte et leur publication officielle par la
            commission électorale.
          </p>
        </div>
      ) : (
        <section className="mt-10" aria-labelledby="resultats-publies-titre">
          <h2 id="resultats-publies-titre" className="text-2xl text-brand-950 sm:text-3xl">
            {elections.length} scrutin{elections.length > 1 ? 's' : ''} avec résultats publiés
          </h2>
          <div className="mt-6 space-y-4">
            {elections.map((election) => (
              <article key={election.id} className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="badge badge-brand">
                    <Icon name="check-circle" className="h-3.5 w-3.5" />
                    Résultats publiés
                  </span>
                  <h3 className="mt-3 font-display text-xl font-semibold text-brand-950">
                    {election.title}
                  </h3>
                  <p className="mt-1 text-sm text-ink-600">
                    Publiés le {formatDateTime(election.resultsPublishedAt)} · Scrutin du{' '}
                    {formatDateTime(election.opensAt)} au {formatDateTime(election.closesAt)}
                  </p>
                </div>
                <Link to={`/elections/${election.slug}#resultats`} className="btn-primary flex-none">
                  Voir les résultats
                  <Icon name="arrow-right" className="h-4 w-4" />
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

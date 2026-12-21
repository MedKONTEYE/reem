import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';
import { api } from '../services/api.js';
import { ELECTION_STATUS, VOTER_POLICY, formatDateTime } from '../lib/electionLabels.js';

export function Elections() {
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get('/elections?limit=50');
      setElections(data.data ?? []);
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
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
      <header className="section-dark relative overflow-hidden rounded-[2.25rem] bg-brand-950 p-8 text-white shadow-lift sm:p-12">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-gold-400/20 blur-[90px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-brand-500/25 blur-[100px]"
        />
        <div className="relative max-w-3xl">
          <p className="eyebrow-light">Système électoral</p>
          <h1 className="mt-5 font-display text-3xl leading-[1.08] font-semibold text-white sm:text-4xl lg:text-[3.1rem]">
            Élections du <span className="italic text-gold-400">REEM</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-brand-100/85">
            Consultez les scrutins de l’association, les postes à pourvoir et les candidatures
            validées. Le vote est confidentiel : aucune route ne permet de relier un bulletin à un
            électeur.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/elections/resultats" className="btn-gold">
              <Icon name="chart" className="h-4 w-4" />
              Résultats publiés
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
        <PageLoader label="Chargement des élections…" />
      ) : !error && elections.length === 0 ? (
        <div className="card mt-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-950 text-gold-300">
            <Icon name="ballot" className="h-6 w-6" />
          </span>
          <h2 className="mt-5 font-display text-2xl text-brand-950">Aucune élection publiée</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-ink-600">
            Les scrutins apparaîtront ici dès que la commission électorale les aura créés puis
            ouverts aux candidatures ou au vote.
          </p>
        </div>
      ) : (
        <section className="mt-10" aria-labelledby="liste-elections-titre">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Scrutins</p>
              <h2 id="liste-elections-titre" className="mt-3 text-2xl text-brand-950 sm:text-3xl">
                {elections.length} élection{elections.length > 1 ? 's' : ''} publiée
                {elections.length > 1 ? 's' : ''}
              </h2>
            </div>
          </div>

          <div className="mt-7 grid gap-5 lg:grid-cols-2">
            {elections.map((election) => {
              const status = ELECTION_STATUS[election.status] ?? {
                label: election.status,
                badge: 'badge-neutral',
              };
              const policy = VOTER_POLICY[election.voterPolicy] ?? null;
              const hasResults = Boolean(election.resultsPublishedAt);
              return (
                <article key={election.id} className="card flex flex-col">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className={`badge ${status.badge}`}>
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                        {status.label}
                      </span>
                      <h3 className="mt-4 font-display text-2xl leading-snug font-semibold text-brand-950">
                        {election.title}
                      </h3>
                    </div>
                    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-brand-950 text-gold-300">
                      <Icon name="ballot" className="h-5 w-5" />
                    </span>
                  </div>

                  {election.description && (
                    <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-600">
                      {election.description}
                    </p>
                  )}

                  <dl className="mt-5 grid gap-2 rounded-2xl bg-sand-50 p-4 text-sm">
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-ink-600">Candidatures</dt>
                      <dd className="text-right font-semibold text-ink-900">
                        {formatDateTime(election.candidacyOpensAt)} → {formatDateTime(election.candidacyClosesAt)}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-ink-600">Scrutin</dt>
                      <dd className="text-right font-semibold text-ink-900">
                        {formatDateTime(election.opensAt)} → {formatDateTime(election.closesAt)}
                      </dd>
                    </div>
                    {policy && (
                      <div className="flex items-start justify-between gap-4">
                        <dt className="text-ink-600">Électorat</dt>
                        <dd className="text-right font-semibold text-ink-900">{policy.label}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-sand-200 pt-5">
                    <Link to={`/elections/${election.slug}`} className="btn-primary">
                      {election.status === 'VOTING_OPEN' ? 'Accéder au vote' : 'Voir le scrutin'}
                      <Icon name="arrow-right" className="h-4 w-4" />
                    </Link>
                    {hasResults && (
                      <button
                        type="button"
                        className="btn-row btn-row-neutral"
                        onClick={() => navigate(`/elections/${election.slug}#resultats`)}
                      >
                        <Icon name="chart" className="h-4 w-4" />
                        Résultats
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

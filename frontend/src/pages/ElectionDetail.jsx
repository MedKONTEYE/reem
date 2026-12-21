import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { api } from '../services/api.js';
import {
  ELECTION_STATUS,
  VOTER_POLICY,
  candidateName,
  formatDateTime,
} from '../lib/electionLabels.js';

function CandidateProfile({ candidate }) {
  const details = [
    ['Parcours académique', candidate.academicPath],
    ['Expérience associative', candidate.associativeExperience],
    ['Programme', candidate.program],
    ['Vision', candidate.vision],
  ].filter(([, value]) => Boolean(value));

  return (
    <article className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-semibold text-brand-950">{candidateName(candidate)}</h4>
          {candidate.headline && <p className="mt-1 text-sm text-ink-700">{candidate.headline}</p>}
        </div>
        <span className="badge badge-neutral">Candidature validée</span>
      </div>
      {candidate.presentation && (
        <p className="mt-3 text-sm leading-relaxed text-ink-700">{candidate.presentation}</p>
      )}
      {details.length > 0 && (
        <details className="mt-3 text-sm text-ink-700">
          <summary className="cursor-pointer font-semibold text-brand-900">Voir le dossier de candidature</summary>
          <dl className="mt-3 space-y-3 border-t border-sand-200 pt-3">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-bold tracking-wide text-ink-600 uppercase">{label}</dt>
                <dd className="mt-1 leading-relaxed whitespace-pre-line">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </article>
  );
}

function ElectionResults({ results }) {
  if (!results) return null;
  const participation = results.participation;
  return (
    <section id="resultats" aria-labelledby="resultats-titre" className="card mt-8 scroll-mt-28">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Résultats officiels</p>
          <h2 id="resultats-titre" className="mt-3 text-2xl text-brand-950 sm:text-3xl">
            Résultats publiés
          </h2>
          <p className="mt-2 text-sm text-ink-600">
            Publiés le {formatDateTime(results.election?.resultsPublishedAt)}
          </p>
        </div>
        {participation && (
          <div className="rounded-2xl bg-brand-950 px-5 py-4 text-white">
            <p className="text-xs font-semibold tracking-wide text-brand-100 uppercase">Participation</p>
            <p className="mt-1 font-display text-3xl font-semibold text-gold-300">
              {participation.participationRate} %
            </p>
            <p className="mt-1 text-xs text-brand-100/85">
              {participation.votesCast} votant{participation.votesCast > 1 ? 's' : ''} sur{' '}
              {participation.eligibleCount} éligible{participation.eligibleCount > 1 ? 's' : ''}
            </p>
          </div>
        )}
      </div>

      {participation && !participation.reconciled && (
        <div className="alert alert-warning mt-5" role="status">
          <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none" />
          <p>La réconciliation entre bulletins et participations n’est pas encore confirmée.</p>
        </div>
      )}

      <div className="mt-7 space-y-8">
        {results.positions.length === 0 ? (
          <p className="text-sm text-ink-600">Aucun résultat n’a encore été enregistré pour ce scrutin.</p>
        ) : (
          results.positions.map((row) => (
            <div key={row.position.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-xl font-semibold text-brand-950">{row.position.title}</h3>
                <p className="text-xs font-semibold tracking-wide text-ink-600 uppercase">
                  {row.position.seats} siège{row.position.seats > 1 ? 's' : ''} à pourvoir
                </p>
              </div>
              <div className="mt-3 overflow-x-auto rounded-2xl border border-sand-200">
                <table className="w-full min-w-[34rem] text-left text-sm">
                  <caption className="sr-only">Résultats pour le poste {row.position.title}</caption>
                  <thead className="bg-sand-100 text-[11px] font-bold tracking-[0.1em] text-ink-700 uppercase">
                    <tr>
                      <th scope="col" className="px-4 py-3">Rang</th>
                      <th scope="col" className="px-4 py-3">Candidat</th>
                      <th scope="col" className="px-4 py-3 text-right">Voix</th>
                      <th scope="col" className="px-4 py-3 text-right">Pourcentage</th>
                      <th scope="col" className="px-4 py-3">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sand-200 bg-white">
                    {row.candidates.map((candidate) => (
                      <tr key={candidate.candidateId} className={candidate.isElected ? 'bg-brand-50/60' : undefined}>
                        <td className="px-4 py-3 font-semibold text-ink-900">{candidate.rank}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-brand-950">{candidateName(candidate)}</p>
                          {candidate.headline && <p className="text-xs text-ink-600">{candidate.headline}</p>}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ink-900">{candidate.votes}</td>
                        <td className="px-4 py-3 text-right text-ink-700">{candidate.percentage} %</td>
                        <td className="px-4 py-3">
                          {candidate.isElected ? (
                            <span className="badge badge-brand">
                              <Icon name="check" className="h-3.5 w-3.5" />
                              Élu
                            </span>
                          ) : (
                            <span className="text-ink-600">Non élu</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export function ElectionDetail() {
  const { slug } = useParams();
  const location = useLocation();
  const { isAuthenticated, status: authStatus } = useAuth();

  const [election, setElection] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [ballot, setBallot] = useState(null);
  const [ballotLoading, setBallotLoading] = useState(false);
  const [ballotError, setBallotError] = useState(null);
  const [selections, setSelections] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [copied, setCopied] = useState(false);

  const [verifyCode, setVerifyCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState(null);
  const [verifyResult, setVerifyResult] = useState(null);

  const loadElection = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get(`/elections/${encodeURIComponent(slug)}`);
      const detail = data.data.election;
      setElection(detail);
      if (detail.resultsPublishedAt) {
        try {
          const resultResponse = await api.get(`/elections/${detail.id}/results`);
          setResults(resultResponse.data.data);
        } catch {
          setResults(null);
        }
      } else {
        setResults(null);
      }
    } catch (requestError) {
      setError(requestError.message);
      setElection(null);
      setResults(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadElection();
  }, [loadElection, refreshKey]);

  useEffect(() => {
    let cancelled = false;

    async function loadBallot() {
      if (authStatus === 'loading') return;
      if (!election || election.status !== 'VOTING_OPEN' || !isAuthenticated) {
        setBallot(null);
        setBallotError(null);
        setBallotLoading(false);
        return;
      }

      setBallotLoading(true);
      setBallotError(null);
      try {
        const { data } = await api.get(`/elections/${election.id}/ballot`);
        if (!cancelled) setBallot(data.data);
      } catch (requestError) {
        if (!cancelled) {
          setBallot(null);
          setBallotError(requestError.message);
        }
      } finally {
        if (!cancelled) setBallotLoading(false);
      }
    }

    void loadBallot();
    return () => {
      cancelled = true;
    };
  }, [election, isAuthenticated, authStatus, refreshKey]);

  useEffect(() => {
    if (!location.hash || !results) return;
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash, results]);

  const visiblePositions = useMemo(
    () => ballot?.positions ?? election?.positions ?? [],
    [ballot, election],
  );

  function toggleCandidate(position, candidateId) {
    const maxChoices = position.maxChoices || 1;
    setFormError(null);
    setSelections((previous) => {
      const current = previous[position.id] ?? [];
      if (maxChoices === 1) {
        return { ...previous, [position.id]: current.includes(candidateId) ? [] : [candidateId] };
      }
      if (current.includes(candidateId)) {
        return { ...previous, [position.id]: current.filter((id) => id !== candidateId) };
      }
      if (current.length >= maxChoices) return previous;
      return { ...previous, [position.id]: [...current, candidateId] };
    });
  }

  function clearPosition(positionId) {
    setFormError(null);
    setSelections((previous) => ({ ...previous, [positionId]: [] }));
  }

  async function handleVote(event) {
    event.preventDefault();
    if (!ballot) return;

    const choices = ballot.positions
      .map((position) => ({
        positionId: position.id,
        candidateIds: selections[position.id] ?? [],
      }))
      .filter((choice) => choice.candidateIds.length > 0);

    if (choices.length === 0 && !ballot.election.allowBlankVote) {
      setFormError('Sélectionnez au moins un candidat avant de valider votre bulletin.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const { data } = await api.post(`/elections/${election.id}/vote`, { choices });
      const outcome = data.data;
      setReceipt(outcome);
      setBallot((previous) =>
        previous ? { ...previous, hasVoted: true, votedAt: outcome.submittedAt } : previous,
      );
      setSelections({});
      setVerifyCode(outcome.receiptCode);
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify(event) {
    event.preventDefault();
    if (!election || !verifyCode.trim()) return;
    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);
    try {
      const { data } = await api.post(`/elections/${election.id}/receipts/verify`, {
        receiptCode: verifyCode.trim(),
      });
      setVerifyResult(data.data);
    } catch (requestError) {
      setVerifyError(requestError.message);
    } finally {
      setVerifying(false);
    }
  }

  async function copyReceipt() {
    if (!receipt?.receiptCode) return;
    try {
      await navigator.clipboard.writeText(receipt.receiptCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  if (loading) return <PageLoader label="Chargement du scrutin…" />;

  if (error || !election) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="card text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-950 text-gold-300">
            <Icon name="ballot" className="h-6 w-6" />
          </span>
          <h1 className="mt-5 font-display text-2xl text-brand-950">Scrutin indisponible</h1>
          <p className="mt-3 text-sm text-ink-600">{error || 'Cette élection n’est pas accessible.'}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" className="btn-primary" onClick={() => setRefreshKey((key) => key + 1)}>
              <Icon name="refresh" className="h-4 w-4" />
              Réessayer
            </button>
            <Link to="/elections" className="btn-secondary">
              Retour aux élections
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const status = ELECTION_STATUS[election.status] ?? { label: election.status, badge: 'badge-neutral' };
  const policy = VOTER_POLICY[election.voterPolicy] ?? null;
  const canShowBallot = election.status === 'VOTING_OPEN';

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <Link to="/elections" className="link inline-flex items-center gap-2 text-sm font-semibold">
        <Icon name="arrow-left" className="h-4 w-4" />
        Toutes les élections
      </Link>

      <header className="section-dark relative mt-5 overflow-hidden rounded-[2.25rem] bg-brand-950 p-8 text-white shadow-lift sm:p-10">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-gold-400/20 blur-[90px]"
        />
        <div className="relative">
          <span className={`badge ${status.badge} bg-white/90`}>
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
            {status.label}
          </span>
          <h1 className="mt-5 font-display text-3xl leading-tight font-semibold text-white sm:text-4xl">
            {election.title}
          </h1>
          {election.description && (
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-brand-100/85">{election.description}</p>
          )}

          <dl className="mt-7 grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
              <dt className="text-xs font-bold tracking-wide text-brand-100/75 uppercase">Candidatures</dt>
              <dd className="mt-1.5 font-semibold text-white">
                {formatDateTime(election.candidacyOpensAt)} → {formatDateTime(election.candidacyClosesAt)}
              </dd>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
              <dt className="text-xs font-bold tracking-wide text-brand-100/75 uppercase">Scrutin</dt>
              <dd className="mt-1.5 font-semibold text-white">
                {formatDateTime(election.opensAt)} → {formatDateTime(election.closesAt)}
              </dd>
            </div>
            {policy && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 sm:col-span-2">
                <dt className="text-xs font-bold tracking-wide text-brand-100/75 uppercase">Droit de vote</dt>
                <dd className="mt-1.5 text-white">
                  <span className="font-semibold">{policy.label}</span> — {policy.hint}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </header>

      {canShowBallot && (
        <section className="card mt-8" aria-labelledby="vote-titre">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">Bulletin de vote</p>
              <h2 id="vote-titre" className="mt-3 text-2xl text-brand-950 sm:text-3xl">
                Exprimez votre vote
              </h2>
            </div>
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-brand-950 text-gold-300">
              <Icon name="ballot" className="h-5 w-5" />
            </span>
          </div>

          {!isAuthenticated ? (
            <div className="alert alert-info mt-6" role="status">
              <Icon name="lock" className="mt-0.5 h-5 w-5 flex-none" />
              <div>
                <p>Connectez-vous avec votre compte pour accéder au bulletin.</p>
                <Link
                  to="/connexion"
                  state={{ from: location.pathname }}
                  className="btn-primary mt-4"
                >
                  Se connecter
                  <Icon name="arrow-right" className="h-4 w-4" />
                </Link>
              </div>
            </div>
          ) : ballotLoading ? (
            <p className="mt-6 text-sm text-ink-600" role="status">
              Vérification de votre éligibilité…
            </p>
          ) : ballotError ? (
            <div className="alert alert-warning mt-6" role="alert">
              <Icon name="ban" className="mt-0.5 h-5 w-5 flex-none" />
              <div>
                <p className="font-semibold">Vous ne pouvez pas voter à ce scrutin.</p>
                <p className="mt-1">{ballotError}</p>
              </div>
            </div>
          ) : receipt || ballot?.hasVoted ? (
            <div className="mt-6">
              <div className="alert alert-success" role="status">
                <Icon name="check-circle" className="mt-0.5 h-5 w-5 flex-none" />
                <div>
                  <p className="font-semibold">Votre participation est enregistrée.</p>
                  <p className="mt-1">
                    {receipt
                      ? 'Conservez précieusement ce code de vérification : il permet de confirmer la présence de votre bulletin sans révéler votre choix.'
                      : `Participation enregistrée le ${formatDateTime(ballot.votedAt)}.`}
                  </p>
                </div>
              </div>

              {receipt && (
                <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 p-5">
                  <p className="text-xs font-bold tracking-[0.12em] text-brand-900 uppercase">
                    Code de vérification
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <code className="rounded-xl bg-white px-4 py-2 font-mono text-lg font-bold tracking-wider text-brand-950 shadow-sm">
                      {receipt.receiptCode}
                    </code>
                    <button type="button" className="btn-row btn-row-neutral" onClick={copyReceipt}>
                      <Icon name={copied ? 'check' : 'key'} className="h-4 w-4" />
                      {copied ? 'Code copié' : 'Copier le code'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : ballot ? (
            <form className="mt-6 space-y-6" onSubmit={handleVote} noValidate>
              <p className="text-sm leading-relaxed text-ink-600">
                {ballot.election.allowPartialVote
                  ? 'Vous pouvez répondre à tous les postes ou seulement à certains.'
                  : 'Sélectionnez un choix pour chaque poste.'}{' '}
                {ballot.election.allowBlankVote
                  ? 'Le bulletin blanc est autorisé : laissez toutes les cases vides puis validez.'
                  : ''}
              </p>

              {ballot.positions.length === 0 ? (
                <p className="text-sm text-ink-600">Aucun poste actif n’est configuré pour ce scrutin.</p>
              ) : (
                ballot.positions.map((position) => {
                  const maxChoices = position.maxChoices || 1;
                  const selected = selections[position.id] ?? [];
                  return (
                    <fieldset key={position.id} className="rounded-2xl border border-sand-200 p-5">
                      <legend className="px-2 font-display text-xl font-semibold text-brand-950">
                        {position.title}
                      </legend>
                      <p className="mt-1 text-xs text-ink-600">
                        {maxChoices === 1
                          ? 'Un seul candidat peut être choisi.'
                          : `Jusqu’à ${maxChoices} candidats peuvent être choisis.`}
                      </p>
                      {selected.length > 0 && (
                        <button
                          type="button"
                          className="link mt-2 inline-flex items-center gap-1 text-xs font-semibold"
                          onClick={() => clearPosition(position.id)}
                        >
                          <Icon name="close" className="h-3.5 w-3.5" />
                          Retirer mes choix pour ce poste
                        </button>
                      )}

                      {position.candidates.length === 0 ? (
                        <p className="mt-4 text-sm text-ink-600">Aucun candidat validé pour ce poste.</p>
                      ) : (
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {position.candidates.map((candidate) => {
                            const checked = selected.includes(candidate.id);
                            const disabled =
                              maxChoices > 1 && !checked && selected.length >= maxChoices;
                            return (
                              <label
                                key={candidate.id}
                                className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                                  checked
                                    ? 'border-brand-700 bg-brand-50'
                                    : 'border-sand-200 bg-white hover:border-brand-700/40'
                                } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
                              >
                                <input
                                  type={maxChoices === 1 ? 'radio' : 'checkbox'}
                                  name={`position-${position.id}`}
                                  className="mt-0.5 h-5 w-5 flex-none accent-brand-700"
                                  checked={checked}
                                  disabled={disabled}
                                  onChange={() => toggleCandidate(position, candidate.id)}
                                />
                                <span className="min-w-0">
                                  <span className="block font-semibold text-brand-950">
                                    {candidateName(candidate)}
                                  </span>
                                  {candidate.headline && (
                                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-600">
                                      {candidate.headline}
                                    </span>
                                  )}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </fieldset>
                  );
                })
              )}

              {formError && (
                <div className="alert alert-error" role="alert">
                  <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
                  <p>{formError}</p>
                </div>
              )}

              <div className="rounded-2xl bg-sand-50 p-4 text-sm leading-relaxed text-ink-700">
                <p className="flex items-start gap-2">
                  <Icon name="shield" className="mt-0.5 h-4 w-4 flex-none text-brand-800" />
                  <span>
                    Votre bulletin est définitivement enregistré dès validation. Il est anonyme et ne
                    peut plus être modifié. Un code de vérification vous sera remis.
                  </span>
                </p>
              </div>

              <button type="submit" className="btn-primary w-full sm:w-auto" disabled={submitting} aria-busy={submitting}>
                {submitting ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
                    />
                    Enregistrement du bulletin…
                  </>
                ) : (
                  <>
                    Valider mon bulletin
                    <Icon name="check" className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          ) : null}
        </section>
      )}

      {!canShowBallot && election.status !== 'DRAFT' && (
        <div className="alert alert-info mt-8" role="status">
          <Icon name="clock" className="mt-0.5 h-5 w-5 flex-none" />
          <p>
            {election.status === 'CANDIDACIES_OPEN' || election.status === 'CANDIDACIES_CLOSED'
              ? 'Le vote n’est pas encore ouvert. Consultez les candidatures validées ci-dessous.'
              : election.status === 'CANCELLED'
                ? 'Ce scrutin a été annulé.'
                : 'Le scrutin est clôturé. La période de vote est terminée.'}
          </p>
        </div>
      )}

      <section className="card mt-8" aria-labelledby="candidats-titre">
        <p className="eyebrow">Candidatures</p>
        <h2 id="candidats-titre" className="mt-3 text-2xl text-brand-950 sm:text-3xl">
          Postes et candidats validés
        </h2>

        {visiblePositions.length === 0 ? (
          <p className="mt-5 text-sm text-ink-600">Aucun poste n’est configuré pour cette élection.</p>
        ) : (
          <div className="mt-6 space-y-8">
            {visiblePositions.map((position) => (
              <div key={position.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-sand-200 pb-3">
                  <h3 className="font-display text-xl font-semibold text-brand-950">{position.title}</h3>
                  <p className="text-xs font-semibold tracking-wide text-ink-600 uppercase">
                    {position.seats} siège{position.seats > 1 ? 's' : ''} · {position.candidates.length} candidat
                    {position.candidates.length > 1 ? 's' : ''}
                  </p>
                </div>
                {position.description && (
                  <p className="mt-3 text-sm leading-relaxed text-ink-600">{position.description}</p>
                )}
                {position.candidates.length === 0 ? (
                  <p className="mt-4 text-sm text-ink-600">Aucune candidature validée pour ce poste.</p>
                ) : (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {position.candidates.map((candidate) => (
                      <CandidateProfile key={candidate.id} candidate={candidate} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {results && <ElectionResults results={results} />}

      <section className="card mt-8" aria-labelledby="verification-titre">
        <p className="eyebrow">Transparence</p>
        <h2 id="verification-titre" className="mt-3 text-2xl text-brand-950 sm:text-3xl">
          Vérifier la présence d’un bulletin
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-700">
          Saisissez votre code de vérification pour confirmer qu’un bulletin a bien été enregistré
          pour ce scrutin. La vérification ne révèle jamais le contenu du bulletin.
        </p>
        <form className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={handleVerify} noValidate>
          <div className="flex-1">
            <label htmlFor="receipt-code" className="field-label">
              Code de vérification
            </label>
            <input
              id="receipt-code"
              name="receiptCode"
              type="text"
              autoComplete="off"
              spellCheck="false"
              value={verifyCode}
              onChange={(event) => setVerifyCode(event.target.value)}
              className="field-input font-mono uppercase"
              placeholder="A1B2-C3D4-E5F6-7890"
            />
          </div>
          <button type="submit" className="btn-secondary" disabled={verifying || !verifyCode.trim()}>
            {verifying ? 'Vérification…' : 'Vérifier'}
          </button>
        </form>

        {verifyError && (
          <div className="alert alert-error mt-4" role="alert">
            <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
            <p>{verifyError}</p>
          </div>
        )}
        {verifyResult && (
          <div
            className={`alert mt-4 ${verifyResult.valid ? 'alert-success' : 'alert-warning'}`}
            role="status"
          >
            <Icon name={verifyResult.valid ? 'check-circle' : 'alert'} className="mt-0.5 h-5 w-5 flex-none" />
            <div>
              {verifyResult.valid ? (
                <>
                  <p className="font-semibold">Bulletin trouvé.</p>
                  <p className="mt-1">
                    Enregistré le {formatDateTime(verifyResult.submittedAt)}
                    {verifyResult.ballotId ? ` · Référence ${verifyResult.ballotId}` : ''}.
                  </p>
                </>
              ) : (
                <p>Aucun bulletin ne correspond à ce code pour cette élection.</p>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

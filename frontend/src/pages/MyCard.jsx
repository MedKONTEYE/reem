import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, downloadApiFile } from '../services/api.js';
import { Icon } from '../components/Icon.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';
import { MembershipCardView, CARD_STATUS_META } from '../components/MembershipCardView.jsx';
import { PhotoUpload } from '../components/PhotoUpload.jsx';

const REQUEST_STATUS_LABELS = {
  PENDING: 'En attente d’examen',
  APPROVED: 'Validée',
  REJECTED: 'Refusée',
  CANCELLED: 'Annulée',
};

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(value));
}

export function MyCard() {
  const [membership, setMembership] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const closeFullscreenRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { data } = await api.get('/memberships/me');
      setMembership(data.data.membership);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!fullscreen) return undefined;
    closeFullscreenRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === 'Escape') setFullscreen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [fullscreen]);

  async function runAction(action, successMessage) {
    setBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await action();
      if (successMessage) setActionSuccess(successMessage);
      await load();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadImage() {
    setBusy(true);
    setActionError(null);
    try {
      await downloadApiFile('/memberships/me/card/image', `carte-reem-${membership.currentCard.cardNumber}.jpg`);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <PageLoader label="Chargement de votre carte de membre…" />;
  }

  if (loadError || !membership) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="alert alert-error" role="alert">
          <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
          <div>
            <p className="font-semibold">Impossible de charger votre dossier d’adhésion.</p>
            <p className="mt-1">{loadError ?? 'Réessayez dans un instant.'}</p>
          </div>
        </div>
        <button type="button" onClick={load} className="btn-primary mt-6">
          <Icon name="refresh" className="h-4 w-4" />
          Réessayer
        </button>
      </div>
    );
  }

  const { member, currentCard, currentCardStatus, currentMembership } = membership;
  const meta = CARD_STATUS_META[currentCardStatus] ?? null;
  const photoSrc = member.hasPhoto
    ? `/api/memberships/me/photo?v=${encodeURIComponent(member.photoUpdatedAt ?? '')}`
    : null;

  const expiresSoon =
    currentMembership?.status === 'ACTIVE' &&
    new Date(currentMembership.expiresAt).getTime() - Date.now() <= 30 * 86_400_000;
  const pendingRenewal = membership.renewals.some((renewal) => renewal.status === 'PENDING');
  const canRenew =
    !pendingRenewal &&
    (currentMembership?.status === 'EXPIRED' || expiresSoon);

  const statusReason = currentCard?.statusReason ?? currentMembership?.statusReason ?? null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-16">
      <Link
        to="/tableau-de-bord"
        className="inline-flex items-center gap-2 rounded-full border border-brand-950/10 bg-white/70 px-4 py-2 text-sm font-semibold text-brand-900 shadow-sm transition-colors hover:border-gold-500/60 hover:bg-white"
      >
        <Icon name="arrow-left" className="h-4 w-4" />
        Retour au tableau de bord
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
        <div className="relative max-w-2xl">
          <p className="eyebrow-light">Espace personnel</p>
          <h1 className="mt-4 font-display text-4xl leading-tight font-semibold text-white sm:text-5xl">
            Ma carte de membre
          </h1>
          <p className="mt-4 text-base leading-relaxed text-brand-100/85">
            Votre carte numérique du REEM, délivrée après validation de votre adhésion par le
            secrétariat général.
          </p>
        </div>
      </header>

      {actionError && (
        <div className="alert alert-error mt-8" role="alert">
          <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
          <p>{actionError}</p>
        </div>
      )}
      {actionSuccess && (
        <div className="alert alert-success mt-8" role="status">
          <Icon name="check-circle" className="mt-0.5 h-5 w-5 flex-none text-brand-800" />
          <p>{actionSuccess}</p>
        </div>
      )}

      {/* ------------------------------------------------ Demande en attente */}
      {member.status === 'PENDING' && !currentCard && (
        <div className="alert alert-info mt-8" role="status">
          <Icon name="clock" className="mt-0.5 h-5 w-5 flex-none text-brand-800" />
          <div>
            <p className="font-semibold">Votre demande est en attente de validation.</p>
            <p className="mt-1">
              Le secrétariat général examine votre dossier. Votre carte de membre sera générée
              automatiquement dès la validation officielle de votre adhésion — vous n’avez rien
              à faire de plus.
            </p>
          </div>
        </div>
      )}

      {/* ----------------------------------------------------------- Refusée */}
      {member.status === 'REJECTED' && (
        <div className="mt-8 space-y-4">
          <div className="alert alert-error" role="alert">
            <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
            <div>
              <p className="font-semibold">Votre demande d’adhésion n’a pas été validée.</p>
              {member.rejectionReason && <p className="mt-1">Motif du bureau : {member.rejectionReason}</p>}
              <p className="mt-1">
                Après régularisation de votre dossier, vous pouvez soumettre une nouvelle demande.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() =>
              runAction(() => api.post('/memberships/me/requests', {}), 'Votre nouvelle demande a été transmise au secrétariat général.')
            }
          >
            <Icon name="refresh" className="h-4 w-4" />
            Soumettre une nouvelle demande
          </button>
        </div>
      )}

      {/* ------------------------------------------------------- Carte délivrée */}
      {currentCard && (
        <section aria-labelledby="carte-titre" className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="carte-titre" className="font-display text-2xl text-brand-950">
              Votre carte
            </h2>
            {meta && (
              <span className={`badge ${meta.pill}`}>
                Statut : {meta.label}
              </span>
            )}
          </div>

          {currentCardStatus === 'EXPIRED' && (
            <div className="alert alert-warning mt-4" role="status">
              <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none" />
              <p>
                Cette carte a expiré le <strong>{formatDate(currentCard.expiresAt)}</strong> et ne peut
                plus être présentée comme valide. Demandez son renouvellement ci-dessous.
              </p>
            </div>
          )}
          {currentCardStatus === 'SUSPENDED' && (
            <div className="alert alert-error mt-4" role="alert">
              <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
              <p>
                Cette carte est <strong>suspendue</strong> et ne peut pas être présentée comme valide.
                {statusReason ? ` Motif : ${statusReason}` : ''} Contactez le secrétariat général.
              </p>
            </div>
          )}
          {currentCardStatus === 'REVOKED' && (
            <div className="alert alert-error mt-4" role="alert">
              <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
              <p>
                Cette carte a été <strong>révoquée</strong> et ne peut pas être présentée comme valide.
                {statusReason ? ` Motif : ${statusReason}` : ''} Contactez le secrétariat général.
              </p>
            </div>
          )}

          <MembershipCardView
            member={member}
            card={currentCard}
            status={currentCardStatus}
            photoSrc={photoSrc}
            className="mt-5"
          />

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className="btn-primary" onClick={handleDownloadImage} disabled={busy}>
              <Icon name="download" className="h-4 w-4" />
              Télécharger la carte (JPG)
            </button>
            <button type="button" className="btn-secondary" onClick={() => setFullscreen(true)}>
              <Icon name="expand" className="h-4 w-4" />
              Visualiser en plein écran
            </button>
            {canRenew && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.post('/memberships/me/renewals', {}),
                    'Votre demande de renouvellement a été transmise au secrétariat général.',
                  )
                }
              >
                <Icon name="refresh" className="h-4 w-4" />
                Demander le renouvellement
              </button>
            )}
          </div>

          {pendingRenewal && (
            <div className="alert alert-info mt-4" role="status">
              <Icon name="clock" className="mt-0.5 h-5 w-5 flex-none text-brand-800" />
              <p>
                Votre demande de renouvellement est en cours d’examen par le secrétariat général.
                Une nouvelle carte sera générée dès sa validation.
              </p>
            </div>
          )}

          <dl className="card mt-8 grid gap-5 sm:grid-cols-3" aria-label="Dates de la carte">
            <div>
              <dt className="text-sm font-medium text-ink-600">Date de délivrance</dt>
              <dd className="mt-1 text-base text-ink-900">{formatDate(currentCard.issuedAt)}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-ink-600">Date d’expiration</dt>
              <dd className="mt-1 text-base text-ink-900">{formatDate(currentCard.expiresAt)}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-ink-600">Version de la carte</dt>
              <dd className="mt-1 text-base text-ink-900">Version {currentCard.version}</dd>
            </div>
          </dl>
        </section>
      )}

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        {/* ------------------------------------------------------------ Photo */}
        <section className="card" aria-labelledby="photo-titre">
          <h2 id="photo-titre" className="font-display text-2xl text-brand-950">
            Ma photo
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            {currentCard
              ? 'Si vous changez de photo après la délivrance, demandez une réémission au secrétariat pour mettre à jour le portrait de votre carte.'
              : 'Votre photo sera imprimée sur votre carte dès sa délivrance.'}
          </p>
          <div className="mt-4">
            <PhotoUpload photoSrc={photoSrc} onUploaded={setMembership} />
          </div>
        </section>

        {/* -------------------------------------------------------- Historique */}
        <section className="card" aria-labelledby="historique-titre">
          <h2 id="historique-titre" className="font-display text-2xl text-brand-950">
            Historique
          </h2>

          {membership.memberships.length === 0 ? (
            <p className="mt-3 text-sm leading-relaxed text-ink-600">
              Aucune adhésion validée pour le moment.
            </p>
          ) : (
            <ul className="mt-4 space-y-3 text-sm">
              {membership.memberships.map((item) => (
                <li key={item.id} className="rounded-2xl bg-sand-50 p-4">
                  <p className="font-semibold text-ink-900">
                    Adhésion du {formatDate(item.startsAt)} au {formatDate(item.expiresAt)}
                  </p>
                  <p className="mt-1 text-ink-600">
                    Statut : {item.status === 'ACTIVE' ? 'Active' : item.status === 'EXPIRED' ? 'Expirée' : item.status === 'SUSPENDED' ? 'Suspendue' : 'Révoquée'}
                    {' · '}
                    {item.cards.length} carte{item.cards.length > 1 ? 's' : ''} délivrée{item.cards.length > 1 ? 's' : ''}
                  </p>
                  {item.cards.length > 0 && (
                    <p className="mt-1 font-mono text-xs text-ink-600">
                      {item.cards.map((card) => `${card.cardNumber} (v${card.version})`).join(' · ')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {membership.requests.length > 0 && (
            <>
              <h3 className="mt-6 text-base font-semibold text-ink-900">Mes demandes</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {membership.requests.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sand-50 px-4 py-3">
                    <span className="text-ink-900">
                      {request.type === 'RENEWAL' ? 'Renouvellement' : 'Demande d’adhésion'} — {formatDate(request.createdAt)}
                    </span>
                    <span className="badge badge-neutral">{REQUEST_STATUS_LABELS[request.status] ?? request.status}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {/* ------------------------------------------------------- Plein écran */}
      {fullscreen && currentCard && (
        <div
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-5 overflow-y-auto bg-brand-950/95 p-4 sm:p-10"
          role="dialog"
          aria-modal="true"
          aria-label="Carte de membre en plein écran"
        >
          <MembershipCardView
            member={member}
            card={currentCard}
            status={currentCardStatus}
            photoSrc={photoSrc}
            className="max-w-[960px] shadow-none"
          />
          <button
            ref={closeFullscreenRef}
            type="button"
            onClick={() => setFullscreen(false)}
            className="btn-outline-light"
          >
            <Icon name="close" className="h-4 w-4" />
            Fermer le plein écran
          </button>
        </div>
      )}
    </div>
  );
}

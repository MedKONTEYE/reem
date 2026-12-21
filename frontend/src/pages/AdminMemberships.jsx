import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api, downloadApiFile } from '../services/api.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { Icon } from '../components/Icon.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';
import { MembershipCardView, CARD_STATUS_META } from '../components/MembershipCardView.jsx';

const REQUEST_BADGES = {
  PENDING: 'badge-warning',
  APPROVED: 'badge-brand',
  REJECTED: 'badge-danger',
  CANCELLED: 'badge-neutral',
};

const REQUEST_LABELS = {
  PENDING: 'En attente',
  APPROVED: 'Acceptée',
  REJECTED: 'Refusée',
  CANCELLED: 'Annulée',
};

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(value));
}

function MemberCell({ member }) {
  if (!member) return <span className="text-ink-600">—</span>;
  return (
    <span>
      <span className="block font-semibold text-ink-900">
        {member.firstName} {member.lastName}
      </span>
      <span className="block text-xs text-ink-600">
        {member.memberNumber} · {member.email ?? ''}
      </span>
    </span>
  );
}

function TableShell({ columns, children, emptyLabel }) {
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-sand-200 bg-brand-950">
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-5 py-4 text-[11px] font-bold tracking-[0.12em] text-gold-200 uppercase"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {emptyLabel && (
        <p className="px-5 py-8 text-center text-sm text-ink-600" role="status">
          {emptyLabel}
        </p>
      )}
    </div>
  );
}

export function AdminMemberships() {
  const { user } = useAuth();
  const permissions = user?.permissions ?? [];
  const canReadMembers = permissions.includes('members:read');
  const canReadCards = permissions.includes('cards:read');
  const canValidate = permissions.includes('members:validate');
  const canManageCards = permissions.includes('cards:manage');

  const availableTabs = [
    ...(canReadMembers ? [{ id: 'demandes', label: 'Demandes d’adhésion' }] : []),
    ...(canReadCards ? [{ id: 'cartes', label: 'Cartes de membre' }] : []),
    ...(canReadMembers ? [{ id: 'renouvellements', label: 'Renouvellements' }] : []),
  ];

  const [tab, setTab] = useState(null);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [busy, setBusy] = useState(false);

  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const [requestDetail, setRequestDetail] = useState(null);
  const [cardDetail, setCardDetail] = useState(null);
  const [pendingRenewal, setPendingRenewal] = useState(null);
  const [reason, setReason] = useState('');
  const reasonRef = useRef(null);

  useEffect(() => {
    if (!tab && availableTabs.length > 0) setTab(availableTabs[0].id);
  }, [tab, availableTabs]);

  const loadList = useCallback(async () => {
    if (!tab) return;
    setLoading(true);
    setError(null);
    try {
      const endpoint =
        tab === 'demandes'
          ? '/memberships/admin/requests'
          : tab === 'cartes'
            ? '/memberships/admin/cards'
            : '/memberships/admin/renewals';
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      if (search && tab !== 'renouvellements') params.set('search', search);
      const { data } = await api.get(`${endpoint}?${params.toString()}`);
      setItems(data.data);
      setTotalPages(data.meta?.totalPages ?? 1);
    } catch (requestError) {
      setError(requestError.message);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [tab, page, statusFilter, search]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  async function runAction(action, successMessage, after) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await action();
      setSuccess(successMessage);
      setReason('');
      if (after) await after();
      await loadList();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function requireReason() {
    if (reason.trim().length < 3) {
      setError('Indiquez un motif (3 caractères minimum) avant de continuer.');
      reasonRef.current?.focus();
      return false;
    }
    return true;
  }

  async function openRequestDetail(item) {
    setError(null);
    setReason('');
    try {
      const { data } = await api.get(`/memberships/admin/requests/${item.id}`);
      setRequestDetail(data.data);
      setCardDetail(null);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function openCardDetail(card) {
    setError(null);
    setReason('');
    try {
      const { data } = await api.get(`/memberships/admin/cards/${card.id}`);
      setCardDetail(data.data);
      setRequestDetail(null);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function refreshCardDetail() {
    if (!cardDetail) return;
    const { data } = await api.get(`/memberships/admin/cards/${cardDetail.card.id}`);
    setCardDetail(data.data);
  }

  async function refreshRequestDetail() {
    if (!requestDetail) return;
    const { data } = await api.get(`/memberships/admin/requests/${requestDetail.request.id}`);
    setRequestDetail(data.data);
  }

  async function downloadCard(card) {
    setError(null);
    try {
      await downloadApiFile(`/memberships/admin/cards/${card.id}/image`, `carte-reem-${card.cardNumber}.jpg`);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  if (!user) return null;

  if (!canReadMembers && !canReadCards) {
    return <Navigate to="/tableau-de-bord" replace />;
  }

  const detailMemberId = requestDetail?.member?.id ?? cardDetail?.member?.id ?? null;
  const detailPhotoSrc = detailMemberId
    ? `/api/memberships/admin/members/${detailMemberId}/photo`
    : null;

  function changeTab(nextTab) {
    setTab(nextTab);
    setPage(1);
    setStatusFilter('');
    setSearch('');
    setSearchInput('');
    setRequestDetail(null);
    setCardDetail(null);
    setPendingRenewal(null);
    setSuccess(null);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
      <header className="section-dark relative overflow-hidden rounded-[2.25rem] bg-brand-950 p-8 text-white shadow-lift sm:p-10">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-gold-400/20 blur-[90px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-brand-500/25 blur-[100px]"
        />
        <div className="relative max-w-3xl">
          <p className="eyebrow-light">Administration</p>
          <h1 className="mt-4 font-display text-4xl leading-tight font-semibold text-white sm:text-5xl">
            Adhésions &amp; cartes
          </h1>
          <p className="mt-4 text-base leading-relaxed text-brand-100/85">
            Examinez les demandes soumises par les élèves et étudiants, validez les adhésions et
            gérez les cartes de membre délivrées. Toute décision est journalisée.
          </p>
        </div>
      </header>

      {error && (
        <div className="alert alert-error mt-8" role="alert">
          <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
          <p>{error}</p>
        </div>
      )}
      {success && (
        <div className="alert alert-success mt-8" role="status">
          <Icon name="check-circle" className="mt-0.5 h-5 w-5 flex-none text-brand-800" />
          <p>{success}</p>
        </div>
      )}

      {/* --------------------------------------------------------------- Onglets */}
      <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Sections d’administration">
        {availableTabs.map((available) => (
          <button
            key={available.id}
            type="button"
            role="tab"
            aria-selected={tab === available.id}
            onClick={() => changeTab(available.id)}
            className={`min-h-11 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
              tab === available.id
                ? 'bg-brand-800 text-white shadow-sm'
                : 'border border-sand-300 bg-white text-brand-900 hover:bg-brand-50'
            }`}
          >
            {available.label}
          </button>
        ))}
      </div>

      {/* ---------------------------------------------------------------- Filtres */}
      <form
        className="card mt-5 flex flex-col gap-4 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setSearch(searchInput.trim());
        }}
      >
        <div className="sm:w-52">
          <label htmlFor="filtre-statut" className="field-label">
            Statut
          </label>
          <select
            id="filtre-statut"
            className="field-input"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tous les statuts</option>
            {tab === 'cartes' ? (
              <>
                <option value="VALID">Valides</option>
                <option value="EXPIRED">Expirées</option>
                <option value="SUSPENDED">Suspendues</option>
                <option value="REVOKED">Révoquées</option>
              </>
            ) : (
              <>
                <option value="PENDING">En attente</option>
                <option value="APPROVED">Acceptées</option>
                <option value="REJECTED">Refusées</option>
              </>
            )}
          </select>
        </div>

        {tab !== 'renouvellements' && (
          <div className="flex-1">
            <label htmlFor="recherche" className="field-label">
              Rechercher un membre ou une carte
            </label>
            <input
              id="recherche"
              type="search"
              className="field-input"
              placeholder="Nom, numéro de membre ou de carte…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>
        )}

        <button type="submit" className="btn-primary">
          <Icon name="search" className="h-4 w-4" />
          Rechercher
        </button>
      </form>

      {/* ------------------------------------------------------------------ Liste */}
      <div className="mt-6">
        {loading ? (
          <PageLoader label="Chargement…" />
        ) : tab === 'demandes' ? (
          <TableShell
            columns={['Membre', 'Parcours', 'Statut', 'Demande du', 'Actions']}
            emptyLabel={items.length === 0 ? 'Aucune demande ne correspond à ces critères.' : null}
          >
            {items.map((item) => (
              <tr key={item.id} className="border-b border-sand-200 last:border-0">
                <td className="px-5 py-4">
                  <MemberCell member={item.member} />
                </td>
                <td className="px-5 py-4 text-ink-700">
                  {item.member?.levelLabel ?? item.member?.level ?? '—'}
                  <span className="block text-xs text-ink-600">{item.member?.institution ?? ''}</span>
                </td>
                <td className="px-5 py-4">
                  <span className={`badge ${REQUEST_BADGES[item.status] ?? 'badge-neutral'}`}>
                    {REQUEST_LABELS[item.status] ?? item.status}
                  </span>
                </td>
                <td className="px-5 py-4 text-ink-700">{formatDate(item.createdAt)}</td>
                <td className="px-5 py-4">
                  <button type="button" className="btn-ghost" onClick={() => openRequestDetail(item)}>
                    Voir le dossier
                  </button>
                </td>
              </tr>
            ))}
          </TableShell>
        ) : tab === 'cartes' ? (
          <TableShell
            columns={['Carte', 'Membre', 'Statut', 'Expiration', 'Actions']}
            emptyLabel={items.length === 0 ? 'Aucune carte ne correspond à ces critères.' : null}
          >
            {items.map((card) => {
              const meta = CARD_STATUS_META[card.status] ?? CARD_STATUS_META.REPLACED;
              return (
                <tr key={card.id} className="border-b border-sand-200 last:border-0">
                  <td className="px-5 py-4">
                    <span className="block font-mono font-semibold text-ink-900">{card.cardNumber}</span>
                    <span className="block text-xs text-ink-600">Version {card.version}</span>
                  </td>
                  <td className="px-5 py-4">
                    <MemberCell member={card.member} />
                  </td>
                  <td className="px-5 py-4">
                    <span className={`badge ${meta.pill}`}>{meta.label}</span>
                  </td>
                  <td className="px-5 py-4 text-ink-700">{formatDate(card.expiresAt)}</td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-1">
                      <button type="button" className="btn-ghost" onClick={() => openCardDetail(card)}>
                        Détails
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => downloadCard(card)}>
                        <Icon name="download" className="h-4 w-4" />
                        JPG
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </TableShell>
        ) : (
          <TableShell
            columns={['Membre', 'Demandée le', 'Statut', 'Actions']}
            emptyLabel={items.length === 0 ? 'Aucune demande de renouvellement.' : null}
          >
            {items.map((renewal) => (
              <tr key={renewal.id} className="border-b border-sand-200 last:border-0">
                <td className="px-5 py-4">
                  <MemberCell member={renewal.member} />
                </td>
                <td className="px-5 py-4 text-ink-700">{formatDate(renewal.requestedAt)}</td>
                <td className="px-5 py-4">
                  <span className={`badge ${REQUEST_BADGES[renewal.status] ?? 'badge-neutral'}`}>
                    {REQUEST_LABELS[renewal.status] ?? renewal.status}
                  </span>
                </td>
                <td className="px-5 py-4">
                  {renewal.status === 'PENDING' && canValidate ? (
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        className="btn-ghost"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            () => api.post(`/memberships/admin/renewals/${renewal.id}/decide`, { action: 'APPROVE' }),
                            'Renouvellement validé : une nouvelle carte a été générée.',
                          )
                        }
                      >
                        Valider
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => {
                          setPendingRenewal(renewal);
                          setReason('');
                        }}
                      >
                        Refuser
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-ink-600">{renewal.decidedAt ? `Traité le ${formatDate(renewal.decidedAt)}` : '—'}</span>
                  )}
                </td>
              </tr>
            ))}
          </TableShell>
        )}

        {/* Pagination */}
        <nav className="mt-5 flex items-center justify-between" aria-label="Pagination">
          <button
            type="button"
            className="btn-secondary"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            <Icon name="arrow-left" className="h-4 w-4" />
            Précédent
          </button>
          <span className="text-sm text-ink-700" role="status">
            Page {page} sur {totalPages}
          </span>
          <button
            type="button"
            className="btn-secondary"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            Suivant
            <Icon name="arrow-right" className="h-4 w-4" />
          </button>
        </nav>
      </div>

      {/* ------------------------------------------------- Refus de renouvellement */}
      {pendingRenewal && (
        <section className="card mt-8" aria-labelledby="refus-renouvellement-titre">
          <h2 id="refus-renouvellement-titre" className="font-display text-xl text-brand-950">
            Refuser le renouvellement de {pendingRenewal.member?.firstName} {pendingRenewal.member?.lastName}
          </h2>
          <div className="mt-4">
            <label htmlFor="motif-renouvellement" className="field-label">
              Motif du refus (transmis au membre)
            </label>
            <textarea
              id="motif-renouvellement"
              ref={reasonRef}
              className="field-input min-h-24"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ex. dossier incomplet, informations à régulariser…"
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => {
                if (!requireReason()) return;
                runAction(
                  () => api.post(`/memberships/admin/renewals/${pendingRenewal.id}/decide`, { action: 'REJECT', reason: reason.trim() }),
                  'Renouvellement refusé, le membre a été informé.',
                  async () => setPendingRenewal(null),
                );
              }}
            >
              Confirmer le refus
            </button>
            <button type="button" className="btn-secondary" onClick={() => setPendingRenewal(null)}>
              Annuler
            </button>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------- Détail : demande */}
      {requestDetail && (
        <section className="card mt-8" aria-labelledby="detail-demande-titre">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="detail-demande-titre" className="font-display text-2xl text-brand-950">
                Dossier de {requestDetail.member.firstName} {requestDetail.member.lastName}
              </h2>
              <p className="mt-1 text-sm text-ink-600">
                N° de membre {requestDetail.member.memberNumber} ·{' '}
                {requestDetail.member.email ?? ''}
              </p>
            </div>
            <span className={`badge ${REQUEST_BADGES[requestDetail.request.status] ?? 'badge-neutral'}`}>
              {REQUEST_LABELS[requestDetail.request.status] ?? requestDetail.request.status}
            </span>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-[auto_1fr]">
            <div className="h-44 w-36 overflow-hidden rounded-2xl bg-sand-100 ring-1 ring-sand-200">
              {requestDetail.member.hasPhoto ? (
                <img src={detailPhotoSrc} alt={`Photo de ${requestDetail.member.firstName} ${requestDetail.member.lastName}`} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center p-3 text-center text-sm text-ink-600">
                  Aucune photo fournie
                </div>
              )}
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-medium text-ink-600">Niveau d’études</dt>
                <dd className="mt-0.5 text-ink-900">{requestDetail.member.levelLabel ?? requestDetail.member.level}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink-600">Établissement</dt>
                <dd className="mt-0.5 text-ink-900">{requestDetail.member.institution || 'Non renseigné'}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink-600">Filière / spécialité</dt>
                <dd className="mt-0.5 text-ink-900">
                  {[requestDetail.member.fieldOfStudy, requestDetail.member.specialty].filter(Boolean).join(' — ') || 'Non renseignée'}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-ink-600">Téléphone</dt>
                <dd className="mt-0.5 text-ink-900">{requestDetail.member.phone}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink-600">Localisation</dt>
                <dd className="mt-0.5 text-ink-900">
                  {requestDetail.member.city ?? ''} {requestDetail.member.country ?? ''}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-ink-600">Statut actuel de l’adhésion</dt>
                <dd className="mt-0.5 text-ink-900">
                  {requestDetail.membership.member.status}
                  {requestDetail.member.rejectionReason && (
                    <span className="block text-red-800">Motif du dernier refus : {requestDetail.member.rejectionReason}</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <HistoryBlock membership={requestDetail.membership} />

          {canValidate && requestDetail.request.status === 'PENDING' && (
            <div className="mt-6 border-t border-sand-200 pt-6">
              <label htmlFor="motif-demande" className="field-label">
                Commentaire ou motif (obligatoire en cas de refus)
              </label>
              <textarea
                id="motif-demande"
                ref={reasonRef}
                className="field-input min-h-24"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Motif du refus, le cas échéant…"
              />
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () => api.post(`/memberships/admin/requests/${requestDetail.request.id}/approve`, {}),
                      'Adhésion validée : la carte de membre a été générée automatiquement.',
                      refreshRequestDetail,
                    )
                  }
                >
                  <Icon name="check" className="h-4 w-4" />
                  Valider l’adhésion
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy}
                  onClick={() => {
                    if (!requireReason()) return;
                    runAction(
                      () => api.post(`/memberships/admin/requests/${requestDetail.request.id}/reject`, { reason: reason.trim() }),
                      'Demande refusée, le membre a été informé du motif.',
                      refreshRequestDetail,
                    );
                  }}
                >
                  Refuser la demande
                </button>
              </div>
            </div>
          )}

          {canValidate && requestDetail.membership.currentMembership && (
            <MembershipActions
              membership={requestDetail.membership}
              memberId={requestDetail.member.id}
              reason={reason}
              setReason={setReason}
              reasonRef={reasonRef}
              busy={busy}
              runAction={runAction}
              requireReason={requireReason}
              onDone={refreshRequestDetail}
            />
          )}
        </section>
      )}

      {/* --------------------------------------------------------- Détail : carte */}
      {cardDetail && (
        <section className="card mt-8" aria-labelledby="detail-carte-titre">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="detail-carte-titre" className="font-display text-2xl text-brand-950">
                Carte {cardDetail.card.cardNumber}
              </h2>
              <p className="mt-1 text-sm text-ink-600">
                {cardDetail.member.firstName} {cardDetail.member.lastName} · version {cardDetail.card.version}
              </p>
            </div>
            <span className={`badge ${(CARD_STATUS_META[cardDetail.card.status] ?? CARD_STATUS_META.REPLACED).pill}`}>
              {(CARD_STATUS_META[cardDetail.card.status] ?? CARD_STATUS_META.REPLACED).label}
            </span>
          </div>

          <div className="mt-6">
            <MembershipCardView
              member={cardDetail.member}
              card={cardDetail.card}
              status={cardDetail.card.status}
              photoSrc={cardDetail.member.hasPhoto ? detailPhotoSrc : null}
            />
          </div>

          <HistoryBlock membership={cardDetail.membership} />

          {canManageCards && (
            <div className="mt-6 border-t border-sand-200 pt-6">
              <label htmlFor="motif-carte" className="field-label">
                Motif (suspension ou révocation)
              </label>
              <textarea
                id="motif-carte"
                ref={reasonRef}
                className="field-input min-h-24"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Motif de la suspension ou de la révocation…"
              />
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" className="btn-secondary" onClick={() => downloadCard(cardDetail.card)}>
                  <Icon name="download" className="h-4 w-4" />
                  Télécharger / imprimer le JPG
                </button>
                {cardDetail.card.status === 'VALID' && (
                  <>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busy}
                      onClick={() => {
                        if (!requireReason()) return;
                        runAction(
                          () => api.post(`/memberships/admin/cards/${cardDetail.card.id}/suspend`, { reason: reason.trim() }),
                          'Carte suspendue.',
                          refreshCardDetail,
                        );
                      }}
                    >
                      Suspendre la carte
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busy}
                      onClick={() => {
                        if (!requireReason()) return;
                        runAction(
                          () => api.post(`/memberships/admin/cards/${cardDetail.card.id}/revoke`, { reason: reason.trim() }),
                          'Carte révoquée.',
                          refreshCardDetail,
                        );
                      }}
                    >
                      Révoquer la carte
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () => api.post(`/memberships/admin/cards/${cardDetail.card.id}/reissue`, {}),
                          'Nouvelle carte générée, l’ancienne est remplacée.',
                          refreshCardDetail,
                        )
                      }
                    >
                      <Icon name="refresh" className="h-4 w-4" />
                      Générer à nouveau la carte
                    </button>
                  </>
                )}
                {cardDetail.card.status === 'SUSPENDED' && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () => api.post(`/memberships/admin/cards/${cardDetail.card.id}/reactivate`, {}),
                        'Carte réactivée.',
                        refreshCardDetail,
                      )
                    }
                  >
                    Réactiver la carte
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function HistoryBlock({ membership }) {
  if (!membership) return null;
  const { memberships, requests, renewals } = membership;
  if (!memberships?.length && !requests?.length && !renewals?.length) return null;

  return (
    <div className="mt-6 border-t border-sand-200 pt-6">
      <h3 className="text-base font-semibold text-ink-900">Historique du dossier</h3>
      <ul className="mt-3 space-y-2 text-sm text-ink-700">
        {requests.map((request) => (
          <li key={request.id} className="rounded-xl bg-sand-50 px-4 py-3">
            Demande ({request.type === 'RENEWAL' ? 'renouvellement' : 'initiale'}) du {formatDate(request.createdAt)} —{' '}
            <strong>{REQUEST_LABELS[request.status] ?? request.status}</strong>
            {request.decisionReason ? ` · motif : ${request.decisionReason}` : ''}
          </li>
        ))}
        {memberships.map((item) => (
          <li key={item.id} className="rounded-xl bg-sand-50 px-4 py-3">
            Adhésion du {formatDate(item.startsAt)} au {formatDate(item.expiresAt)} — <strong>{item.status}</strong>
            {item.cards.length > 0 && (
              <span className="block font-mono text-xs text-ink-600">
                {item.cards.map((card) => `${card.cardNumber} v${card.version} (${card.status})`).join(' · ')}
              </span>
            )}
          </li>
        ))}
        {renewals.map((renewal) => (
          <li key={renewal.id} className="rounded-xl bg-sand-50 px-4 py-3">
            Renouvellement demandé le {formatDate(renewal.requestedAt)} —{' '}
            <strong>{REQUEST_LABELS[renewal.status] ?? renewal.status}</strong>
            {renewal.decisionReason ? ` · motif : ${renewal.decisionReason}` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

function MembershipActions({ membership, memberId, reason, setReason, reasonRef, busy, runAction, requireReason, onDone }) {
  const current = membership.currentMembership;
  if (!current) return null;

  return (
    <div className="mt-6 border-t border-sand-200 pt-6">
      <h3 className="text-base font-semibold text-ink-900">Gérer l’adhésion</h3>
      <p className="mt-1 text-sm text-ink-600">
        Adhésion actuelle : <strong>{current.status}</strong>, valable jusqu’au {formatDate(current.expiresAt)}.
      </p>
      <div className="mt-4">
        <label htmlFor="motif-adhesion" className="field-label">
          Motif (suspension ou révocation)
        </label>
        <textarea
          id="motif-adhesion"
          ref={reasonRef}
          className="field-input min-h-24"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Motif de la suspension ou de la révocation…"
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {current.status === 'ACTIVE' && (
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => {
              if (!requireReason()) return;
              runAction(
                () => api.post(`/memberships/admin/members/${memberId}/suspend`, { reason: reason.trim() }),
                'Adhésion et carte suspendues.',
                onDone,
              );
            }}
          >
            Suspendre l’adhésion
          </button>
        )}
        {current.status === 'SUSPENDED' && (
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() =>
              runAction(
                () => api.post(`/memberships/admin/members/${memberId}/reactivate`, {}),
                'Adhésion réactivée.',
                onDone,
              )
            }
          >
            Réactiver l’adhésion
          </button>
        )}
        {(current.status === 'ACTIVE' || current.status === 'SUSPENDED') && (
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => {
              if (!requireReason()) return;
              runAction(
                () => api.post(`/memberships/admin/members/${memberId}/revoke`, { reason: reason.trim() }),
                'Adhésion révoquée.',
                onDone,
              );
            }}
          >
            Révoquer l’adhésion
          </button>
        )}
      </div>
    </div>
  );
}

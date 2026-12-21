import logoUrl from '../logo.jpeg';

export const CARD_STATUS_META = {
  VALID: { label: 'Valide', pill: 'bg-gold-400 text-brand-950', banner: 'alert-success', icon: 'check-circle' },
  EXPIRED: { label: 'Expirée', pill: 'bg-gold-200 text-ink-900 ring-1 ring-gold-700/40', banner: 'alert-warning', icon: 'alert' },
  SUSPENDED: { label: 'Suspendue', pill: 'bg-red-700 text-white', banner: 'alert-error', icon: 'alert' },
  REVOKED: { label: 'Révoquée', pill: 'bg-red-700 text-white', banner: 'alert-error', icon: 'alert' },
  REPLACED: { label: 'Remplacée', pill: 'bg-sand-200 text-ink-700', banner: 'alert-info', icon: 'alert' },
};

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(value));
}

/**
 * Rendu écran de la carte de membre — même contenu que l'image JPG téléchargeable.
 */
export function MembershipCardView({ member, card, status, photoSrc = null, className = '' }) {
  if (!card) return null;

  const meta = CARD_STATUS_META[status] ?? CARD_STATUS_META.REPLACED;
  const snapshot = card.snapshot ?? {};
  const fullName = `${member.firstName} ${member.lastName}`.trim();
  const initials = `${member.firstName?.charAt(0) ?? ''}${member.lastName?.charAt(0) ?? ''}`.toUpperCase();
  const fieldOfStudy = [member.fieldOfStudy, member.specialty].filter(Boolean).join(' — ');

  return (
    <article
      className={`relative mx-auto w-full max-w-[660px] overflow-hidden rounded-3xl bg-[#fffdf8] shadow-lift ring-1 ring-sand-200 ${className}`}
      aria-label={`Carte de membre de ${fullName}, statut : ${meta.label}`}
    >
      {/* Bandeau */}
      <div className="texture-weave relative flex items-center gap-3 overflow-hidden bg-brand-950 px-5 py-5 text-white sm:gap-4 sm:px-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-12 h-48 w-48 rounded-full border border-gold-400/25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-2 h-32 w-32 rounded-full border border-gold-400/20"
        />
        <span className="relative flex flex-none items-center justify-center rounded-2xl bg-white p-1.5 shadow-md ring-2 ring-gold-400/70">
          <img
            src={logoUrl}
            alt=""
            aria-hidden="true"
            className="h-11 w-11 rounded-xl object-contain sm:h-14 sm:w-14"
            width="56"
            height="56"
          />
        </span>
        <div className="relative min-w-0 flex-1">
          <p className="font-display text-lg leading-tight font-bold tracking-tight sm:text-2xl">
            CARTE DE MEMBRE
          </p>
          <p className="truncate text-[11px] font-medium text-gold-200 sm:text-sm">
            Rassemblement des Élèves et Étudiants de Missirah
          </p>
        </div>
        <div className="relative flex flex-none flex-col items-end gap-1.5">
          <span className={`badge ${meta.pill}`}>{meta.label}</span>
          <span className="hidden text-[11px] font-semibold tracking-wider text-gold-200 uppercase sm:block">
            Membre du REEM
          </span>
        </div>
      </div>
      <div
        className="h-1.5 bg-gradient-to-r from-gold-600 via-gold-400 to-gold-600"
        aria-hidden="true"
      />

      {/* Corps */}
      <div className="flex gap-4 px-5 py-5 sm:gap-5 sm:px-6">
        <div className="flex w-24 flex-none flex-col items-center gap-2 sm:w-36">
          <div className="aspect-[3/4] w-full overflow-hidden rounded-2xl bg-sand-100 ring-1 ring-sand-200">
            {photoSrc ? (
              <img src={photoSrc} alt={`Photo de ${fullName}`} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center">
                <span className="font-display text-3xl font-bold text-brand-800">{initials || '?'}</span>
                <span className="text-[11px] leading-tight text-ink-600">Photo à ajouter</span>
              </div>
            )}
          </div>
          <p className="text-center font-mono text-[11px] font-semibold tracking-wide text-brand-900 sm:text-xs">
            {member.memberNumber}
          </p>
        </div>

        <dl className="min-w-0 flex-1 space-y-3 text-sm">
          <div>
            <dt className="text-[10px] font-bold tracking-[0.14em] text-ink-600 uppercase">Nom et prénom</dt>
            <dd className="text-lg leading-snug font-bold break-words text-brand-950">
              {fullName}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold tracking-[0.14em] text-ink-600 uppercase">Établissement</dt>
            <dd className="text-base leading-snug break-words text-ink-900">{member.institution || 'Non renseigné'}</dd>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-[10px] font-bold tracking-[0.14em] text-ink-600 uppercase">Niveau d’études</dt>
              <dd className="text-base leading-snug break-words text-ink-900">{member.levelLabel ?? member.level}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold tracking-[0.14em] text-ink-600 uppercase">Filière</dt>
              <dd className="text-base leading-snug break-words text-ink-900">{fieldOfStudy || 'Non renseignée'}</dd>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-sand-200 pt-3">
            <div>
              <dt className="text-[10px] font-bold tracking-[0.14em] text-ink-600 uppercase">Délivrée le</dt>
              <dd className="text-sm font-semibold text-ink-900">{formatDate(card.issuedAt)}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold tracking-[0.14em] text-ink-600 uppercase">Expire le</dt>
              <dd className="text-sm font-semibold text-ink-900">{formatDate(card.expiresAt)}</dd>
            </div>
          </div>
        </dl>
      </div>

      {/* Pied de carte */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sand-200 bg-sand-50 px-5 py-3 sm:px-6">
        <p className="font-mono text-sm font-bold tracking-wide text-brand-900">N° de carte : {card.cardNumber}</p>
        <p className="text-[10px] font-bold tracking-[0.16em] text-ink-600 uppercase">Membre du REEM</p>
      </div>

      {/* Filigrane si la carte n’est plus présentable comme valide */}
      {status && status !== 'VALID' && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className={`-rotate-[24deg] font-display text-5xl font-bold tracking-widest uppercase opacity-[0.14] sm:text-6xl ${
              status === 'REVOKED' ? 'text-red-700' : 'text-ink-900'
            }`}
          >
            {meta.label}
          </span>
        </div>
      )}
    </article>
  );
}

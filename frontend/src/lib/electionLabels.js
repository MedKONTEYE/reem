export const ELECTION_STATUS = {
  DRAFT: { label: 'Brouillon', badge: 'badge-neutral' },
  CANDIDACIES_OPEN: { label: 'Candidatures ouvertes', badge: 'badge-gold' },
  CANDIDACIES_CLOSED: { label: 'Candidatures closes', badge: 'badge-neutral' },
  VOTING_OPEN: { label: 'Vote ouvert', badge: 'badge-brand' },
  CLOSED: { label: 'Scrutin clôturé', badge: 'badge-warning' },
  RESULTS_PUBLISHED: { label: 'Résultats publiés', badge: 'badge-brand' },
  ARCHIVED: { label: 'Archivée', badge: 'badge-neutral' },
  CANCELLED: { label: 'Annulée', badge: 'badge-danger' },
};

export const VOTER_POLICY = {
  VOTER_LIST: {
    label: 'Liste électorale approuvée',
    hint: 'Seuls les membres inscrits sur la liste approuvée par la commission peuvent voter.',
  },
  ALL_ACCOUNTS: {
    label: 'Tous les comptes actifs',
    hint: 'Tout compte actif peut voter une fois, avec ou sans dossier d’adhésion.',
  },
  MEMBER_CARD: {
    label: 'Carte de membre valide',
    hint: 'Seuls les comptes dont le membre dispose d’une carte de membre valide peuvent voter.',
  },
};

export const CANDIDACY_STATUS = {
  DRAFT: { label: 'Brouillon', badge: 'badge-neutral' },
  SUBMITTED: { label: 'Soumise', badge: 'badge-gold' },
  VALIDATED: { label: 'Validée', badge: 'badge-brand' },
  REJECTED: { label: 'Rejetée', badge: 'badge-danger' },
  WITHDRAWN: { label: 'Retirée', badge: 'badge-neutral' },
};

export function formatDateTime(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(value));
}

export function candidateName(candidate) {
  const name = [candidate?.firstName, candidate?.lastName].filter(Boolean).join(' ').trim();
  return name || 'Candidat';
}

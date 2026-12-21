import { AppError } from './AppError.js';

/**
 * Règles électorales pures (sans base de données), testables unitairement.
 * Elles traduisent `documentation/SECURITE-SCRUTIN.md` :
 *   - machine à états stricte du scrutin ;
 *   - fenêtre de vote vérifiée côté serveur ;
 *   - éligibilité d'un membre selon `eligibilityRules` ;
 *   - validation des choix d'un bulletin (poste, candidat validé, plafond) ;
 *   - décompte déterministe et idempotent ;
 *   - normalisation du code de vérification (reçu).
 */

export const VOTER_POLICIES = Object.freeze(['VOTER_LIST', 'ALL_ACCOUNTS', 'MEMBER_CARD']);

export const STUDY_LEVEL_ORDER = Object.freeze({
  AUTRES_PARCOURS: 0,
  ELEMENTAIRE: 1,
  SIXIEME: 2,
  CINQUIEME: 3,
  QUATRIEME: 4,
  TROISIEME: 5,
  SECONDE: 6,
  PREMIERE: 7,
  TERMINALE: 8,
  LICENCE_1: 9,
  LICENCE_2: 10,
  LICENCE_3: 11,
  MASTER_1: 12,
  MASTER_2: 13,
  DOCTORAT_1: 14,
  DOCTORAT_2: 15,
  DOCTORAT_3: 16,
});

/** Transitions autorisées : action -> statuts source possibles + statut cible. */
export const ELECTION_TRANSITIONS = Object.freeze({
  openCandidacies: { from: ['DRAFT'], to: 'CANDIDACIES_OPEN' },
  closeCandidacies: { from: ['CANDIDACIES_OPEN'], to: 'CANDIDACIES_CLOSED' },
  openVoting: { from: ['CANDIDACIES_CLOSED'], to: 'VOTING_OPEN' },
  closeVoting: { from: ['VOTING_OPEN'], to: 'CLOSED' },
  publishResults: { from: ['CLOSED'], to: 'RESULTS_PUBLISHED' },
  archive: { from: ['CLOSED', 'RESULTS_PUBLISHED'], to: 'ARCHIVED' },
});

/**
 * Vérifie qu'une transition est autorisée depuis le statut courant et renvoie
 * le statut cible. Un saut d'étape ou une réouverture est refusé.
 */
export function nextElectionStatus(action, currentStatus) {
  const transition = ELECTION_TRANSITIONS[action];
  if (!transition) {
    throw AppError.internal(`Transition électorale inconnue : ${action}.`);
  }
  if (!transition.from.includes(currentStatus)) {
    throw AppError.conflict(
      `Cette opération est impossible depuis le statut ${currentStatus}.`,
      'INVALID_ELECTION_STATUS',
    );
  }
  return transition.to;
}

/** Vérifie la chronologie : candidatures <= ouverture du vote < clôture. */
export function assertScheduleOrder(schedule) {
  const dates = [
    schedule.candidacyOpensAt,
    schedule.candidacyClosesAt,
    schedule.opensAt,
    schedule.closesAt,
  ].map((value) => (value instanceof Date ? value : new Date(value)));

  if (dates.some((date) => Number.isNaN(date.getTime()))) {
    throw AppError.badRequest('Dates de calendrier invalides.', 'INVALID_SCHEDULE');
  }

  const [candidacyOpensAt, candidacyClosesAt, opensAt, closesAt] = dates;
  if (!(candidacyOpensAt < candidacyClosesAt)) {
    throw AppError.badRequest(
      'La clôture des candidatures doit être postérieure à leur ouverture.',
      'INVALID_SCHEDULE',
    );
  }
  if (!(candidacyClosesAt <= opensAt)) {
    throw AppError.badRequest(
      'L’ouverture du vote doit être postérieure ou égale à la clôture des candidatures.',
      'INVALID_SCHEDULE',
    );
  }
  if (!(opensAt < closesAt)) {
    throw AppError.badRequest(
      'La clôture du scrutin doit être postérieure à son ouverture.',
      'INVALID_SCHEDULE',
    );
  }
  return true;
}

/**
 * Le vote n'est possible que si le scrutin est explicitement ouvert ET dans
 * sa fenêtre temporelle. Le statut seul ou l'heure seule ne suffit pas.
 */
export function assertVotingWindow(election, now = new Date()) {
  const opensAt = new Date(election.opensAt);
  const closesAt = new Date(election.closesAt);
  const inWindow = now.getTime() >= opensAt.getTime() && now.getTime() < closesAt.getTime();
  if (election.status !== 'VOTING_OPEN' || !inWindow) {
    throw AppError.conflict(
      'Le scrutin n’est pas ouvert ou est déjà clos.',
      'ELECTION_CLOSED',
    );
  }
  return true;
}

/**
 * La période de dépôt des candidatures exige le statut CANDIDACIES_OPEN et
 * une date courante dans [candidacyOpensAt, candidacyClosesAt).
 */
export function assertCandidacyWindow(election, now = new Date()) {
  const opensAt = new Date(election.candidacyOpensAt);
  const closesAt = new Date(election.candidacyClosesAt);
  const inWindow = now.getTime() >= opensAt.getTime() && now.getTime() < closesAt.getTime();
  if (election.status !== 'CANDIDACIES_OPEN' || !inWindow) {
    throw AppError.conflict(
      'Les candidatures ne sont pas ouvertes ou sont déjà closes.',
      'CANDIDACY_CLOSED',
    );
  }
  return true;
}

/**
 * Évalue l'éligibilité d'un membre selon des règles déclaratives :
 *   - `minJoinedYear` : année d'inscription minimale (joinedYear >= valeur) ;
 *   - `maxJoinedYear` : année d'inscription maximale (ancienneté : joinedYear <= valeur) ;
 *   - `minLevel`      : niveau d'études minimal (ELEMENTAIRE, TERMINALE, LICENCE_3, ...) ;
 *   - `contributionRequired` : cotisation à jour pour l'exercice du scrutin.
 * Retourne `{ eligible, reasons }` sans lever d'exception.
 */
export function evaluateEligibility(member, rules = null, { hasValidContribution = false } = {}) {
  if (!member) return { eligible: false, reasons: ['MEMBER_NOT_FOUND'] };
  const reasons = [];
  if (member.status !== 'ACTIVE') reasons.push('MEMBERSHIP_NOT_ACTIVE');

  if (rules && typeof rules === 'object') {
    if (Number.isInteger(rules.minJoinedYear) && member.joinedYear < rules.minJoinedYear) {
      reasons.push('JOINED_YEAR_BELOW_MIN');
    }
    if (Number.isInteger(rules.maxJoinedYear) && member.joinedYear > rules.maxJoinedYear) {
      reasons.push('JOINED_YEAR_ABOVE_MAX');
    }
    if (rules.minLevel) {
      const required = STUDY_LEVEL_ORDER[rules.minLevel] ?? 0;
      const actual = STUDY_LEVEL_ORDER[member.level] ?? -1;
      if (actual < required) reasons.push('STUDY_LEVEL_TOO_LOW');
    }
    if (rules.contributionRequired === true && !hasValidContribution) {
      reasons.push('CONTRIBUTION_NOT_UP_TO_DATE');
    }
  }

  return { eligible: reasons.length === 0, reasons };
}

function invalidChoice(message) {
  return AppError.unprocessable(message, 'INVALID_CHOICE');
}

function candidateCap(position, election) {
  const positionCap = Number.isInteger(position?.maxChoices) && position.maxChoices > 0
    ? position.maxChoices
    : null;
  if (positionCap !== null) return positionCap;
  const electionCap = Number.isInteger(election?.maxChoicesPerPosition) && election.maxChoicesPerPosition > 0
    ? election.maxChoicesPerPosition
    : 1;
  return electionCap;
}

/**
 * Valide les choix saisis et retourne les lignes de bulletin à insérer.
 * Règles :
 *   - un poste n'apparaît qu'une fois ;
 *   - chaque candidat doit être VALIDATED, non retiré, et rattaché au poste ;
 *   - pas de doublon de candidat, plafond par poste respecté (maxChoices) ;
 *   - bulletin vide autorisé seulement si allowBlankVote ;
 *   - si allowPartialVote est faux, tous les postes ayant des candidats validés
 *     doivent être renseignés (sauf vote blanc autorisé).
 */
export function validateChoices(election, positions, candidates, choices) {
  if (!Array.isArray(choices)) throw invalidChoice('Les choix doivent être une liste.');

  const activePositions = (positions ?? []).filter((position) => position.isActive !== false);
  const positionById = new Map(activePositions.map((position) => [position.id, position]));

  const validCandidatesByPosition = new Map();
  for (const candidate of candidates ?? []) {
    if (candidate.status !== 'VALIDATED' || candidate.withdrawnAt) continue;
    if (!validCandidatesByPosition.has(candidate.positionId)) {
      validCandidatesByPosition.set(candidate.positionId, new Set());
    }
    validCandidatesByPosition.get(candidate.positionId).add(candidate.id);
  }

  const isBlank = choices.length === 0;
  if (isBlank && !election.allowBlankVote) {
    throw invalidChoice('Le vote blanc n’est pas autorisé pour cette élection.');
  }

  const seenPositions = new Set();
  const lines = [];

  for (const choice of choices) {
    if (!choice || typeof choice.positionId !== 'string') {
      throw invalidChoice('Poste de vote invalide.');
    }
    if (seenPositions.has(choice.positionId)) {
      throw invalidChoice('Un poste ne peut apparaître qu’une seule fois dans le bulletin.');
    }
    seenPositions.add(choice.positionId);

    const position = positionById.get(choice.positionId);
    if (!position) {
      throw invalidChoice('Le poste sélectionné n’appartient pas à cette élection.');
    }

    const candidateIds = Array.isArray(choice.candidateIds) ? choice.candidateIds : [];
    const validIds = validCandidatesByPosition.get(position.id) ?? new Set();

    if (candidateIds.length === 0) {
      if (!election.allowBlankVote) {
        throw invalidChoice('Sélectionnez au moins un candidat pour chaque poste renseigné.');
      }
      continue; // bulletin blanc pour ce poste : aucune ligne
    }

    const uniqueIds = new Set(candidateIds);
    if (uniqueIds.size !== candidateIds.length) {
      throw invalidChoice('Un candidat ne peut être sélectionné qu’une seule fois pour un poste.');
    }

    const cap = candidateCap(position, election);
    if (candidateIds.length > cap) {
      throw invalidChoice(
        `Vous ne pouvez pas sélectionner plus de ${cap} candidat(s) pour le poste « ${position.title ?? ''} ».`,
      );
    }

    candidateIds.forEach((candidateId, index) => {
      if (!validIds.has(candidateId)) {
        throw invalidChoice('Le candidat sélectionné n’est pas validé pour ce poste.');
      }
      lines.push({ positionId: position.id, candidateId, rank: index + 1 });
    });
  }

  if (!election.allowPartialVote && !(isBlank && election.allowBlankVote)) {
    for (const position of activePositions) {
      const validIds = validCandidatesByPosition.get(position.id);
      if (validIds && validIds.size > 0 && !seenPositions.has(position.id)) {
        throw invalidChoice('Vous devez voter pour tous les postes disposant de candidats validés.');
      }
    }
  }

  return lines;
}

/**
 * Décompte déterministe à partir des lignes de bulletins (déjà anonymisées).
 * Pour chaque poste actif disposant de candidats validés :
 *   - votes par candidat, pourcentage sur les suffrages exprimés du poste ;
 *   - classement stable (votes décroissants puis identifiant du candidat) ;
 *   - élus = premiers rangs jusqu'au nombre de sièges, avec au moins 1 voix.
 */
export function computeTally({ positions = [], candidates = [], ballotLines = [] } = {}) {
  const validCandidates = (candidates ?? []).filter(
    (candidate) => candidate.status === 'VALIDATED' && !candidate.withdrawnAt,
  );
  const activePositions = (positions ?? [])
    .filter((position) => position.isActive !== false)
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.id).localeCompare(String(b.id)));

  const rows = [];

  for (const position of activePositions) {
    const positionCandidates = validCandidates.filter(
      (candidate) => candidate.positionId === position.id,
    );
    if (positionCandidates.length === 0) continue;

    const allowedIds = new Set(positionCandidates.map((candidate) => candidate.id));
    const counts = new Map(positionCandidates.map((candidate) => [candidate.id, 0]));

    for (const line of ballotLines ?? []) {
      if (line.positionId !== position.id) continue;
      if (!allowedIds.has(line.candidateId)) continue;
      counts.set(line.candidateId, (counts.get(line.candidateId) ?? 0) + 1);
    }

    const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
    const seats = Math.max(1, Number(position.seats) || 1);

    const ranked = positionCandidates
      .map((candidate) => ({ candidate, votes: counts.get(candidate.id) ?? 0 }))
      .sort(
        (a, b) =>
          b.votes - a.votes || String(a.candidate.id).localeCompare(String(b.candidate.id)),
      );

    ranked.forEach((entry, index) => {
      const rank = index + 1;
      const percentage = total > 0 ? Math.round((entry.votes / total) * 10_000) / 100 : 0;
      rows.push({
        positionId: position.id,
        candidateId: entry.candidate.id,
        listId: entry.candidate.listId ?? null,
        votes: entry.votes,
        percentage,
        rank,
        isElected: entry.votes > 0 && rank <= seats,
      });
    });
  }

  return rows;
}

/** Taux de participation (pourcentage arrondi à 2 décimales), borné à 0 sans électeur. */
export function computeParticipationRate(votesCast, eligibleCount) {
  const eligible = Number(eligibleCount) || 0;
  const cast = Number(votesCast) || 0;
  if (eligible <= 0) return 0;
  return Math.round((cast / eligible) * 10_000) / 100;
}

/**
 * Arrondit un horodatage au début d'un créneau (15 minutes par défaut).
 *
 * Les tables `vote_participations`, `voting_tokens` et `ballots` sont écrites
 * avec le même horodatage arrondi : un observateur de la base ne peut pas
 * relier une ligne de jeton à un bulletin précis par égalité temporelle à la
 * milliseconde. L'anonymat résiduel dépend du nombre de votants par créneau
 * (limite assumée dans SECURITE-SCRUTIN.md §5.1).
 */
export function roundToTimeSlot(date, slotMinutes = 15, anchor = null) {
  const slotMs = Math.max(1, Math.floor(slotMinutes)) * 60_000;
  const time = date instanceof Date ? date.getTime() : new Date(date).getTime();
  const origin = anchor ? new Date(anchor).getTime() : 0;
  return new Date(origin + Math.floor((time - origin) / slotMs) * slotMs);
}

/**
 * Code de vérification : 16 caractères hexadécimaux, avec ou sans tirets,
 * insensible à la casse. Retourne le format canonique XXXX-XXXX-XXXX-XXXX
 * ou `null` si le code est malformé.
 */
export function normalizeReceiptCode(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!/^[0-9a-fA-F\s-]+$/.test(trimmed)) return null;
  const compact = trimmed.replace(/[\s-]/g, '').toUpperCase();
  if (!/^[0-9A-F]{16}$/.test(compact)) return null;
  return compact.match(/.{1,4}/g).join('-');
}

/**
 * Analyse un CSV simple de numéros de membre :
 *   - première ligne d'en-tête (`memberNumber`, `matricule`, ...) ignorée ;
 *   - commentaires `#` et lignes vides ignorés ;
 *   - deuxième colonne facultative = note d'éligibilité.
 */
export function parseVoterCsv(csv) {
  if (typeof csv !== 'string') return [];
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  const entries = [];

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index].trim();
    if (!raw || raw.startsWith('#')) continue;

    const parts = raw.split(',').map((part) => part.trim());
    const first = parts[0] ?? '';

    if (index === 0 && /^(membernumber|matricule|numero|num[eé]ro)$/i.test(first)) {
      continue;
    }

    entries.push({
      line: index + 1,
      memberNumber: first,
      note: parts.slice(1).filter(Boolean).join(', ').slice(0, 255) || undefined,
    });
  }

  return entries;
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

const LEVEL_LABELS = {
  ELEMENTAIRE: 'Élémentaire',
  SIXIEME: '6ème',
  CINQUIEME: '5ème',
  QUATRIEME: '4ème',
  TROISIEME: '3ème',
  SECONDE: 'Seconde (2nde)',
  PREMIERE: 'Première (1ère)',
  TERMINALE: 'Terminale',
  LICENCE_1: 'Licence 1 (L1)',
  LICENCE_2: 'Licence 2 (L2)',
  LICENCE_3: 'Licence 3 (L3)',
  MASTER_1: 'Master 1 (M1)',
  MASTER_2: 'Master 2 (M2)',
  DOCTORAT_1: 'Doctorat 1 (D1)',
  DOCTORAT_2: 'Doctorat 2 (D2)',
  DOCTORAT_3: 'Doctorat 3 (D3)',
  AUTRES_PARCOURS: 'Autres parcours',
};

const MEMBERSHIP = {
  PENDING: { label: 'En attente de validation', badge: 'badge-warning' },
  ACTIVE: { label: 'Adhésion active', badge: 'badge-brand' },
  SUSPENDED: { label: 'Adhésion suspendue', badge: 'badge-danger' },
  REJECTED: { label: 'Adhésion refusée', badge: 'badge-danger' },
  EXPIRED: { label: 'Adhésion expirée', badge: 'badge-warning' },
  REVOKED: { label: 'Adhésion révoquée', badge: 'badge-danger' },
  ARCHIVED: { label: 'Adhésion archivée', badge: 'badge-neutral' },
};

const QUICK_LINKS = [
  {
    to: '/ma-carte',
    icon: 'id-card',
    title: 'Ma carte de membre',
    text: 'Carte numérique, PDF et renouvellement.',
  },
  {
    to: '/actualites',
    icon: 'megaphone',
    title: 'Actualités',
    text: 'Communiqués du bureau et vie universitaire.',
  },
  {
    to: '/elections',
    icon: 'ballot',
    title: 'Élections',
    text: 'Scrutins en cours et candidatures.',
  },
  {
    to: '/cotisations',
    icon: 'wallet',
    title: 'Mes cotisations',
    text: 'Paiements et reçus de l’année.',
  },
  {
    to: '/documents',
    icon: 'book-open',
    title: 'Bibliothèque',
    text: 'Statuts, procès-verbaux et rapports.',
  },
];

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(value));
}

function formatDateTime(value) {
  if (!value) return 'Première connexion';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(
    new Date(value),
  );
}

export function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  const member = user.member;
  const firstName = member?.firstName ?? user.email.split('@')[0];
  const membership = MEMBERSHIP[member?.status] ?? null;
  const initials = member
    ? `${member.firstName?.[0] ?? ''}${member.lastName?.[0] ?? ''}`.toUpperCase()
    : user.email?.[0]?.toUpperCase() ?? '?';

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
      navigate('/', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
      {/* ------------------------------------------------------------ En-tête */}
      <header className="section-dark relative overflow-hidden rounded-[2.25rem] bg-brand-950 p-7 text-white shadow-lift sm:p-10">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-gold-400/20 blur-[90px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-brand-500/25 blur-[100px]"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-8">
          <div className="max-w-2xl">
            <p className="eyebrow-light">Espace personnel</p>
            <h1 className="mt-4 font-display text-4xl leading-[1.05] font-semibold text-white sm:text-5xl">
              Bonjour, <span className="italic text-gold-400">{firstName}</span>.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-brand-100/85">
              Retrouvez ici l’état de votre dossier, vos accès et les démarches utiles au quotidien.
            </p>
            {member && (
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-brand-100">
                  <Icon name="id-card" className="h-3.5 w-3.5 text-gold-400" />
                  N° {member.memberNumber}
                </span>
                {membership && (
                  <span className={`badge ${membership.badge}`}>
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                    {membership.label}
                  </span>
                )}
              </div>
            )}
          </div>

          <div
            aria-hidden="true"
            className="hidden flex-col items-center gap-2.5 rounded-[1.75rem] border border-white/15 bg-white/[0.06] px-6 py-5 text-center backdrop-blur-sm sm:flex"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 font-display text-2xl font-bold text-brand-950 ring-4 ring-white/10">
              {initials}
            </span>
            <span className="text-[10px] font-bold tracking-[0.18em] text-gold-300 uppercase">
              Membre du REEM
            </span>
          </div>
        </div>
      </header>

      {user.mustChangePassword && (
        <div className="alert alert-warning mt-8" role="status">
          <Icon name="key" className="mt-0.5 h-5 w-5 flex-none" />
          <div>
            <p className="font-semibold">Votre mot de passe doit être changé.</p>
            <p className="mt-1">
              Pour la sécurité de votre compte, définissez un mot de passe personnel dès maintenant.{' '}
              <Link to="/parametres" className="link">
                Changer mon mot de passe
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-6">
          {/* --------------------------------------------------------- Adhésion */}
          <section className="card overflow-hidden" aria-labelledby="adhesion-titre">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 id="adhesion-titre" className="font-display text-2xl font-semibold text-brand-950">
                  Mon adhésion
                </h2>
                <p className="mt-1.5 text-sm text-ink-600">
                  Dossier suivi par le secrétariat général du REEM.
                </p>
              </div>
              {membership && (
                <span className={`badge ${membership.badge}`}>
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                  {membership.label}
                </span>
              )}
            </div>

            {member ? (
              <>
                <dl className="mt-7 grid gap-x-6 gap-y-5 sm:grid-cols-2">
                  <div className="rounded-2xl bg-sand-50 px-4 py-3.5">
                    <dt className="text-[11px] font-bold tracking-[0.12em] text-ink-600 uppercase">
                      Numéro de membre
                    </dt>
                    <dd className="mt-1 font-mono text-base font-semibold tracking-wide text-brand-950">
                      {member.memberNumber}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-sand-50 px-4 py-3.5">
                    <dt className="text-[11px] font-bold tracking-[0.12em] text-ink-600 uppercase">
                      Nom complet
                    </dt>
                    <dd className="mt-1 text-base text-ink-900">
                      {member.firstName} {member.lastName}
                    </dd>
                  </div>
                  <div className="sm:px-1">
                    <dt className="text-xs font-semibold text-ink-600">Niveau d’études</dt>
                    <dd className="mt-1 text-base text-ink-900">
                      {LEVEL_LABELS[member.level] ?? member.level}
                    </dd>
                  </div>
                  <div className="sm:px-1">
                    <dt className="text-xs font-semibold text-ink-600">Établissement</dt>
                    <dd className="mt-1 text-base text-ink-900">
                      {member.institution || 'Non renseigné'}
                    </dd>
                  </div>
                  <div className="sm:px-1">
                    <dt className="text-xs font-semibold text-ink-600">Année d’inscription</dt>
                    <dd className="mt-1 text-base text-ink-900">{member.joinedYear}</dd>
                  </div>
                  <div className="sm:px-1">
                    <dt className="text-xs font-semibold text-ink-600">Validation</dt>
                    <dd className="mt-1 text-base text-ink-900">
                      {member.validatedAt ? formatDate(member.validatedAt) : 'En cours d’examen'}
                    </dd>
                  </div>
                </dl>

                {member.status === 'PENDING' && (
                  <p className="mt-6 rounded-2xl border border-gold-600/25 bg-gold-200/40 p-4 text-sm leading-relaxed text-ink-800">
                    Votre dossier a bien été enregistré. Le secrétariat général vérifie les
                    informations avant de valider l’adhésion. Vous serez informé de la décision.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-6 rounded-2xl bg-sand-50 p-4 text-sm leading-relaxed text-ink-700">
                Ce compte possède des responsabilités d’administration mais n’est associé à aucun
                dossier de membre.
              </p>
            )}
          </section>

          {(user.permissions?.includes('members:read') || user.permissions?.includes('cards:read')) && (
            <section
              className="card-interactive group flex flex-wrap items-center justify-between gap-4"
              aria-label="Administration des adhésions"
            >
              <div className="flex items-center gap-4">
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-brand-950 text-gold-300 transition-colors group-hover:bg-gold-400 group-hover:text-brand-950">
                  <Icon name="users" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold text-brand-950">
                    Administration des adhésions
                  </h2>
                  <p className="mt-0.5 text-sm text-ink-600">
                    Demandes d’adhésion, cartes de membre et renouvellements.
                  </p>
                </div>
              </div>
              <Link to="/admin/adhesions" className="btn-primary flex-none px-5 py-2.5">
                Gérer
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
            </section>
          )}

          {user.permissions?.includes('users:manage') && (
            <section
              className="card-interactive group flex flex-wrap items-center justify-between gap-4"
              aria-label="Gestion des utilisateurs"
            >
              <div className="flex items-center gap-4">
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-brand-950 text-gold-300 transition-colors group-hover:bg-gold-400 group-hover:text-brand-950">
                  <Icon name="lock" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold text-brand-950">
                    Gestion des utilisateurs
                  </h2>
                  <p className="mt-0.5 text-sm text-ink-600">
                    Comptes, rôles, blocage et mots de passe.
                  </p>
                </div>
              </div>
              <Link to="/admin/utilisateurs" className="btn-primary flex-none px-5 py-2.5">
                Gérer
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
            </section>
          )}

          {/* ------------------------------------------------------ Accès rapides */}
          <section aria-labelledby="acces-titre">
            <h2 id="acces-titre" className="font-display text-2xl font-semibold text-brand-950">
              Accès rapides
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {QUICK_LINKS.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="group flex gap-4 rounded-[1.5rem] border border-sand-200/90 bg-white p-5 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:border-gold-500/60 hover:shadow-lift"
                >
                  <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-sand-100 text-brand-900 transition-colors group-hover:bg-brand-950 group-hover:text-gold-300">
                    <Icon name={link.icon} className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="flex items-center gap-2 font-display text-lg leading-snug font-semibold text-brand-950">
                      {link.title}
                      <Icon
                        name="arrow-right"
                        className="h-4 w-4 text-gold-600 transition-transform group-hover:translate-x-0.5"
                      />
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-ink-600">
                      {link.text}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>

        {/* ------------------------------------------------------------ Colonne */}
        <div className="space-y-6">
          <section className="card" aria-labelledby="compte-titre">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-brand-950 font-display text-base font-bold text-gold-300"
              >
                {initials}
              </span>
              <h2 id="compte-titre" className="font-display text-2xl font-semibold text-brand-950">
                Mon compte
              </h2>
            </div>
            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="text-xs font-semibold text-ink-600">Adresse électronique</dt>
                <dd className="mt-1 break-words font-medium text-ink-900">{user.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-ink-600">Dernière connexion</dt>
                <dd className="mt-1 text-ink-900">{formatDateTime(user.lastLoginAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-ink-600">Rôles</dt>
                <dd className="mt-2 flex flex-wrap gap-2">
                  {user.roles.map((role) => (
                    <span key={role.key} className="badge badge-neutral">
                      {role.label}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
            <Link to="/parametres" className="btn-secondary mt-6 w-full">
              <Icon name="lock" className="h-4 w-4" />
              Paramètres du compte
            </Link>
          </section>

          <section
            className="section-dark relative overflow-hidden rounded-3xl bg-brand-950 p-6 text-brand-50 shadow-lift"
            aria-labelledby="securite-titre"
          >
            <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-60" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full bg-gold-400/20 blur-3xl"
            />
            <div className="relative">
              <h2 id="securite-titre" className="font-display text-2xl font-semibold text-white">
                Session sécurisée
              </h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-brand-100/90">
                <li className="flex items-start gap-2.5">
                  <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
                  Cookies httpOnly : aucun jeton lisible par le navigateur.
                </li>
                <li className="flex items-start gap-2.5">
                  <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
                  Renouvellement automatique de la session, sans stockage local.
                </li>
                <li className="flex items-start gap-2.5">
                  <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
                  Journalisation des connexions et des opérations sensibles.
                </li>
              </ul>
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                className="btn-outline-light mt-6 w-full"
              >
                <Icon name="logout" className="h-4 w-4" />
                {signingOut ? 'Déconnexion…' : 'Se déconnecter'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

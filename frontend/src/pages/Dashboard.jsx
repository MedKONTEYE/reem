import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

const LEVEL_LABELS = {
  LYCEE: 'Lycée',
  BTS: 'BTS',
  LICENCE: 'Licence',
  MASTER: 'Master',
  DOCTORAT: 'Doctorat',
  AUTRE: 'Autre parcours',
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
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
      <header className="max-w-3xl">
        <p className="eyebrow">Espace personnel</p>
        <h1 className="mt-3 font-display text-4xl text-brand-950 sm:text-5xl">
          Bonjour, {firstName}.
        </h1>
        <p className="prose-reem mt-4">
          Retrouvez ici l’état de votre dossier, vos accès et les démarches utiles au quotidien.
        </p>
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

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-6">
          {/* --------------------------------------------------------- Adhésion */}
          <section className="card" aria-labelledby="adhesion-titre">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 id="adhesion-titre" className="font-display text-2xl text-brand-950">
                  Mon adhésion
                </h2>
                <p className="mt-1 text-sm text-ink-600">
                  Dossier suivi par le secrétariat général du REEM.
                </p>
              </div>
              {membership && (
                <span className={`badge ${membership.badge}`}>
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-current"
                  />
                  {membership.label}
                </span>
              )}
            </div>

            {member ? (
              <>
                <dl className="mt-6 grid gap-5 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm font-medium text-ink-600">Numéro de membre</dt>
                    <dd className="mt-1 font-mono text-base font-semibold tracking-wide text-ink-900">
                      {member.memberNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-ink-600">Nom complet</dt>
                    <dd className="mt-1 text-base text-ink-900">
                      {member.firstName} {member.lastName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-ink-600">Niveau d’études</dt>
                    <dd className="mt-1 text-base text-ink-900">
                      {LEVEL_LABELS[member.level] ?? member.level}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-ink-600">Établissement</dt>
                    <dd className="mt-1 text-base text-ink-900">
                      {member.institution || 'Non renseigné'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-ink-600">Année d’inscription</dt>
                    <dd className="mt-1 text-base text-ink-900">{member.joinedYear}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-ink-600">Validation</dt>
                    <dd className="mt-1 text-base text-ink-900">
                      {member.validatedAt ? formatDate(member.validatedAt) : 'En cours d’examen'}
                    </dd>
                  </div>
                </dl>

                {member.status === 'PENDING' && (
                  <p className="mt-6 rounded-2xl bg-sand-50 p-4 text-sm leading-relaxed text-ink-700">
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
            <section className="card-interactive group flex items-center justify-between gap-4" aria-label="Administration des adhésions">
              <div className="flex items-center gap-4">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand-100 text-brand-900">
                  <Icon name="users" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-ink-900">Administration des adhésions</h2>
                  <p className="mt-0.5 text-sm text-ink-600">
                    Demandes d’adhésion, cartes de membre et renouvellements.
                  </p>
                </div>
              </div>
              <Link to="/admin/adhesions" className="btn-primary flex-none">
                Gérer
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
            </section>
          )}

          {user.permissions?.includes('users:manage') && (
            <section className="card-interactive group flex items-center justify-between gap-4" aria-label="Gestion des utilisateurs">
              <div className="flex items-center gap-4">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand-100 text-brand-900">
                  <Icon name="lock" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-ink-900">Gestion des utilisateurs</h2>
                  <p className="mt-0.5 text-sm text-ink-600">
                    Comptes, rôles, blocage et mots de passe.
                  </p>
                </div>
              </div>
              <Link to="/admin/utilisateurs" className="btn-primary flex-none">
                Gérer
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
            </section>
          )}

          {/* ------------------------------------------------------ Accès rapides */}
          <section aria-labelledby="acces-titre">
            <h2 id="acces-titre" className="font-display text-2xl text-brand-950">
              Accès rapides
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {QUICK_LINKS.map((link) => (
                <Link key={link.to} to={link.to} className="card-interactive group flex gap-4 p-5">
                  <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand-100 text-brand-900">
                    <Icon name={link.icon} className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="flex items-center gap-1.5 text-base font-semibold text-ink-900">
                      {link.title}
                      <Icon
                        name="arrow-right"
                        className="h-4 w-4 text-brand-700 transition-transform group-hover:translate-x-0.5"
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
            <h2 id="compte-titre" className="font-display text-2xl text-brand-950">
              Mon compte
            </h2>
            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="font-medium text-ink-600">Adresse électronique</dt>
                <dd className="mt-0.5 break-words text-ink-900">{user.email}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink-600">Dernière connexion</dt>
                <dd className="mt-0.5 text-ink-900">{formatDateTime(user.lastLoginAt)}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink-600">Rôles</dt>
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

          <section className="rounded-3xl bg-brand-950 p-6 text-brand-50" aria-labelledby="securite-titre">
            <h2 id="securite-titre" className="font-display text-2xl text-white">
              Session sécurisée
            </h2>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-brand-100">
              <li className="flex items-start gap-2">
                <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
                Cookies httpOnly : aucun jeton lisible par le navigateur.
              </li>
              <li className="flex items-start gap-2">
                <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
                Renouvellement automatique de la session, sans stockage local.
              </li>
              <li className="flex items-start gap-2">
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
          </section>
        </div>
      </div>
    </div>
  );
}

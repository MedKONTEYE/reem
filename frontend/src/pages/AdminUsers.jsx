import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { Icon } from '../components/Icon.jsx';
import { PasswordField } from '../components/FormField.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';

const ROLE_OPTIONS = [
  { key: 'SUPER_ADMIN', label: 'Super administrateur' },
  { key: 'PRESIDENT', label: 'Président' },
  { key: 'SECRETAIRE_GENERAL', label: 'Secrétaire général' },
  { key: 'TRESORIER', label: 'Trésorier' },
  { key: 'ADMINISTRATEUR', label: 'Administrateur' },
  { key: 'COMMISSION_ELECTORALE', label: 'Commission électorale' },
  { key: 'CANDIDAT', label: 'Candidat' },
  { key: 'MEMBRE', label: 'Membre' },
];

const STATUS_META = {
  ACTIVE: { label: 'Actif', badge: 'badge-brand' },
  SUSPENDED: { label: 'Bloqué', badge: 'badge-danger' },
  DISABLED: { label: 'Désactivé', badge: 'badge-neutral' },
  PENDING: { label: 'En attente', badge: 'badge-warning' },
};

const LEVELS = [
  { value: 'LYCEE', label: 'Lycée' },
  { value: 'BTS', label: 'BTS' },
  { value: 'LICENCE', label: 'Licence' },
  { value: 'MASTER', label: 'Master' },
  { value: 'DOCTORAT', label: 'Doctorat' },
  { value: 'AUTRE', label: 'Autre parcours' },
];

const CURRENT_YEAR = new Date().getFullYear();

function formatDateTime(value) {
  if (!value) return 'Jamais connecté';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function RoleCheckboxes({ idPrefix, selected, onChange, disabled = false }) {
  function toggle(key, checked) {
    const next = checked ? [...selected, key] : selected.filter((item) => item !== key);
    onChange(next);
  }

  return (
    <fieldset disabled={disabled}>
      <legend className="field-label">Rôles</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {ROLE_OPTIONS.map((role) => (
          <label
            key={role.key}
            htmlFor={`${idPrefix}-${role.key}`}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-sand-200 bg-sand-50 px-4 py-2.5 text-sm font-medium text-ink-900 has-[:checked]:border-brand-700/40 has-[:checked]:bg-brand-50"
          >
            <input
              id={`${idPrefix}-${role.key}`}
              type="checkbox"
              className="h-5 w-5 flex-none accent-brand-700"
              checked={selected.includes(role.key)}
              onChange={(event) => toggle(role.key, event.target.checked)}
            />
            {role.label}
            <span className="ml-auto font-mono text-xs text-ink-600">{role.key}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AdminUsers() {
  const { user } = useAuth();
  const canManage = user?.permissions?.includes('users:manage') ?? false;

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    email: '',
    password: '',
    roles: ['MEMBRE'],
    createMember: false,
    member: {
      firstName: '',
      lastName: '',
      phone: '',
      level: '',
      institution: '',
      fieldOfStudy: '',
      joinedYear: String(CURRENT_YEAR),
    },
  });

  const [editing, setEditing] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [resetForm, setResetForm] = useState({ newPassword: '', confirmPassword: '' });
  const [deleteFor, setDeleteFor] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      if (search) params.set('search', search);
      const { data } = await api.get(`/users?${params.toString()}`);
      setUsers(data.data);
      setTotalPages(data.meta?.totalPages ?? 1);
    } catch (requestError) {
      setError(requestError.message);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    if (canManage) load();
  }, [canManage, load]);

  async function runAction(action, successMessage, after) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await action();
      setSuccess(successMessage);
      if (after) await after();
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!user) return null;

  if (!canManage) {
    return <Navigate to="/tableau-de-bord" replace />;
  }

  const isSelf = (target) => target?.id === user.id;

  function openEdit(target) {
    setEditing({
      id: target.id,
      email: target.email,
      status: target.status,
      roles: target.roles.map((role) => role.key),
    });
    setResetFor(null);
    setDeleteFor(null);
    setError(null);
  }

  function validatePasswordFields(passwordValue, confirmValue) {
    if (passwordValue.length < 12) return 'Le mot de passe doit contenir au moins 12 caractères.';
    if (!/[a-z]/.test(passwordValue) || !/[A-Z]/.test(passwordValue) || !/[0-9]/.test(passwordValue)) {
      return 'Ajoutez une majuscule, une minuscule et un chiffre.';
    }
    if (confirmValue !== undefined && confirmValue !== passwordValue) {
      return 'Les deux mots de passe ne correspondent pas.';
    }
    return null;
  }

  async function handleCreate(event) {
    event.preventDefault();
    setError(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.email.trim())) {
      setError('Indiquez une adresse électronique valide.');
      return;
    }
    const passwordProblem = validatePasswordFields(createForm.password);
    if (passwordProblem) {
      setError(passwordProblem);
      return;
    }
    if (createForm.roles.length === 0) {
      setError('Sélectionnez au moins un rôle.');
      return;
    }
    if (createForm.createMember) {
      const member = createForm.member;
      if (member.firstName.trim().length < 2 || member.lastName.trim().length < 2) {
        setError('Indiquez le prénom et le nom du membre (2 caractères minimum).');
        return;
      }
      if (!/^\+?[0-9 ()-]{9,20}$/.test(member.phone.trim())) {
        setError('Indiquez un numéro de téléphone valide pour le membre.');
        return;
      }
      if (!member.level) {
        setError('Sélectionnez le niveau d’études du membre.');
        return;
      }
    }

    await runAction(
      () =>
        api.post('/users', {
          email: createForm.email.trim(),
          password: createForm.password,
          roles: createForm.roles,
          createMember: createForm.createMember,
          member: createForm.createMember
            ? {
                firstName: createForm.member.firstName.trim(),
                lastName: createForm.member.lastName.trim(),
                phone: createForm.member.phone.trim(),
                level: createForm.member.level,
                institution: createForm.member.institution.trim() || undefined,
                fieldOfStudy: createForm.member.fieldOfStudy.trim() || undefined,
                joinedYear: Number.parseInt(createForm.member.joinedYear, 10) || CURRENT_YEAR,
              }
            : undefined,
        }),
      'Utilisateur créé. Il devra changer son mot de passe à la première connexion.',
      async () => {
        setShowCreate(false);
        setCreateForm({
          email: '',
          password: '',
          roles: ['MEMBRE'],
          createMember: false,
          member: { firstName: '', lastName: '', phone: '', level: '', institution: '', fieldOfStudy: '', joinedYear: String(CURRENT_YEAR) },
        });
      },
    );
  }

  async function handleSaveEdit(event) {
    event.preventDefault();
    if (!editing) return;
    if (editing.roles.length === 0) {
      setError('Sélectionnez au moins un rôle.');
      return;
    }
    await runAction(
      () =>
        api.patch(`/users/${editing.id}`, {
          email: editing.email.trim(),
          status: editing.status,
          roles: editing.roles,
        }),
      'Utilisateur mis à jour.',
      async () => setEditing(null),
    );
  }

  async function handleResetPassword(event) {
    event.preventDefault();
    if (!resetFor) return;
    const problem = validatePasswordFields(resetForm.newPassword, resetForm.confirmPassword);
    if (problem) {
      setError(problem);
      return;
    }
    await runAction(
      () => api.post(`/users/${resetFor.id}/password`, { newPassword: resetForm.newPassword }),
      'Mot de passe réinitialisé. L’utilisateur devra le changer à sa prochaine connexion.',
      async () => {
        setResetFor(null);
        setResetForm({ newPassword: '', confirmPassword: '' });
      },
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="eyebrow">Administration</p>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mt-3 font-display text-4xl text-brand-950 sm:text-5xl">Gestion des utilisateurs</h1>
          <p className="prose-reem mt-4">
            Créez des comptes, modifiez les rôles et statuts, bloquez ou débloquez des membres,
            réinitialisez les mots de passe et supprimez les comptes devenus inutiles.
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          aria-expanded={showCreate}
          onClick={() => setShowCreate((value) => !value)}
        >
          <Icon name="user" className="h-4 w-4" />
          Nouvel utilisateur
        </button>
      </div>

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

      {/* ------------------------------------------------------------- Création */}
      {showCreate && (
        <section className="card mt-8" aria-labelledby="creation-titre">
          <h2 id="creation-titre" className="font-display text-2xl text-brand-950">
            Créer un utilisateur
          </h2>
          <form className="mt-5 space-y-5" onSubmit={handleCreate} noValidate>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="nouvel-email" className="field-label">
                  Adresse électronique
                </label>
                <input
                  id="nouvel-email"
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  spellCheck="false"
                  required
                  className="field-input"
                  value={createForm.email}
                  onChange={(event) => setCreateForm((current) => ({ ...current, email: event.target.value }))}
                  placeholder="prenom.nom@exemple.sn"
                />
              </div>
              <PasswordField
                id="nouveau-mot-de-passe"
                label="Mot de passe initial"
                autoComplete="new-password"
                hint="12 caractères minimum, avec majuscule, minuscule et chiffre. L’utilisateur devra le changer à sa première connexion."
                value={createForm.password}
                onChange={(event) => setCreateForm((current) => ({ ...current, password: event.target.value }))}
              />
            </div>

            <RoleCheckboxes
              idPrefix="creation-role"
              selected={createForm.roles}
              onChange={(roles) => setCreateForm((current) => ({ ...current, roles }))}
            />

            <div>
              <label htmlFor="creation-dossier" className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-sand-200 bg-sand-50 px-4 py-2.5 text-sm font-medium text-ink-900 has-[:checked]:border-brand-700/40 has-[:checked]:bg-brand-50">
                <input
                  id="creation-dossier"
                  type="checkbox"
                  className="h-5 w-5 flex-none accent-brand-700"
                  checked={createForm.createMember}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, createMember: event.target.checked }))
                  }
                />
                Créer aussi un dossier de membre (adhésion en attente de validation)
              </label>
            </div>

            {createForm.createMember && (
              <div className="grid gap-5 rounded-2xl bg-sand-50 p-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="creation-prenom" className="field-label">Prénom</label>
                  <input id="creation-prenom" className="field-input" autoComplete="given-name" value={createForm.member.firstName}
                    onChange={(event) => setCreateForm((c) => ({ ...c, member: { ...c.member, firstName: event.target.value } }))} />
                </div>
                <div>
                  <label htmlFor="creation-nom" className="field-label">Nom</label>
                  <input id="creation-nom" className="field-input" autoComplete="family-name" value={createForm.member.lastName}
                    onChange={(event) => setCreateForm((c) => ({ ...c, member: { ...c.member, lastName: event.target.value } }))} />
                </div>
                <div>
                  <label htmlFor="creation-telephone" className="field-label">Téléphone</label>
                  <input id="creation-telephone" className="field-input" inputMode="tel" autoComplete="tel" placeholder="+221 77 000 00 00" value={createForm.member.phone}
                    onChange={(event) => setCreateForm((c) => ({ ...c, member: { ...c.member, phone: event.target.value } }))} />
                </div>
                <div>
                  <label htmlFor="creation-niveau" className="field-label">Niveau d’études</label>
                  <select id="creation-niveau" className="field-input" value={createForm.member.level}
                    onChange={(event) => setCreateForm((c) => ({ ...c, member: { ...c.member, level: event.target.value } }))}>
                    <option value="">Sélectionner…</option>
                    {LEVELS.map((level) => (
                      <option key={level.value} value={level.value}>{level.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="creation-etablissement" className="field-label">Établissement (optionnel)</label>
                  <input id="creation-etablissement" className="field-input" value={createForm.member.institution}
                    onChange={(event) => setCreateForm((c) => ({ ...c, member: { ...c.member, institution: event.target.value } }))} />
                </div>
                <div>
                  <label htmlFor="creation-filiere" className="field-label">Filière (optionnel)</label>
                  <input id="creation-filiere" className="field-input" value={createForm.member.fieldOfStudy}
                    onChange={(event) => setCreateForm((c) => ({ ...c, member: { ...c.member, fieldOfStudy: event.target.value } }))} />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn-primary" disabled={busy} aria-busy={busy}>
                {busy ? 'Création…' : 'Créer l’utilisateur'}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>
                Annuler
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ---------------------------------------------------------------- Filtres */}
      <form
        className="card mt-8 flex flex-col gap-4 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setSearch(searchInput.trim());
        }}
      >
        <div className="flex-1">
          <label htmlFor="recherche-user" className="field-label">
            Rechercher (email, nom, N° de membre)
          </label>
          <input
            id="recherche-user"
            type="search"
            className="field-input"
            placeholder="Adresse électronique ou nom…"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </div>
        <div className="sm:w-52">
          <label htmlFor="statut-user" className="field-label">Statut</label>
          <select
            id="statut-user"
            className="field-input"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tous les statuts</option>
            <option value="ACTIVE">Actifs</option>
            <option value="SUSPENDED">Bloqués</option>
            <option value="PENDING">En attente</option>
            <option value="DISABLED">Désactivés</option>
          </select>
        </div>
        <button type="submit" className="btn-primary">
          <Icon name="search" className="h-4 w-4" />
          Rechercher
        </button>
      </form>

      {/* ------------------------------------------------------------------ Liste */}
      <div className="mt-6">
        {loading ? (
          <PageLoader label="Chargement des utilisateurs…" />
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-sand-200 bg-sand-50">
                  <th scope="col" className="px-5 py-3.5 font-semibold text-ink-900">Utilisateur</th>
                  <th scope="col" className="px-5 py-3.5 font-semibold text-ink-900">Statut</th>
                  <th scope="col" className="px-5 py-3.5 font-semibold text-ink-900">Rôles</th>
                  <th scope="col" className="px-5 py-3.5 font-semibold text-ink-900">Dernière connexion</th>
                  <th scope="col" className="px-5 py-3.5 font-semibold text-ink-900">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((target) => {
                  const meta = STATUS_META[target.status] ?? STATUS_META.PENDING;
                  return (
                    <tr key={target.id} className="border-b border-sand-200 last:border-0">
                      <td className="px-5 py-4">
                        <span className="block font-semibold break-all text-ink-900">{target.email}</span>
                        <span className="block text-xs text-ink-600">
                          {target.member
                            ? `${target.member.firstName} ${target.member.lastName} · ${target.member.memberNumber}`
                            : 'Aucun dossier de membre'}
                          {isSelf(target) ? ' · (votre compte)' : ''}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`badge ${meta.badge}`}>{meta.label}</span>
                        {target.mustChangePassword && (
                          <span className="mt-1 block text-xs text-ink-600">Mot de passe à changer</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className="flex flex-wrap gap-1.5">
                          {target.roles.map((role) => (
                            <span key={role.key} className="badge badge-neutral">{role.label}</span>
                          ))}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-ink-700">{formatDateTime(target.lastLoginAt)}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1">
                          <button type="button" className="btn-ghost" onClick={() => openEdit(target)}>
                            Modifier
                          </button>
                          {target.status === 'SUSPENDED' ? (
                            <button
                              type="button"
                              className="btn-ghost"
                              disabled={busy}
                              onClick={() =>
                                runAction(() => api.post(`/users/${target.id}/unblock`, {}), 'Compte débloqué.')
                              }
                            >
                              Débloquer
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn-ghost"
                              disabled={busy || isSelf(target)}
                              title={isSelf(target) ? 'Vous ne pouvez pas bloquer votre propre compte' : undefined}
                              onClick={() =>
                                runAction(() => api.post(`/users/${target.id}/block`, {}), 'Compte bloqué : toutes les sessions sont fermées.')
                              }
                            >
                              Bloquer
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => {
                              setResetFor(target);
                              setResetForm({ newPassword: '', confirmPassword: '' });
                              setEditing(null);
                              setDeleteFor(null);
                              setError(null);
                            }}
                          >
                            Mot de passe
                          </button>
                          <button
                            type="button"
                            className="btn-ghost text-red-800"
                            disabled={isSelf(target)}
                            title={isSelf(target) ? 'Vous ne pouvez pas supprimer votre propre compte' : undefined}
                            onClick={() => {
                              setDeleteFor(target);
                              setEditing(null);
                              setResetFor(null);
                              setError(null);
                            }}
                          >
                            Supprimer
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {users.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-ink-600" role="status">
                Aucun utilisateur ne correspond à ces critères.
              </p>
            )}
          </div>
        )}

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

      {/* --------------------------------------------------------------- Édition */}
      {editing && (
        <section className="card mt-8" aria-labelledby="edition-titre">
          <h2 id="edition-titre" className="font-display text-2xl text-brand-950">
            Modifier l’utilisateur
          </h2>
          {isSelf({ id: editing.id }) && (
            <p className="mt-2 text-sm text-ink-600">
              Il s’agit de votre propre compte : vous ne pouvez pas modifier vos rôles ni bloquer votre accès.
            </p>
          )}
          <form className="mt-5 space-y-5" onSubmit={handleSaveEdit} noValidate>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="edition-email" className="field-label">Adresse électronique</label>
                <input
                  id="edition-email"
                  type="email"
                  inputMode="email"
                  spellCheck="false"
                  required
                  className="field-input"
                  value={editing.email}
                  onChange={(event) => setEditing((current) => ({ ...current, email: event.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="edition-statut" className="field-label">Statut du compte</label>
                <select
                  id="edition-statut"
                  className="field-input"
                  value={editing.status}
                  disabled={isSelf({ id: editing.id }) && editing.status === 'ACTIVE'}
                  onChange={(event) => setEditing((current) => ({ ...current, status: event.target.value }))}
                >
                  <option value="ACTIVE">Actif</option>
                  <option value="SUSPENDED">Bloqué (suspendu)</option>
                  <option value="PENDING">En attente</option>
                  <option value="DISABLED">Désactivé</option>
                </select>
                <p className="field-hint">Bloquer un compte ferme immédiatement toutes ses sessions.</p>
              </div>
            </div>

            <RoleCheckboxes
              idPrefix="edition-role"
              selected={editing.roles}
              disabled={isSelf({ id: editing.id })}
              onChange={(roles) => setEditing((current) => ({ ...current, roles }))}
            />

            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn-primary" disabled={busy} aria-busy={busy}>
                {busy ? 'Enregistrement…' : 'Enregistrer les modifications'}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                Annuler
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ------------------------------------------------- Réinitialisation mot de passe */}
      {resetFor && (
        <section className="card mt-8" aria-labelledby="reset-titre">
          <h2 id="reset-titre" className="font-display text-2xl text-brand-950">
            Réinitialiser le mot de passe
          </h2>
          <p className="mt-2 text-sm text-ink-600">
            Nouveau mot de passe pour <strong className="text-ink-900">{resetFor.email}</strong>. Toutes ses
            sessions seront fermées et il devra changer ce mot de passe à sa prochaine connexion.
          </p>
          <form className="mt-5 grid gap-5 sm:grid-cols-2" onSubmit={handleResetPassword} noValidate>
            <PasswordField
              id="reset-nouveau"
              label="Nouveau mot de passe"
              autoComplete="new-password"
              value={resetForm.newPassword}
              onChange={(event) => setResetForm((current) => ({ ...current, newPassword: event.target.value }))}
            />
            <PasswordField
              id="reset-confirmation"
              label="Confirmer le nouveau mot de passe"
              autoComplete="new-password"
              value={resetForm.confirmPassword}
              onChange={(event) => setResetForm((current) => ({ ...current, confirmPassword: event.target.value }))}
            />
            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <button type="submit" className="btn-primary" disabled={busy} aria-busy={busy}>
                {busy ? 'Réinitialisation…' : 'Réinitialiser le mot de passe'}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setResetFor(null)}>
                Annuler
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ------------------------------------------------------------ Suppression */}
      {deleteFor && (
        <section className="card mt-8 border-red-700/30" aria-labelledby="suppression-titre">
          <h2 id="suppression-titre" className="font-display text-2xl text-red-900">
            Supprimer le compte {deleteFor.email} ?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-700">
            Le compte sera définitivement désactivé et ne pourra plus se connecter. L’historique du
            dossier de membre et les traces d’audit sont conservés. Cette action est immédiate.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-primary"
              style={{ backgroundColor: '#b91c1c' }}
              disabled={busy}
              onClick={() =>
                runAction(() => api.delete(`/users/${deleteFor.id}`), 'Compte supprimé.', async () => setDeleteFor(null))
              }
            >
              Supprimer définitivement le compte
            </button>
            <button type="button" className="btn-secondary" onClick={() => setDeleteFor(null)}>
              Annuler
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

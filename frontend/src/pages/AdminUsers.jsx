import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { Icon } from '../components/Icon.jsx';
import { PasswordField } from '../components/FormField.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';

/* Libellés et descriptions repris des définitions de rôles du backend (prisma/seed.js). */
const ROLE_OPTIONS = [
  { key: 'SUPER_ADMIN', label: 'Super administrateur', description: 'Gestion complète de la plateforme et des accès.' },
  { key: 'PRESIDENT', label: 'Président', description: 'Supervision de la vie associative.' },
  { key: 'SECRETAIRE_GENERAL', label: 'Secrétaire général', description: 'Gestion administrative et des membres.' },
  { key: 'TRESORIER', label: 'Trésorier', description: 'Gestion financière et des cotisations.' },
  { key: 'ADMINISTRATEUR', label: 'Administrateur', description: 'Gestion quotidienne des contenus de la plateforme.' },
  { key: 'COMMISSION_ELECTORALE', label: 'Commission électorale', description: 'Organisation et supervision des élections.' },
  { key: 'CANDIDAT', label: 'Candidat', description: 'Gestion de sa candidature et de sa campagne.' },
  { key: 'MEMBRE', label: 'Membre', description: 'Consultation, participation et vote.' },
];

const ROLE_LABELS = Object.fromEntries(ROLE_OPTIONS.map((role) => [role.key, role.label]));

/* Raccourcis d'attribution : un clic sélectionne exactement ces rôles. */
const ROLE_PRESETS = [
  { label: 'Membre', roles: ['MEMBRE'] },
  { label: 'Administrateur', roles: ['ADMINISTRATEUR'] },
  { label: 'Commission électorale', roles: ['COMMISSION_ELECTORALE'] },
  { label: 'Candidat', roles: ['CANDIDAT'] },
  { label: 'Super administrateur', roles: ['SUPER_ADMIN'] },
];

const STATUS_META = {
  ACTIVE: { label: 'Actif', badge: 'badge-brand' },
  SUSPENDED: { label: 'Bloqué', badge: 'badge-danger' },
  DISABLED: { label: 'Désactivé', badge: 'badge-neutral' },
  PENDING: { label: 'En attente', badge: 'badge-warning' },
};

const LEVELS = [
  { value: 'ELEMENTAIRE', label: 'Élémentaire' },
  { value: 'SIXIEME', label: '6ème' },
  { value: 'CINQUIEME', label: '5ème' },
  { value: 'QUATRIEME', label: '4ème' },
  { value: 'TROISIEME', label: '3ème' },
  { value: 'SECONDE', label: 'Seconde (2nde)' },
  { value: 'PREMIERE', label: 'Première (1ère)' },
  { value: 'TERMINALE', label: 'Terminale' },
  { value: 'LICENCE_1', label: 'Licence 1 (L1)' },
  { value: 'LICENCE_2', label: 'Licence 2 (L2)' },
  { value: 'LICENCE_3', label: 'Licence 3 (L3)' },
  { value: 'MASTER_1', label: 'Master 1 (M1)' },
  { value: 'MASTER_2', label: 'Master 2 (M2)' },
  { value: 'DOCTORAT_1', label: 'Doctorat 1 (D1)' },
  { value: 'DOCTORAT_2', label: 'Doctorat 2 (D2)' },
  { value: 'DOCTORAT_3', label: 'Doctorat 3 (D3)' },
  { value: 'AUTRES_PARCOURS', label: 'Autres parcours' },
];

const CURRENT_YEAR = new Date().getFullYear();

function formatDateTime(value) {
  if (!value) return 'Jamais connecté';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function RoleCheckboxes({ idPrefix, selected, onChange, disabled = false, showPresets = true }) {
  function toggle(key, checked) {
    const next = checked ? [...selected, key] : selected.filter((item) => item !== key);
    onChange(next);
  }

  const isPreset = (preset) =>
    preset.roles.length === selected.length && preset.roles.every((key) => selected.includes(key));

  return (
    <fieldset disabled={disabled}>
      <legend className="field-label">
        Rôles{' '}
        <span className="ml-1 font-normal text-ink-600" role="status">
          ({selected.length} sélectionné{selected.length > 1 ? 's' : ''})
        </span>
      </legend>

      {showPresets && !disabled && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-ink-600 uppercase">Attribution rapide&nbsp;:</span>
          {ROLE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="btn-row btn-row-neutral min-h-11 px-3.5 text-sm"
              aria-pressed={isPreset(preset)}
              title={`Attribuer uniquement le rôle ${ROLE_LABELS[preset.roles[0]]}`}
              onClick={() => onChange([...preset.roles])}
            >
              <Icon name="plus" className="h-4 w-4" />
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {ROLE_OPTIONS.map((role) => (
          <label
            key={role.key}
            htmlFor={`${idPrefix}-${role.key}`}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-sand-200 bg-sand-50 px-4 py-3 text-sm font-medium text-ink-900 has-[:checked]:border-brand-700/40 has-[:checked]:bg-brand-50"
          >
            <input
              id={`${idPrefix}-${role.key}`}
              type="checkbox"
              className="mt-0.5 h-5 w-5 flex-none accent-brand-700"
              checked={selected.includes(role.key)}
              onChange={(event) => toggle(role.key, event.target.checked)}
            />
            <span className="min-w-0">
              <span className="block font-semibold">{role.label}</span>
              <span className="mt-0.5 block text-xs font-normal text-ink-600">{role.description}</span>
            </span>
          </label>
        ))}
      </div>

      {!disabled && selected.length === 0 && (
        <p className="field-error mt-2" role="alert">
          <Icon name="alert" className="h-4 w-4 flex-none" />
          Sélectionnez au moins un rôle.
        </p>
      )}
      {selected.includes('SUPER_ADMIN') && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-gold-200/60 px-4 py-3 text-sm text-ink-900" role="status">
          <Icon name="alert" className="mt-0.5 h-4 w-5 flex-none text-gold-700" />
          <span>
            Le rôle <strong>Super administrateur</strong> donne un accès complet à la plateforme, y compris la
            gestion des comptes utilisateurs. Ne l’attribuez qu’aux personnes de confiance du bureau.
          </span>
        </p>
      )}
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
  /* busyKey identifie l'action en cours (« create », « roles:<id> », « block:<id> »…) :
     seul le bouton/ligne concerné est désactivé et affiche son état. */
  const [busyKey, setBusyKey] = useState(null);
  const busy = busyKey !== null;
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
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
  const [rolesFor, setRolesFor] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [resetForm, setResetForm] = useState({ newPassword: '', confirmPassword: '' });
  const [deleteFor, setDeleteFor] = useState(null);

  /* Panneaux sous la liste : à l'ouverture, défilement jusqu'au panneau et focus
     sur son titre (sinon l'action semble ne rien déclencher, le panneau étant
     hors écran). Dépendances limitées aux identifiants pour ne pas redéclencher
     à chaque frappe dans les formulaires. */
  const alertRef = useRef(null);
  const createPanelRef = useRef(null);
  const editPanelRef = useRef(null);
  const rolesPanelRef = useRef(null);
  const resetPanelRef = useRef(null);
  const deletePanelRef = useRef(null);
  const editingId = editing?.id ?? null;
  const rolesForId = rolesFor?.id ?? null;
  const resetForId = resetFor?.id ?? null;
  const deleteForId = deleteFor?.id ?? null;

  const hasActiveFilters = Boolean(search || statusFilter || roleFilter);

  useEffect(() => {
    const panelRef = rolesForId
      ? rolesPanelRef
      : editingId
        ? editPanelRef
        : resetForId
          ? resetPanelRef
          : deleteForId
            ? deletePanelRef
            : showCreate
              ? createPanelRef
              : null;
    if (!panelRef?.current) return;
    panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    panelRef.current.querySelector('h2')?.focus({ preventScroll: true });
  }, [editingId, rolesForId, resetForId, deleteForId, showCreate]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      if (roleFilter) params.set('role', roleFilter);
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
  }, [page, statusFilter, roleFilter, search]);

  useEffect(() => {
    if (canManage) load();
  }, [canManage, load]);

  async function runAction(action, successMessage, after, key = 'action') {
    setBusyKey(key);
    setError(null);
    setSuccess(null);
    try {
      await action();
      setSuccess(successMessage);
      if (after) await after();
      await load();
    } catch (requestError) {
      setError(requestError.message);
      /* L'alerte est en haut de page : y faire défiler pour rendre l'échec visible. */
      requestAnimationFrame(() => {
        alertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } finally {
      setBusyKey(null);
    }
  }

  function resetFilters() {
    setSearchInput('');
    setSearch('');
    setStatusFilter('');
    setRoleFilter('');
    setPage(1);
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
    setRolesFor(null);
    setResetFor(null);
    setDeleteFor(null);
    setError(null);
  }

  function openRolesFor(target) {
    setRolesFor({
      id: target.id,
      email: target.email,
      roles: target.roles.map((role) => role.key),
    });
    setEditing(null);
    setResetFor(null);
    setDeleteFor(null);
    setError(null);
  }

  function openResetFor(target) {
    setResetFor(target);
    setResetForm({ newPassword: '', confirmPassword: '' });
    setEditing(null);
    setRolesFor(null);
    setDeleteFor(null);
    setError(null);
  }

  function openDeleteFor(target) {
    setDeleteFor(target);
    setEditing(null);
    setRolesFor(null);
    setResetFor(null);
    setError(null);
  }

  /** Attribution/retrait direct d'un rôle depuis la liste (PATCH avec la liste complète). */
  async function handleAssignRoles(target, nextRoleKeys, successMessage) {
    const currentKeys = target.roles.map((role) => role.key);
    if (
      nextRoleKeys.length === currentKeys.length &&
      nextRoleKeys.every((key) => currentKeys.includes(key))
    ) {
      return;
    }
    await runAction(
      () => api.patch(`/users/${target.id}`, { roles: nextRoleKeys }),
      successMessage,
      null,
      `roles:${target.id}`,
    );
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
      'create',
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
      `edit:${editing.id}`,
    );
  }

  async function handleSaveRoles(event) {
    event.preventDefault();
    if (!rolesFor) return;
    if (rolesFor.roles.length === 0) {
      setError('Sélectionnez au moins un rôle.');
      return;
    }
    await runAction(
      () => api.patch(`/users/${rolesFor.id}`, { roles: rolesFor.roles }),
      `Rôles mis à jour pour ${rolesFor.email}.`,
      async () => setRolesFor(null),
      `roles:${rolesFor.id}`,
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
      `reset:${resetFor.id}`,
    );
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
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl">
            <p className="eyebrow-light">Administration</p>
            <h1 className="mt-4 font-display text-4xl leading-tight font-semibold text-white sm:text-5xl">
              Gestion des utilisateurs
            </h1>
            <p className="mt-4 text-base leading-relaxed text-brand-100/85">
              Créez des comptes, attribuez ou retirez un rôle directement dans la liste (colonne « Rôles »),
              modifiez les statuts, bloquez ou débloquez des membres, réinitialisez les mots de passe et
              supprimez les comptes devenus inutiles. Chaque ligne dispose de son bouton pour chaque action.
            </p>
          </div>
          <button
            type="button"
            className="btn-gold flex-none"
            aria-expanded={showCreate}
            onClick={() => {
              if (!showCreate) {
                setEditing(null);
                setRolesFor(null);
                setResetFor(null);
                setDeleteFor(null);
              }
              setShowCreate((value) => !value);
            }}
          >
            <Icon name="user" className="h-4 w-4" />
            Nouvel utilisateur
          </button>
        </div>
      </header>

      <div ref={alertRef} className="scroll-mt-24">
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
      </div>

      {/* ------------------------------------------------------------- Création */}
      {showCreate && (
        <section ref={createPanelRef} className="card mt-8 scroll-mt-24" aria-labelledby="creation-titre">
          <h2 id="creation-titre" tabIndex={-1} className="font-display text-2xl text-brand-950 focus:outline-none">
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
        className="card mt-8 flex flex-col flex-wrap gap-4 sm:flex-row sm:items-end"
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
        <div className="sm:w-52">
          <label htmlFor="role-user" className="field-label">Rôle</label>
          <select
            id="role-user"
            className="field-input"
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tous les rôles</option>
            {ROLE_OPTIONS.map((role) => (
              <option key={role.key} value={role.key}>{role.label}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-primary">
          <Icon name="search" className="h-4 w-4" />
          Rechercher
        </button>
        {hasActiveFilters && (
          <button type="button" className="btn-secondary" onClick={resetFilters}>
            <Icon name="refresh" className="h-4 w-4" />
            Réinitialiser les filtres
          </button>
        )}
      </form>

      {/* ------------------------------------------------------------------ Liste */}
      <div className="mt-6">
        {loading ? (
          <PageLoader label="Chargement des utilisateurs…" />
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-sand-200 bg-brand-950">
                  <th scope="col" className="px-5 py-4 text-[11px] font-bold tracking-[0.12em] text-gold-200 uppercase">Utilisateur</th>
                  <th scope="col" className="px-5 py-4 text-[11px] font-bold tracking-[0.12em] text-gold-200 uppercase">Statut</th>
                  <th scope="col" className="px-5 py-4 text-[11px] font-bold tracking-[0.12em] text-gold-200 uppercase">Rôles</th>
                  <th scope="col" className="px-5 py-4 text-[11px] font-bold tracking-[0.12em] text-gold-200 uppercase">Dernière connexion</th>
                  <th scope="col" className="px-5 py-4 text-[11px] font-bold tracking-[0.12em] text-gold-200 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((target) => {
                  const meta = STATUS_META[target.status] ?? STATUS_META.PENDING;
                  const self = isSelf(target);
                  const isActiveRow =
                    editingId === target.id ||
                    rolesForId === target.id ||
                    resetForId === target.id ||
                    deleteForId === target.id;
                  const isRowBusy = busyKey?.startsWith(`${target.id}:`) ?? false;
                  const isRolesBusy = busyKey === `roles:${target.id}`;
                  const targetKeys = target.roles.map((role) => role.key);
                  const availableRoles = ROLE_OPTIONS.filter((role) => !targetKeys.includes(role.key));
                  return (
                    <tr
                      key={target.id}
                      className={`border-b border-sand-200 last:border-0 ${isActiveRow ? 'bg-brand-50/70' : ''}`}
                    >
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
                            <span key={role.key} className="badge badge-neutral">
                              {role.label}
                              {!self && (
                                <button
                                  type="button"
                                  className="inline-flex h-6 w-6 flex-none items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-red-100 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-40"
                                  disabled={isRolesBusy || target.roles.length <= 1}
                                  title={
                                    target.roles.length <= 1
                                      ? 'Un utilisateur doit garder au moins un rôle.'
                                      : `Retirer le rôle ${role.label} à ${target.email}`
                                  }
                                  aria-label={`Retirer le rôle ${role.label} à ${target.email}`}
                                  onClick={() =>
                                    handleAssignRoles(
                                      target,
                                      targetKeys.filter((key) => key !== role.key),
                                      `Rôle « ${role.label} » retiré de ${target.email}.`,
                                    )
                                  }
                                >
                                  <Icon name="close" className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </span>
                          ))}
                        </span>
                        {self ? (
                          <span className="mt-1.5 block text-xs text-ink-600">
                            Votre compte : rôles non modifiables
                          </span>
                        ) : availableRoles.length === 0 ? (
                          <span className="mt-1.5 block text-xs text-ink-600">Tous les rôles sont attribués</span>
                        ) : (
                          <label className="mt-2 block min-w-[170px]">
                            <span className="sr-only">Ajouter un rôle à {target.email}</span>
                            <select
                              className="field-input py-2 text-sm"
                              value=""
                              disabled={isRolesBusy}
                              aria-label={`Ajouter un rôle à ${target.email}`}
                              onChange={(event) => {
                                const roleKey = event.target.value;
                                if (!roleKey) return;
                                handleAssignRoles(
                                  target,
                                  [...targetKeys, roleKey],
                                  `Rôle « ${ROLE_LABELS[roleKey]} » attribué à ${target.email}.`,
                                );
                              }}
                            >
                              <option value="">+ Ajouter un rôle…</option>
                              {availableRoles.map((role) => (
                                <option key={role.key} value={role.key}>{role.label}</option>
                              ))}
                            </select>
                          </label>
                        )}
                        {target.roles.length <= 1 && !self && (
                          <span className="mt-1 block text-xs text-ink-600">Au moins un rôle requis</span>
                        )}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-ink-700">{formatDateTime(target.lastLoginAt)}</td>
                      <td className="px-5 py-4">
                        <div className="flex min-w-[230px] flex-wrap gap-1.5">
                          <button
                            type="button"
                            className="btn-row btn-row-neutral"
                            disabled={isRowBusy}
                            aria-label={`Modifier le compte ${target.email}`}
                            aria-pressed={editingId === target.id}
                            onClick={() => openEdit(target)}
                          >
                            <Icon name="pencil" className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            className="btn-row btn-row-neutral"
                            disabled={isRowBusy || self}
                            title={self ? 'Vous ne pouvez pas modifier vos propres rôles' : undefined}
                            aria-label={`Gérer les rôles de ${target.email}`}
                            aria-pressed={rolesForId === target.id}
                            onClick={() => openRolesFor(target)}
                          >
                            <Icon name="shield" className="h-3.5 w-3.5" />
                          </button>
                          {target.status === 'SUSPENDED' ? (
                            <button
                              type="button"
                              className="btn-row btn-row-neutral"
                              disabled={isRowBusy}
                              aria-label={`Débloquer le compte ${target.email}`}
                              aria-busy={busyKey === `unblock:${target.id}`}
                              onClick={() =>
                                runAction(
                                  () => api.post(`/users/${target.id}/unblock`, {}),
                                  'Compte débloqué.',
                                  null,
                                  `unblock:${target.id}`,
                                )
                              }
                            >
                              <Icon name="unlock" className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn-row btn-row-danger"
                              disabled={isRowBusy || self}
                              title={self ? 'Vous ne pouvez pas bloquer votre propre compte' : undefined}
                              aria-label={`Bloquer le compte ${target.email}`}
                              aria-busy={busyKey === `block:${target.id}`}
                              onClick={() =>
                                runAction(
                                  () => api.post(`/users/${target.id}/block`, {}),
                                  'Compte bloqué : toutes les sessions sont fermées.',
                                  null,
                                  `block:${target.id}`,
                                )
                              }
                            >
                              <Icon name="ban" className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-row btn-row-neutral"
                            disabled={isRowBusy}
                            aria-label={`Réinitialiser le mot de passe de ${target.email}`}
                            aria-pressed={resetForId === target.id}
                            onClick={() => openResetFor(target)}
                          >
                            <Icon name="key" className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            className="btn-row btn-row-danger"
                            disabled={isRowBusy || self}
                            title={self ? 'Vous ne pouvez pas supprimer votre propre compte' : undefined}
                            aria-label={`Supprimer le compte ${target.email}`}
                            aria-pressed={deleteForId === target.id}
                            onClick={() => openDeleteFor(target)}
                          >
                            <Icon name="trash" className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {users.length === 0 && (
              <div className="px-5 py-8 text-center" role="status">
                <p className="text-sm text-ink-600">Aucun utilisateur ne correspond à ces critères.</p>
                {hasActiveFilters && (
                  <button type="button" className="btn-secondary mt-4" onClick={resetFilters}>
                    <Icon name="refresh" className="h-4 w-4" />
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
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

      {/* ------------------------------------------------------------- Rôles */}
      {rolesFor && (
        <section ref={rolesPanelRef} className="card mt-8 scroll-mt-24" aria-labelledby="roles-titre">
          <h2 id="roles-titre" tabIndex={-1} className="font-display text-2xl text-brand-950 focus:outline-none">
            Gérer les rôles
          </h2>
          <p className="mt-2 text-sm text-ink-600">
            Rôles attribués à <strong className="text-ink-900">{rolesFor.email}</strong>. Cochez ou décochez
            les rôles de la liste, puis enregistrez : la nouvelle sélection remplace les rôles actuels.
          </p>
          <form className="mt-5 space-y-5" onSubmit={handleSaveRoles} noValidate>
            <RoleCheckboxes
              idPrefix="roles-role"
              selected={rolesFor.roles}
              onChange={(roles) => setRolesFor((current) => ({ ...current, roles }))}
            />
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn-primary" disabled={busy} aria-busy={busy}>
                <Icon name="shield" className="h-4 w-4" />
                {busyKey === `roles:${rolesFor.id}` ? 'Enregistrement…' : 'Enregistrer les rôles'}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setRolesFor(null)}>
                Annuler
              </button>
            </div>
          </form>
        </section>
      )}

      {/* --------------------------------------------------------------- Édition */}
      {editing && (
        <section ref={editPanelRef} className="card mt-8 scroll-mt-24" aria-labelledby="edition-titre">
          <h2 id="edition-titre" tabIndex={-1} className="font-display text-2xl text-brand-950 focus:outline-none">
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
        <section ref={resetPanelRef} className="card mt-8 scroll-mt-24" aria-labelledby="reset-titre">
          <h2 id="reset-titre" tabIndex={-1} className="font-display text-2xl text-brand-950 focus:outline-none">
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
        <section ref={deletePanelRef} className="card mt-8 scroll-mt-24 border-red-700/30" aria-labelledby="suppression-titre">
          <h2 id="suppression-titre" tabIndex={-1} className="font-display text-2xl text-red-900 focus:outline-none">
            Supprimer le compte {deleteFor.email} ?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-700">
            Le compte sera définitivement désactivé et ne pourra plus se connecter. L’historique du
            dossier de membre et les traces d’audit sont conservés. Cette action est immédiate.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-danger"
              disabled={busy}
              aria-busy={busy}
              onClick={() =>
                runAction(
                  () => api.delete(`/users/${deleteFor.id}`),
                  'Compte supprimé.',
                  async () => setDeleteFor(null),
                  `delete:${deleteFor.id}`,
                )
              }
            >
              <Icon name="trash" className="h-4 w-4" />
              {busyKey === `delete:${deleteFor.id}` ? 'Suppression…' : 'Supprimer définitivement le compte'}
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

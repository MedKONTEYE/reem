import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { Icon } from '../components/Icon.jsx';
import { PasswordField } from '../components/FormField.jsx';
import { PhotoUpload } from '../components/PhotoUpload.jsx';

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

export function Account() {
  const { user, updateUser } = useAuth();

  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (!user) return null;

  const member = user.member;

  function update(field) {
    return (event) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
      setFormError(null);
      setSuccess(null);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);
    setSuccess(null);

    const nextErrors = {};
    if (!form.currentPassword) nextErrors.currentPassword = 'Indiquez votre mot de passe actuel.';
    if (form.newPassword.length < 12) {
      nextErrors.newPassword = 'Le nouveau mot de passe doit contenir au moins 12 caractères.';
    } else if (
      !/[a-z]/.test(form.newPassword) ||
      !/[A-Z]/.test(form.newPassword) ||
      !/[0-9]/.test(form.newPassword)
    ) {
      nextErrors.newPassword = 'Ajoutez une majuscule, une minuscule et un chiffre.';
    } else if (form.newPassword === form.currentPassword) {
      nextErrors.newPassword = 'Le nouveau mot de passe doit être différent de l’ancien.';
    }
    if (form.confirmPassword !== form.newPassword) {
      nextErrors.confirmPassword = 'Les deux mots de passe ne correspondent pas.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      document.getElementById(Object.keys(nextErrors)[0])?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      updateUser({ mustChangePassword: false });
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setSuccess('Votre mot de passe a été mis à jour. Les autres sessions ont été déconnectées.');
    } catch (error) {
      if (Array.isArray(error.details)) {
        const mapped = {};
        for (const detail of error.details) {
          if (detail.field) mapped[detail.field] = detail.message;
        }
        setErrors(mapped);
      }
      setFormError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-16">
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
          <p className="eyebrow-light">Mon compte</p>
          <h1 className="mt-4 font-display text-4xl leading-tight font-semibold text-white sm:text-5xl">
            Paramètres du compte
          </h1>
          <p className="mt-4 text-base leading-relaxed text-brand-100/85">
            Consultez vos informations et renforcez la sécurité de votre accès.
          </p>
        </div>
      </header>

      {user.mustChangePassword && (
        <div className="alert alert-warning mt-8" role="status">
          <Icon name="key" className="mt-0.5 h-5 w-5 flex-none" />
          <p>
            Votre mot de passe actuel est provisoire. Définissez un mot de passe personnel avant de
            continuer à utiliser la plateforme.
          </p>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card" aria-labelledby="profil-titre">
          <h2 id="profil-titre" className="font-display text-2xl text-brand-950">
            Mon profil
          </h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="font-medium text-ink-600">Adresse électronique</dt>
              <dd className="mt-0.5 break-words text-ink-900">{user.email}</dd>
            </div>
            {member ? (
              <>
                <div>
                  <dt className="font-medium text-ink-600">Nom complet</dt>
                  <dd className="mt-0.5 text-ink-900">
                    {member.firstName} {member.lastName}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-ink-600">Numéro de membre</dt>
                  <dd className="mt-0.5 font-mono text-ink-900">{member.memberNumber}</dd>
                </div>
                <div>
                  <dt className="font-medium text-ink-600">Niveau d’études</dt>
                  <dd className="mt-0.5 text-ink-900">
                    {LEVEL_LABELS[member.level] ?? member.level}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-ink-600">Établissement</dt>
                  <dd className="mt-0.5 text-ink-900">{member.institution || 'Non renseigné'}</dd>
                </div>
              </>
            ) : (
              <div>
                <dt className="font-medium text-ink-600">Dossier de membre</dt>
                <dd className="mt-0.5 text-ink-900">Aucun dossier associé à ce compte.</dd>
              </div>
            )}
          </dl>
          <div className="mt-6 border-t border-sand-200 pt-5">
            <h3 className="text-base font-semibold text-ink-900">Photo de profil</h3>
            <div className="mt-3">
              <PhotoUpload
                photoSrc={
                  member?.hasPhoto
                    ? `/api/memberships/me/photo?v=${encodeURIComponent(member.photoUpdatedAt ?? '')}`
                    : null
                }
                onUploaded={(membershipView) => {
                  if (membershipView?.member) {
                    updateUser({ member: { ...member, ...membershipView.member } });
                  }
                }}
              />
            </div>
            <p className="mt-2 text-sm">
              <Link to="/ma-carte" className="link">
                Voir ma carte de membre
              </Link>
            </p>
          </div>
          <p className="mt-6 rounded-2xl bg-sand-50 p-4 text-sm leading-relaxed text-ink-600">
            Pour modifier votre nom, votre téléphone ou votre parcours, contactez le secrétariat
            général : ces informations engagent votre dossier d’adhésion.
          </p>
        </section>

        <section className="card" aria-labelledby="mot-de-passe-titre">
          <h2 id="mot-de-passe-titre" className="font-display text-2xl text-brand-950">
            Changer mon mot de passe
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            12 caractères minimum, avec majuscule, minuscule et chiffre. Les autres sessions seront
            déconnectées.
          </p>

          {formError && (
            <div className="alert alert-error mt-5" role="alert">
              <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
              <p>{formError}</p>
            </div>
          )}

          {success && (
            <div className="alert alert-success mt-5" role="status">
              <Icon name="check-circle" className="mt-0.5 h-5 w-5 flex-none text-brand-800" />
              <p>{success}</p>
            </div>
          )}

          <form className="mt-5 space-y-5" onSubmit={handleSubmit} noValidate>
            <PasswordField
              id="currentPassword"
              label="Mot de passe actuel"
              value={form.currentPassword}
              onChange={update('currentPassword')}
              autoComplete="current-password"
              error={errors.currentPassword}
            />
            <PasswordField
              id="newPassword"
              label="Nouveau mot de passe"
              value={form.newPassword}
              onChange={update('newPassword')}
              autoComplete="new-password"
              error={errors.newPassword}
            />
            <PasswordField
              id="confirmPassword"
              label="Confirmer le nouveau mot de passe"
              value={form.confirmPassword}
              onChange={update('confirmPassword')}
              autoComplete="new-password"
              error={errors.confirmPassword}
            />
            <button type="submit" className="btn-primary w-full" disabled={submitting} aria-busy={submitting}>
              {submitting ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

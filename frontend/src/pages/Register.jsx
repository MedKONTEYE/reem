import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';
import { FieldError, PasswordField, describeField } from '../components/FormField.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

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

const LOCATIONS = [
  { value: 'MISSIRAH', label: 'Missirah' },
  { value: 'DAKAR', label: 'Dakar' },
  { value: 'AUTRE_REGION', label: 'Autre région du Sénégal' },
  { value: 'ETRANGER', label: 'Étranger' },
];

const CURRENT_YEAR = new Date().getFullYear();

const INITIAL_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  level: '',
  institution: '',
  fieldOfStudy: '',
  academicYear: `${CURRENT_YEAR}-${CURRENT_YEAR + 1}`,
  locationType: 'MISSIRAH',
  city: '',
  country: 'Sénégal',
  joinedYear: String(CURRENT_YEAR),
  password: '',
  confirmPassword: '',
  acceptTerms: false,
};

function validate(form) {
  const errors = {};

  if (form.firstName.trim().length < 2) errors.firstName = 'Indiquez votre prénom (2 caractères minimum).';
  if (form.lastName.trim().length < 2) errors.lastName = 'Indiquez votre nom (2 caractères minimum).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Indiquez une adresse électronique valide.';
  }
  if (!/^\+?[0-9 ()-]{9,20}$/.test(form.phone.trim())) {
    errors.phone = 'Indiquez un numéro de téléphone valide (ex. +221 77 000 00 00).';
  }
  if (!form.level) errors.level = 'Sélectionnez votre niveau d’études.';

  const joinedYear = Number.parseInt(form.joinedYear, 10);
  if (!Number.isInteger(joinedYear) || joinedYear < 1990 || joinedYear > CURRENT_YEAR + 1) {
    errors.joinedYear = `Indiquez une année entre 1990 et ${CURRENT_YEAR + 1}.`;
  }

  if (form.password.length < 12) {
    errors.password = 'Le mot de passe doit contenir au moins 12 caractères.';
  } else if (!/[a-z]/.test(form.password) || !/[A-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
    errors.password = 'Ajoutez une majuscule, une minuscule et un chiffre.';
  }

  if (form.confirmPassword !== form.password) {
    errors.confirmPassword = 'Les deux mots de passe ne correspondent pas.';
  }
  if (!form.acceptTerms) {
    errors.acceptTerms = 'Vous devez accepter le traitement de vos données pour continuer.';
  }

  return errors;
}

export function Register() {
  const { register, status } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') {
    return <PageLoader label="Vérification de votre session…" />;
  }

  if (status === 'authenticated') {
    return <Navigate to="/tableau-de-bord" replace />;
  }

  function update(field) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      setForm((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    };
  }

  function focusFirstError(nextErrors) {
    const firstKey = Object.keys(nextErrors)[0];
    if (firstKey) document.getElementById(firstKey)?.focus();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);

    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        level: form.level,
        institution: form.institution.trim(),
        fieldOfStudy: form.fieldOfStudy.trim(),
        academicYear: form.academicYear.trim(),
        locationType: form.locationType,
        city: form.city.trim(),
        country: form.country.trim(),
        joinedYear: Number.parseInt(form.joinedYear, 10),
        password: form.password,
        acceptTerms: form.acceptTerms,
      };

      await register(payload);
      navigate('/tableau-de-bord', { replace: true });
    } catch (error) {
      let hasFieldErrors = false;
      if (Array.isArray(error.details)) {
        const mapped = {};
        for (const detail of error.details) {
          if (detail.field) mapped[detail.field] = detail.message;
        }
        hasFieldErrors = Object.keys(mapped).length > 0;
        setErrors(mapped);
        if (hasFieldErrors) focusFirstError(mapped);
      }
      if (!hasFieldErrors) setFormError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  const errorCount = Object.values(errors).filter(Boolean).length;

  return (
    <AuthLayout
      wide
      asideTitle="Rejoignez la communauté des élèves et étudiants de Missirah."
      asideText="Un dossier unique pour suivre votre adhésion, recevoir les informations du bureau et participer, le moment venu, aux décisions de l’association."
      asidePoints={[
        'Inscription gratuite et réservée aux élèves et étudiants de Missirah.',
        'Validation du dossier par le secrétariat général.',
        'Le droit de vote dépend des conditions adoptées par le REEM.',
      ]}
    >
      <div className="auth-card">
        <p className="eyebrow">Adhésion</p>
        <h1 className="mt-4 font-display text-[2rem] leading-tight text-brand-950 sm:text-4xl">
          Créer mon dossier de membre
        </h1>
        <p className="mt-3 text-base leading-relaxed text-ink-600">
          Renseignez vos informations. Votre adhésion sera examinée par le secrétariat général
          avant d’être validée.
        </p>

        {formError && (
          <div className="alert alert-error mt-6" role="alert">
            <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
            <p>{formError}</p>
          </div>
        )}

        {errorCount > 0 && (
          <div className="alert alert-warning mt-6" role="alert">
            <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none" />
            <p>
              {errorCount === 1
                ? 'Un champ nécessite votre attention. Il est signalé ci-dessous.'
                : `${errorCount} champs nécessitent votre attention. Ils sont signalés ci-dessous.`}
            </p>
          </div>
        )}

        <form className="mt-7 space-y-8" onSubmit={handleSubmit} noValidate>
          {/* ---------------------------------------------------------- Identité */}
          <fieldset>
            <legend className="flex items-center gap-2 text-sm font-semibold text-ink-900">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-900">
                1
              </span>
              Identité
            </legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="firstName" className="field-label">
                  Prénom
                </label>
                <input
                  id="firstName"
                  name="firstName"
                  value={form.firstName}
                  onChange={update('firstName')}
                  autoComplete="given-name"
                  required
                  aria-invalid={errors.firstName ? true : undefined}
                  aria-describedby={describeField('firstName', { error: errors.firstName })}
                  className="field-input"
                />
                <FieldError id="firstName">{errors.firstName}</FieldError>
              </div>

              <div>
                <label htmlFor="lastName" className="field-label">
                  Nom
                </label>
                <input
                  id="lastName"
                  name="lastName"
                  value={form.lastName}
                  onChange={update('lastName')}
                  autoComplete="family-name"
                  required
                  aria-invalid={errors.lastName ? true : undefined}
                  aria-describedby={describeField('lastName', { error: errors.lastName })}
                  className="field-input"
                />
                <FieldError id="lastName">{errors.lastName}</FieldError>
              </div>

              <div>
                <label htmlFor="email" className="field-label">
                  Adresse électronique
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  spellCheck="false"
                  value={form.email}
                  onChange={update('email')}
                  required
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={describeField('email', { error: errors.email })}
                  className="field-input"
                  placeholder="prenom.nom@exemple.sn"
                />
                <FieldError id="email">{errors.email}</FieldError>
              </div>

              <div>
                <label htmlFor="phone" className="field-label">
                  Téléphone
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={update('phone')}
                  required
                  aria-invalid={errors.phone ? true : undefined}
                  aria-describedby={describeField('phone', { error: errors.phone })}
                  className="field-input"
                  placeholder="+221 77 000 00 00"
                />
                <FieldError id="phone">{errors.phone}</FieldError>
              </div>
            </div>
          </fieldset>

          {/* ----------------------------------------------------------- Parcours */}
          <fieldset>
            <legend className="flex items-center gap-2 text-sm font-semibold text-ink-900">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-900">
                2
              </span>
              Parcours académique
            </legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="level" className="field-label">
                  Niveau d’études <span className="font-normal text-ink-600">(obligatoire)</span>
                </label>
                <select
                  id="level"
                  name="level"
                  value={form.level}
                  onChange={update('level')}
                  required
                  aria-invalid={errors.level ? true : undefined}
                  aria-describedby={describeField('level', { error: errors.level })}
                  className="field-input"
                >
                  <option value="" disabled>
                    Sélectionner…
                  </option>
                  {LEVELS.map((level) => (
                    <option key={level.value} value={level.value}>
                      {level.label}
                    </option>
                  ))}
                </select>
                <FieldError id="level">{errors.level}</FieldError>
              </div>

              <div>
                <label htmlFor="institution" className="field-label">
                  Établissement ou université
                </label>
                <input
                  id="institution"
                  name="institution"
                  value={form.institution}
                  onChange={update('institution')}
                  autoComplete="organization"
                  className="field-input"
                  placeholder="Faculté, école, lycée…"
                />
              </div>

              <div>
                <label htmlFor="fieldOfStudy" className="field-label">
                  Filière ou série
                </label>
                <input
                  id="fieldOfStudy"
                  name="fieldOfStudy"
                  value={form.fieldOfStudy}
                  onChange={update('fieldOfStudy')}
                  className="field-input"
                  placeholder="Informatique, S2, etc."
                />
              </div>

              <div>
                <label htmlFor="academicYear" className="field-label">
                  Année académique
                </label>
                <input
                  id="academicYear"
                  name="academicYear"
                  value={form.academicYear}
                  onChange={update('academicYear')}
                  className="field-input"
                  placeholder="2026-2027"
                  aria-describedby="academicYear-hint"
                />
                <p id="academicYear-hint" className="field-hint">
                  Format attendu : 2026-2027.
                </p>
              </div>
            </div>
          </fieldset>

          {/* -------------------------------------------------------- Rattachement */}
          <fieldset>
            <legend className="flex items-center gap-2 text-sm font-semibold text-ink-900">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-900">
                3
              </span>
              Rattachement
            </legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="locationType" className="field-label">
                  Localisation actuelle
                </label>
                <select
                  id="locationType"
                  name="locationType"
                  value={form.locationType}
                  onChange={update('locationType')}
                  className="field-input"
                >
                  {LOCATIONS.map((location) => (
                    <option key={location.value} value={location.value}>
                      {location.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="city" className="field-label">
                  Ville
                </label>
                <input
                  id="city"
                  name="city"
                  value={form.city}
                  onChange={update('city')}
                  autoComplete="address-level2"
                  className="field-input"
                  placeholder="Dakar, Tambacounda…"
                />
              </div>

              <div>
                <label htmlFor="country" className="field-label">
                  Pays
                </label>
                <input
                  id="country"
                  name="country"
                  value={form.country}
                  onChange={update('country')}
                  autoComplete="country-name"
                  className="field-input"
                />
              </div>

              <div>
                <label htmlFor="joinedYear" className="field-label">
                  Année d’inscription au REEM
                </label>
                <input
                  id="joinedYear"
                  name="joinedYear"
                  type="number"
                  inputMode="numeric"
                  min="1990"
                  max={CURRENT_YEAR + 1}
                  value={form.joinedYear}
                  onChange={update('joinedYear')}
                  className="field-input"
                  aria-invalid={errors.joinedYear ? true : undefined}
                  aria-describedby={describeField('joinedYear', { error: errors.joinedYear })}
                />
                <FieldError id="joinedYear">{errors.joinedYear}</FieldError>
              </div>
            </div>
          </fieldset>

          {/* ------------------------------------------------------------- Sécurité */}
          <fieldset>
            <legend className="flex items-center gap-2 text-sm font-semibold text-ink-900">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-900">
                4
              </span>
              Sécurité du compte
            </legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <PasswordField
                id="password"
                label="Mot de passe"
                value={form.password}
                onChange={update('password')}
                autoComplete="new-password"
                hint="12 caractères minimum, avec majuscule, minuscule et chiffre."
                error={errors.password}
              />
              <PasswordField
                id="confirmPassword"
                label="Confirmer le mot de passe"
                value={form.confirmPassword}
                onChange={update('confirmPassword')}
                autoComplete="new-password"
                error={errors.confirmPassword}
              />
            </div>
          </fieldset>

          <div>
            <label htmlFor="acceptTerms" className="flex items-start gap-3 text-sm leading-relaxed text-ink-700">
              <input
                id="acceptTerms"
                name="acceptTerms"
                type="checkbox"
                checked={form.acceptTerms}
                onChange={update('acceptTerms')}
                required
                aria-invalid={errors.acceptTerms ? true : undefined}
                aria-describedby={describeField('acceptTerms', { error: errors.acceptTerms })}
                className="mt-0.5 h-5 w-5 flex-none rounded border-ink-900/25 accent-brand-700"
              />
              <span>
                J’accepte que mes données soient traitées pour la gestion de l’adhésion au REEM,
                conformément à la{' '}
                <Link to="/presentation#donnees-personnelles" className="link">
                  loi n° 2008-12 sur la protection des données personnelles
                </Link>
                .
              </span>
            </label>
            <FieldError id="acceptTerms">{errors.acceptTerms}</FieldError>
          </div>

          <div className="rounded-2xl border border-brand-700/15 bg-brand-50 p-4 text-sm leading-relaxed text-brand-900">
            <p className="flex items-start gap-2">
              <Icon name="shield" className="mt-0.5 h-4 w-4 flex-none text-brand-800" />
              <span>
                L’inscription ne vaut pas automatiquement droit de vote. L’éligibilité électorale
                est déterminée par les conditions d’adhésion adoptées par le REEM.
              </span>
            </p>
          </div>

          <button type="submit" className="btn-primary w-full" disabled={submitting} aria-busy={submitting}>
            {submitting ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
                />
                Envoi du dossier…
              </>
            ) : (
              <>
                Envoyer mon dossier
                <Icon name="arrow-right" className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <p className="mt-6 border-t border-sand-200 pt-5 text-center text-sm text-ink-600">
          Vous avez déjà un compte ?{' '}
          <Link to="/connexion" className="link">
            Se connecter
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}

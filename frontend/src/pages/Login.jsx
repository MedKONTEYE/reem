import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';
import { FieldError, PasswordField, describeField } from '../components/FormField.jsx';
import { PageLoader } from '../components/ProtectedRoute.jsx';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

export function Login() {
  const { login, status, sessionExpiredReason, idleTimeoutMinutes } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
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
      setForm((current) => ({ ...current, [field]: event.target.value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);

    const nextErrors = {};
    if (!form.email.trim()) nextErrors.email = 'Indiquez votre adresse électronique.';
    if (!form.password) nextErrors.password = 'Indiquez votre mot de passe.';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      document.getElementById(Object.keys(nextErrors)[0])?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({ email: form.email.trim(), password: form.password });
      const from = location.state?.from;
      if (user.mustChangePassword) {
        navigate('/parametres', { replace: true });
      } else {
        // Uniquement un chemin interne (pas de redirection ouverte //exemple ou /\).
        const safeFrom =
          typeof from === 'string' &&
          from.startsWith('/') &&
          !from.startsWith('//') &&
          !from.includes('\\')
            ? from
            : '/tableau-de-bord';
        navigate(safeFrom, { replace: true });
      }
    } catch (error) {
      let hasFieldErrors = false;
      if (Array.isArray(error.details)) {
        const mapped = {};
        for (const detail of error.details) {
          if (detail.field) mapped[detail.field] = detail.message;
        }
        hasFieldErrors = Object.keys(mapped).length > 0;
        setErrors(mapped);
        if (hasFieldErrors) {
          document.getElementById(Object.keys(mapped)[0])?.focus();
        }
      }
      if (!hasFieldErrors) setFormError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      asideTitle="Votre espace personnel, au cœur du REEM."
      asideText="Retrouvez votre dossier d’adhésion, les actualités du bureau, vos cotisations et les scrutins en cours, depuis un seul compte."
      asidePoints={[
        'Session sécurisée par cookies httpOnly, jamais exposée à JavaScript.',
        `Déconnexion automatique après ${idleTimeoutMinutes} minutes d’inactivité.`,
        'Verrouillage temporaire du compte après plusieurs tentatives échouées.',
        'Aucun jeton d’authentification stocké dans le navigateur.',
      ]}
    >
      <div className="auth-card">
        <p className="eyebrow">Espace membre</p>
        <h1 className="mt-4 font-display text-[2rem] leading-tight text-brand-950 sm:text-4xl">Connexion</h1>
        <p className="mt-3 text-base leading-relaxed text-ink-600">
          Accédez à votre tableau de bord et à vos démarches.
        </p>

        {sessionExpiredReason === 'idle' && !formError && (
          <div className="alert alert-info mt-6" role="status">
            <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-sky-800" />
            <p>
              Vous avez été déconnecté après {idleTimeoutMinutes} minutes d’inactivité.
              Reconnectez-vous pour continuer.
            </p>
          </div>
        )}

        {formError && (
          <div className="alert alert-error mt-6" role="alert">
            <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
            <p>{formError}</p>
          </div>
        )}

        <form className="mt-6 space-y-5" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="email" className="field-label">
              Adresse électronique
            </label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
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

          <PasswordField
            id="password"
            label="Mot de passe"
            value={form.password}
            onChange={update('password')}
            autoComplete="current-password"
            error={errors.password}
          />

          <button type="submit" className="btn-primary w-full" disabled={submitting} aria-busy={submitting}>
            {submitting ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
                />
                Connexion en cours…
              </>
            ) : (
              <>
                Se connecter
                <Icon name="arrow-right" className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <p className="mt-5 rounded-xl bg-sand-50 p-3 text-sm leading-relaxed text-ink-600">
          Mot de passe oublié ? Contactez le secrétariat général du REEM pour faire réinitialiser
          votre accès.
        </p>

        <p className="mt-6 border-t border-sand-200 pt-5 text-center text-sm text-ink-600">
          Pas encore de compte ?{' '}
          <Link to="/inscription" className="link">
            Créer mon dossier
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}

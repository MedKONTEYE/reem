import { useState } from 'react';
import { Icon } from './Icon.jsx';

/** Construit l'attribut aria-describedby en fonction de l'aide et de l'erreur. */
export function describeField(id, { error, hint } = {}) {
  const ids = [];
  if (hint) ids.push(`${id}-hint`);
  if (error) ids.push(`${id}-error`);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

/** Message d'erreur associé à un champ (jamais porté par la seule couleur). */
export function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={`${id}-error`} className="field-error">
      <Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />
      <span>{children}</span>
    </p>
  );
}

/**
 * Champ mot de passe avec bouton « afficher / masquer ».
 * Le bouton est un vrai bouton (44 × 44 px), utilisable au clavier et annoncé
 * par les lecteurs d'écran via aria-label et aria-pressed.
 */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete = 'current-password',
  error,
  hint,
  placeholder,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={describeField(id, { error, hint })}
          placeholder={placeholder}
          className="field-input pr-14"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 my-1 mr-1 flex w-11 items-center justify-center rounded-lg text-ink-600 transition-colors hover:bg-sand-100 hover:text-ink-900"
        >
          <Icon name={visible ? 'eye-off' : 'eye'} className="h-5 w-5" />
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      )}
      <FieldError id={id}>{error}</FieldError>
    </div>
  );
}

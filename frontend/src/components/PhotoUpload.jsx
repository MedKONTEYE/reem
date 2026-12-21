import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { Icon } from './Icon.jsx';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Téléversement de la photo de profil du membre connecté.
 * La photo est recadrée et ré-encodée côté serveur ; en cas de carte déjà
 * délivrée, une réémission par l'administration est nécessaire pour
 * mettre à jour le portrait imprimé sur la carte.
 */
export function PhotoUpload({ photoSrc = null, onUploaded }) {
  const inputRef = useRef(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [localPreview, setLocalPreview] = useState(null);
  const objectUrlRef = useRef(null);

  function releasePreview() {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }

  useEffect(() => releasePreview, []);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setSuccess(null);

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Format accepté : JPEG, PNG ou WebP.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('La photo ne peut pas dépasser 5 Mo.');
      return;
    }

    releasePreview();
    const previewUrl = URL.createObjectURL(file);
    objectUrlRef.current = previewUrl;
    setLocalPreview(previewUrl);
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const { data } = await api.post('/memberships/me/photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSuccess('Votre photo a été mise à jour.');
      onUploaded?.(data.data.membership);
    } catch (requestError) {
      releasePreview();
      setLocalPreview(null);
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  const previewSrc = localPreview ?? photoSrc;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="h-20 w-20 flex-none overflow-hidden rounded-2xl bg-sand-100 ring-1 ring-sand-200">
          {previewSrc ? (
            <img src={previewSrc} alt="Votre photo de profil actuelle" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-ink-600">
              <Icon name="camera" className="h-7 w-7" />
            </div>
          )}
        </div>
        <div>
          <p className="text-sm leading-relaxed text-ink-700">
            {photoSrc
              ? 'Cette photo est imprimée sur votre carte de membre.'
              : 'Ajoutez une photo récente : elle sera imprimée sur votre carte une fois votre adhésion validée.'}
          </p>
          <p className="mt-1 text-xs text-ink-600">JPEG, PNG ou WebP — 5 Mo maximum, recadrée automatiquement au format portrait.</p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error mt-4" role="alert">
          <Icon name="alert" className="mt-0.5 h-5 w-5 flex-none text-red-800" />
          <p>{error}</p>
        </div>
      )}
      {success && (
        <div className="alert alert-success mt-4" role="status">
          <Icon name="check-circle" className="mt-0.5 h-5 w-5 flex-none text-brand-800" />
          <p>{success}</p>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label="Choisir une photo de profil"
        onChange={handleFile}
      />
      <button
        type="button"
        className="btn-secondary mt-4"
        disabled={submitting}
        aria-busy={submitting}
        onClick={() => inputRef.current?.click()}
      >
        <Icon name="camera" className="h-4 w-4" />
        {submitting ? 'Téléversement…' : photoSrc ? 'Changer ma photo' : 'Ajouter ma photo'}
      </button>
    </div>
  );
}

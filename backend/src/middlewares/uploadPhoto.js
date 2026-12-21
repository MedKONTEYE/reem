import multer from 'multer';
import { AppError } from '../utils/AppError.js';
import { PHOTO_MIME_TYPES, PHOTO_MAX_BYTES } from '../services/photo.service.js';

/**
 * Téléversement d'une photo de profil (multipart, champ « photo »).
 * Le fichier reste en mémoire : il est décodé et ré-encodé par Sharp avant
 * toute écriture sur disque (voir photo.service).
 */
export const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PHOTO_MAX_BYTES, files: 1 },
  fileFilter(req, file, callback) {
    if (!PHOTO_MIME_TYPES.includes(file.mimetype)) {
      callback(AppError.unprocessable('Format accepté : JPEG, PNG ou WebP.', 'INVALID_PHOTO_TYPE'));
      return;
    }
    callback(null, true);
  },
}).single('photo');

/** Enveloppe le middleware pour traduire ses erreurs en AppError homogènes. */
export function handlePhotoUpload(req, res, next) {
  uploadPhoto(req, res, (error) => {
    if (!error) {
      if (!req.file) {
        return next(AppError.badRequest('Aucune photo transmise.', 'PHOTO_REQUIRED'));
      }
      return next();
    }
    if (error instanceof AppError) {
      return next(error);
    }
    if (error.code === 'LIMIT_FILE_SIZE') {
      return next(AppError.unprocessable('La photo ne peut pas dépasser 5 Mo.', 'PHOTO_TOO_LARGE'));
    }
    if (error instanceof multer.MulterError || error.name === 'MulterError') {
      return next(AppError.badRequest('Téléversement de photo invalide.', 'INVALID_PHOTO_UPLOAD'));
    }
    return next(error);
  });
}

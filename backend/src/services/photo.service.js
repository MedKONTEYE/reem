import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { uploadRoot, resolveStoragePath } from '../utils/storage.js';
import { recordAudit } from './auth.service.js';

export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_SIZE = 720;

/**
 * Traite une photo de profil : décodage (rejet des fichiers trompeurs),
 * recadrage carré centré, ré-encodage JPEG. Aucun octet d'origine n'est
 * conservé tel quel, ce qui neutralise les charges cachées dans les métadonnées.
 */
export async function processProfilePhoto(memberId, inputBuffer, actorUserId, req = null) {
  const found = await prisma.member.findUnique({
    where: { id: memberId },
    select: { id: true, photoFileId: true },
  });
  if (!found) throw AppError.notFound('Dossier de membre introuvable.', 'MEMBER_NOT_FOUND');

  let processed;
  try {
    processed = await sharp(inputBuffer, {
      // Refuse les images géantes (bombes de décompression) avant décodage.
      limitInputPixels: 40_000_000,
      sequentialRead: true,
      failOn: 'error',
    })
      .rotate()
      .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover', position: 'attention' })
      .jpeg({ quality: 86 })
      .toBuffer();
  } catch {
    throw AppError.unprocessable('Cette image est illisible ou corrompue.', 'INVALID_IMAGE');
  }

  const dir = path.join(uploadRoot(), 'members', memberId);
  await fs.mkdir(dir, { recursive: true });
  const fileName = `photo-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.jpg`;
  const storageKey = path.join('members', memberId, fileName).split(path.sep).join('/');
  await fs.writeFile(path.join(dir, fileName), processed);

  const previousFileId = found.photoFileId;

  const fileObject = await prisma.fileObject.create({
    data: {
      storageKey,
      originalName: 'photo-de-profil.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: processed.length,
      checksum: crypto.createHash('sha256').update(processed).digest('hex'),
      access: 'MEMBERS',
      uploadedById: actorUserId,
    },
  });

  await prisma.member.update({
    where: { id: memberId },
    data: { photoFileId: fileObject.id, photoUpdatedAt: new Date(), photoVisible: true },
  });

  // Ancienne photo : suppression best-effort (le dossier membre pointe déjà la nouvelle).
  if (previousFileId && previousFileId !== fileObject.id) {
    try {
      const previous = await prisma.fileObject.findUnique({ where: { id: previousFileId } });
      if (previous) {
        await prisma.fileObject.delete({ where: { id: previousFileId } });
        await fs.unlink(resolveStoragePath(previous.storageKey)).catch(() => {});
      }
    } catch {
      // Nettoyage non critique : la référence en base est déjà à jour.
    }
  }

  await recordAudit({
    actorId: actorUserId,
    action: 'MEMBER_PHOTO_UPDATED',
    entityType: 'member',
    entityId: memberId,
    req,
  });

  return { fileObject, buffer: processed };
}

/** Lit la photo courante d'un membre (contrôles d'accès faits par l'appelant). */
export async function readMemberPhoto(memberId) {
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    include: { profilePhoto: true },
  });
  if (!member?.profilePhoto) {
    throw AppError.notFound('Aucune photo pour ce membre.', 'PHOTO_NOT_FOUND');
  }
  const buffer = await fs.readFile(resolveStoragePath(member.profilePhoto.storageKey));
  return { buffer, mimeType: member.profilePhoto.mimeType, member };
}

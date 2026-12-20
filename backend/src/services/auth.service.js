import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env, isProd } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { parseDurationToMs } from '../utils/duration.js';
import {
  ACCESS_COOKIE,
  SESSION_IDLE_TIMEOUT_CODE,
  isSessionIdleExpired,
  sessionIdleTimeoutMs,
  sessionIdleTimeoutMessage,
  sessionLastActivityAt,
} from '../middlewares/authenticate.js';

/**
 * Service d'authentification.
 *
 * Principes :
 *   - le mot de passe n'est jamais stocké ni journalisé ;
 *   - le jeton d'accès (JWT, 15 min) ne vit que dans un cookie httpOnly ;
 *   - le jeton de rafraîchissement est opaque, aléatoire, stocké uniquement
 *     sous forme de SHA-256 en base et renouvelé à chaque usage ;
 *   - une session révoquée ne peut plus produire de jeton d'accès ;
 *   - une session inactive depuis plus de SESSION_IDLE_TIMEOUT_MINUTES
 *     minutes (15 par défaut) est révoquée : ni le jeton d'accès ni le
 *     refresh ne peuvent la relancer. Toute requête authentifiée et le
 *     signal POST /auth/activity rafraîchissent cette horloge.
 */

export {
  ACCESS_COOKIE,
  SESSION_IDLE_TIMEOUT_CODE,
  isSessionIdleExpired,
  sessionIdleTimeoutMs,
  sessionIdleTimeoutMessage,
  sessionLastActivityAt,
};
export const REFRESH_COOKIE = 'reem_rt';

/** Informations de session exposées au client (délai d'inactivité, dernière activité). */
export function idleSessionInfo(lastActivityAt = null) {
  return {
    idleTimeoutMinutes: env.SESSION_IDLE_TIMEOUT_MINUTES,
    idleTimeoutMs: sessionIdleTimeoutMs(),
    ...(lastActivityAt ? { lastActivityAt: new Date(lastActivityAt).toISOString() } : {}),
  };
}

const REFRESH_COOKIE_PATH = '/api/auth';
const DAY_MS = 86_400_000;

const ARGON_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 19_456, // 19 MiB — recommandation OWASP 2024
  timeCost: 2,
  parallelism: 1,
});

// ---------------------------------------------------------------------------
// Mots de passe
// ---------------------------------------------------------------------------

export function hashPassword(password) {
  return argon2.hash(password, ARGON_OPTIONS);
}

export async function verifyPassword(hash, password) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/**
 * Calcule un hachage factice lorsque le compte n'existe pas, afin que le temps
 * de réponse ne permette pas de deviner si une adresse est enregistrée.
 */
let dummyHashPromise = null;
export async function burnPasswordTime(password) {
  dummyHashPromise ??= argon2.hash(crypto.randomBytes(32).toString('hex'), ARGON_OPTIONS);
  const dummy = await dummyHashPromise;
  await verifyPassword(dummy, password);
}

// ---------------------------------------------------------------------------
// Jetons et cookies
// ---------------------------------------------------------------------------

const randomToken = () => crypto.randomBytes(48).toString('base64url');

export const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

export function hashIp(ip) {
  return sha256(`${ip ?? 'unknown'}:${env.COOKIE_SECRET}`);
}

export function signAccessToken(userId, sessionId) {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    jwtid: sessionId,
    issuer: 'reem',
    audience: 'reem-web',
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

function cookieBase() {
  return {
    httpOnly: true,
    secure: isProd,
    // En production, le front (Vercel) et l'API (Render) sont sur des domaines
    // différents : SameSite=None est nécessaire pour que les cookies soient
    // envoyés lors des requêtes cross-site authentifiées (avec Secure).
    sameSite: isProd ? 'none' : 'lax',
  };
}

function accessCookieOptions() {
  return {
    ...cookieBase(),
    path: '/',
    maxAge: parseDurationToMs(env.ACCESS_TOKEN_TTL, 15 * 60_000),
  };
}

function refreshCookieOptions() {
  return {
    ...cookieBase(),
    path: REFRESH_COOKIE_PATH,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * DAY_MS,
  };
}

export function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie(ACCESS_COOKIE, accessToken, accessCookieOptions());
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
}

export function clearAuthCookies(res) {
  const { maxAge: _accessMaxAge, ...access } = accessCookieOptions();
  const { maxAge: _refreshMaxAge, ...refresh } = refreshCookieOptions();
  res.clearCookie(ACCESS_COOKIE, access);
  res.clearCookie(REFRESH_COOKIE, refresh);
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export async function createSession(userId, req) {
  const refreshToken = randomToken();
  const now = new Date();

  // Ménage opportuniste : évite d'accumuler les sessions expirées.
  await prisma.session.deleteMany({ where: { userId, expiresAt: { lt: now } } });

  const session = await prisma.session.create({
    data: {
      userId,
      refreshTokenHash: sha256(refreshToken),
      userAgent: req.get('user-agent')?.slice(0, 255) ?? null,
      ipHash: hashIp(req.ip),
      // L'ouverture de session est la première activité de l'horloge d'inactivité.
      lastUsedAt: now,
      expiresAt: new Date(now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS),
    },
    select: { id: true },
  });

  return { session, refreshToken };
}

export async function rotateSession(session, req) {
  const refreshToken = randomToken();
  const now = new Date();
  const previousHash = session.refreshTokenHash;

  // Rotation atomique : si un autre appel a déjà fait tourner le jeton entre
  // la lecture et l'écriture, on révoque la session par précaution.
  const result = await prisma.session.updateMany({
    where: { id: session.id, refreshTokenHash: previousHash, revokedAt: null },
    data: {
      previousRefreshTokenHash: previousHash,
      refreshTokenHash: sha256(refreshToken),
      lastUsedAt: now,
      expiresAt: new Date(now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS),
      userAgent: req.get('user-agent')?.slice(0, 255) ?? null,
      ipHash: hashIp(req.ip),
    },
  });

  if (result.count === 0) {
    await revokeSession(session.id);
    throw AppError.unauthorized('Session expirée. Reconnectez-vous.', 'SESSION_EXPIRED');
  }

  return refreshToken;
}

export function findSessionByRefreshToken(refreshToken) {
  const tokenHash = sha256(refreshToken);
  return prisma.session.findFirst({
    where: {
      OR: [{ refreshTokenHash: tokenHash }, { previousRefreshTokenHash: tokenHash }],
    },
    include: {
      user: { select: { id: true, status: true, deletedAt: true } },
    },
  });
}

/** Marque la session comme active maintenant (signal d'activité du client). */
export async function touchSessionActivity(sessionId, at = new Date()) {
  if (sessionId) {
    await prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { lastUsedAt: at },
    });
  }
  return at;
}

export async function revokeSession(sessionId) {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// ---------------------------------------------------------------------------
// Profil
// ---------------------------------------------------------------------------

function userSelect() {
  return {
    id: true,
    email: true,
    status: true,
    mustChangePassword: true,
    emailVerifiedAt: true,
    lastLoginAt: true,
    createdAt: true,
    deletedAt: true,
    member: {
      select: {
        id: true,
        memberNumber: true,
        firstName: true,
        lastName: true,
        level: true,
        institution: true,
        fieldOfStudy: true,
        academicYear: true,
        locationType: true,
        city: true,
        country: true,
        status: true,
        joinedYear: true,
        validatedAt: true,
        photoFileId: true,
        photoVisible: true,
        photoUpdatedAt: true,
      },
    },
    userRoles: {
      where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      select: {
        role: {
          select: {
            key: true,
            label: true,
            permissions: { select: { permission: { select: { key: true } } } },
          },
        },
      },
    },
  };
}

export function loadUserProfile(userId) {
  return prisma.user.findUnique({ where: { id: userId }, select: userSelect() });
}

/** Représentation sûre : aucun hachage, aucun compteur de sécurité. */
export function serializeUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    status: user.status,
    emailVerified: Boolean(user.emailVerifiedAt),
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    member: user.member
      ? {
          id: user.member.id,
          memberNumber: user.member.memberNumber,
          firstName: user.member.firstName,
          lastName: user.member.lastName,
          level: user.member.level,
          institution: user.member.institution,
          fieldOfStudy: user.member.fieldOfStudy,
          academicYear: user.member.academicYear,
          locationType: user.member.locationType,
          city: user.member.city,
          country: user.member.country,
          status: user.member.status,
          joinedYear: user.member.joinedYear,
          validatedAt: user.member.validatedAt,
          hasPhoto: Boolean(user.member.photoFileId),
          photoVisible: user.member.photoVisible,
          photoUpdatedAt: user.member.photoUpdatedAt,
        }
      : null,
    roles: user.userRoles.map((item) => ({ key: item.role.key, label: item.role.label })),
    permissions: [
      ...new Set(
        user.userRoles.flatMap((item) =>
          item.role.permissions.map((permission) => permission.permission.key),
        ),
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// Numéro de membre
// ---------------------------------------------------------------------------

const MEMBER_NUMBER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Numérotation provisoire : REEM-<année>-<6 caractères non ambigus>.
 * Un identifiant aléatoire évite d'exposer l'ordre chronologique des adhésions
 * et le nombre total de membres. Le format définitif relève du bureau.
 */
export function generateMemberNumber(year) {
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let index = 0; index < bytes.length; index += 1) {
    suffix += MEMBER_NUMBER_ALPHABET[bytes[index] % MEMBER_NUMBER_ALPHABET.length];
  }
  return `REEM-${year}-${suffix}`;
}

export async function findAvailableMemberNumber(tx, year) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = generateMemberNumber(year);
    const existing = await tx.member.findUnique({
      where: { memberNumber: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw AppError.internal('Impossible de générer un numéro de membre unique.');
}

// ---------------------------------------------------------------------------
// Journal d'audit
// ---------------------------------------------------------------------------

/**
 * Écrit une trace d'audit sans jamais échouer la requête principale.
 * Les adresses IP sont hachées (jamais stockées en clair).
 */
export async function recordAudit({ actorId = null, action, entityType = 'auth', entityId = null, req = null, metadata = null }) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        ipHash: req ? hashIp(req.ip) : null,
        userAgent: req?.get('user-agent')?.slice(0, 255) ?? null,
        metadata: metadata ?? undefined,
      },
    });
  } catch (error) {
    logger.warn({ err: error, action }, 'audit.write_failed');
  }
}

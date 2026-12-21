import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { ok, created, noContent } from '../utils/http.js';
import {
  REFRESH_COOKIE,
  burnPasswordTime,
  clearAuthCookies,
  createSession,
  findAvailableMemberNumber,
  findSessionByRefreshToken,
  hashPassword,
  idleSessionInfo,
  isSessionIdleExpired,
  loadUserProfile,
  recordAudit,
  revokeSession,
  rotateSession,
  serializeUser,
  setAuthCookies,
  sha256,
  signAccessToken,
  touchSessionActivity,
  verifyPassword,
} from '../services/auth.service.js';
import { SESSION_IDLE_TIMEOUT_CODE, sessionIdleTimeoutMessage } from '../middlewares/authenticate.js';

const LOCK_MS = () => env.AUTH_LOCK_MINUTES * 60_000;

const STATUS_MESSAGES = {
  PENDING: 'Compte en attente de validation par le bureau du REEM.',
  SUSPENDED: 'Compte suspendu. Contactez le bureau du REEM.',
  DISABLED: 'Ce compte a été désactivé.',
};

function profileOrFail(user) {
  if (!user || user.deletedAt) {
    throw AppError.unauthorized('Compte introuvable.', 'ACCOUNT_NOT_FOUND');
  }
  return serializeUser(user);
}

// ---------------------------------------------------------------------------
// POST /auth/register
// ---------------------------------------------------------------------------
export const register = asyncHandler(async (req, res) => {
  const data = req.body;

  const existing = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (existing) {
    throw AppError.conflict('Un compte existe déjà avec cette adresse électronique.', 'EMAIL_ALREADY_USED');
  }

  const role = await prisma.role.findUnique({ where: { key: 'MEMBRE' }, select: { id: true } });
  if (!role) {
    throw AppError.internal('Le rôle MEMBRE est absent. Exécutez le seed de la base.');
  }

  const passwordHash = await hashPassword(data.password);

  let userId;
  try {
    userId = await prisma.$transaction(async (tx) => {
      const memberNumber = await findAvailableMemberNumber(tx, data.joinedYear);
      const user = await tx.user.create({
        data: {
          email: data.email,
          passwordHash,
          // Le compte est utilisable immédiatement ; c'est l'adhésion (Member)
          // qui reste PENDING jusqu'à validation par le bureau.
          status: 'ACTIVE',
          // L'inscription ouvre directement une session : c'est une connexion.
          lastLoginAt: new Date(),
          member: {
            create: {
              memberNumber,
              firstName: data.firstName,
              lastName: data.lastName,
              phone: data.phone,
              level: data.level,
              institution: data.institution ?? null,
              fieldOfStudy: data.fieldOfStudy ?? null,
              academicYear: data.academicYear ?? null,
              locationType: data.locationType,
              city: data.city ?? null,
              country: data.country ?? 'Sénégal',
              joinedYear: data.joinedYear,
              status: 'PENDING',
            },
          },
          userRoles: { create: { roleId: role.id } },
        },
        select: { id: true },
      });

      // Toute inscription ouvre une demande d'adhésion en attente :
      // aucune carte ne peut être délivrée avant validation administrative.
      const createdMember = await tx.member.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      await tx.membershipRequest.create({
        data: { memberId: createdMember.id, type: 'INITIAL', status: 'PENDING' },
      });

      return user.id;
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw AppError.conflict('Un compte existe déjà avec cette adresse électronique.', 'EMAIL_ALREADY_USED');
    }
    throw error;
  }

  const { session, refreshToken } = await createSession(userId, req);
  setAuthCookies(res, {
    accessToken: signAccessToken(userId, session.id),
    refreshToken,
  });

  await recordAudit({ actorId: userId, action: 'AUTH_REGISTERED', req });

  const profile = profileOrFail(await loadUserProfile(userId));
  return created(res, { user: profile, session: idleSessionInfo() });
});

// ---------------------------------------------------------------------------
// POST /auth/login
// ---------------------------------------------------------------------------
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Verrouillage de la ligne utilisateur pendant la vérification et la mise à
  // jour du compteur : des tentatives parallèles ne peuvent pas contourner le
  // seuil de verrouillage (pas de read-modify-write concurrent).
  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE email = ${email} FOR UPDATE`;

    const user = await tx.user.findUnique({
      where: { email },
      select: {
        id: true,
        status: true,
        passwordHash: true,
        failedLoginCount: true,
        lockedUntil: true,
        deletedAt: true,
      },
    });

    if (!user || user.deletedAt) return { kind: 'unknown' };

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      return { kind: 'locked', userId: user.id, lockedUntil: user.lockedUntil };
    }

    const valid = await verifyPassword(user.passwordHash, password);

    if (!valid) {
      const attempts = user.failedLoginCount + 1;
      const shouldLock = attempts >= env.AUTH_MAX_FAILED_ATTEMPTS;

      await tx.user.update({
        where: { id: user.id },
        data: shouldLock
          ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MS()) }
          : { failedLoginCount: attempts },
      });
      return { kind: 'bad', userId: user.id, attempts, shouldLock };
    }

    if (user.status !== 'ACTIVE') {
      return { kind: 'inactive', status: user.status };
    }

    await tx.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    return { kind: 'ok', userId: user.id };
  });

  // Compte inconnu : on consomme le même temps de calcul qu'un compte réel.
  if (outcome.kind === 'unknown') {
    await burnPasswordTime(password);
    await recordAudit({ action: 'AUTH_LOGIN_FAILED', req, metadata: { reason: 'unknown_account' } });
    throw AppError.unauthorized('Adresse électronique ou mot de passe incorrect.', 'INVALID_CREDENTIALS');
  }

  if (outcome.kind === 'locked') {
    const now = Date.now();
    const minutes = Math.max(1, Math.ceil((outcome.lockedUntil.getTime() - now) / 60_000));
    await recordAudit({ actorId: outcome.userId, action: 'AUTH_LOGIN_BLOCKED', req });
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      `Trop de tentatives échouées. Réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''} ou contactez le bureau du REEM.`,
    );
  }

  if (outcome.kind === 'bad') {
    await recordAudit({
      actorId: outcome.userId,
      action: 'AUTH_LOGIN_FAILED',
      req,
      metadata: { reason: 'bad_password', attempts: outcome.attempts },
    });

    if (outcome.shouldLock) {
      throw new AppError(
        423,
        'ACCOUNT_LOCKED',
        `Trop de tentatives échouées. Le compte est verrouillé pendant ${env.AUTH_LOCK_MINUTES} minutes.`,
      );
    }

    throw AppError.unauthorized('Adresse électronique ou mot de passe incorrect.', 'INVALID_CREDENTIALS');
  }

  if (outcome.kind === 'inactive') {
    throw AppError.forbidden(
      STATUS_MESSAGES[outcome.status] ?? 'Ce compte n’est pas actif.',
      `ACCOUNT_${outcome.status}`,
    );
  }

  const { session, refreshToken } = await createSession(outcome.userId, req);
  setAuthCookies(res, {
    accessToken: signAccessToken(outcome.userId, session.id),
    refreshToken,
  });

  await recordAudit({ actorId: outcome.userId, action: 'AUTH_LOGIN', req });

  const profile = profileOrFail(await loadUserProfile(outcome.userId));
  return ok(res, { user: profile, session: idleSessionInfo() });
});

// ---------------------------------------------------------------------------
// POST /auth/refresh
// ---------------------------------------------------------------------------
export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    throw AppError.unauthorized('Session expirée. Reconnectez-vous.', 'SESSION_EXPIRED');
  }

  const session = await findSessionByRefreshToken(token);
  const now = new Date();

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= now ||
    !session.user ||
    session.user.deletedAt
  ) {
    clearAuthCookies(res);
    throw AppError.unauthorized('Session expirée. Reconnectez-vous.', 'SESSION_EXPIRED');
  }

  // Réutilisation d'un ancien refresh token (déjà tourné) : le jeton est
  // probablement volé ou rejoué. On révoque immédiatement toute la session.
  if (session.refreshTokenHash !== sha256(token)) {
    await revokeSession(session.id);
    clearAuthCookies(res);
    await recordAudit({ actorId: session.user.id, action: 'AUTH_REFRESH_TOKEN_REUSE', req });
    throw AppError.unauthorized('Session expirée. Reconnectez-vous.', 'SESSION_EXPIRED');
  }

  // Inactivité prolongée : un refresh token encore valide dans son délai
  // absolu (7 jours) ne relance pas une session inactive depuis trop longtemps.
  if (isSessionIdleExpired(session, now)) {
    await revokeSession(session.id);
    clearAuthCookies(res);
    await recordAudit({ actorId: session.user.id, action: 'AUTH_SESSION_IDLE_TIMEOUT', req });
    throw AppError.unauthorized(sessionIdleTimeoutMessage(), SESSION_IDLE_TIMEOUT_CODE);
  }

  if (session.user.status !== 'ACTIVE') {
    await revokeSession(session.id);
    clearAuthCookies(res);
    throw AppError.forbidden(
      STATUS_MESSAGES[session.user.status] ?? 'Ce compte n’est pas actif.',
      `ACCOUNT_${session.user.status}`,
    );
  }

  // Rotation systématique : un ancien refresh token rejoué est refusé.
  const refreshToken = await rotateSession(session, req);
  setAuthCookies(res, {
    accessToken: signAccessToken(session.user.id, session.id),
    refreshToken,
  });

  const profile = profileOrFail(await loadUserProfile(session.user.id));
  return ok(res, { user: profile, session: idleSessionInfo() });
});

// ---------------------------------------------------------------------------
// POST /auth/activity
// ---------------------------------------------------------------------------
/**
 * Signal d'activité du client : l'utilisateur est présent devant l'écran
 * (souris, clavier, tactile) mais n'a émis aucun appel API récemment.
 * Sans ce signal, l'horloge d'inactivité serveur prendrait les requêtes
 * authentifiées comme seule preuve d'activité.
 */
export const activity = asyncHandler(async (req, res) => {
  const at = await touchSessionActivity(req.auth.sessionId);
  return ok(res, { session: idleSessionInfo(at) });
});

// ---------------------------------------------------------------------------
// POST /auth/logout
// ---------------------------------------------------------------------------
export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];

  if (token) {
    const session = await prisma.session.findUnique({
      where: { refreshTokenHash: sha256(token) },
      select: { id: true, userId: true, revokedAt: true },
    });
    if (session && !session.revokedAt) {
      await revokeSession(session.id);
      await recordAudit({ actorId: session.userId, action: 'AUTH_LOGOUT', req });
    }
  }

  clearAuthCookies(res);
  return noContent(res);
});

// ---------------------------------------------------------------------------
// GET /auth/me
// ---------------------------------------------------------------------------
export const me = asyncHandler(async (req, res) => {
  const profile = profileOrFail(await loadUserProfile(req.auth.userId));
  return ok(res, { user: profile, session: idleSessionInfo() });
});

// ---------------------------------------------------------------------------
// POST /auth/change-password
// ---------------------------------------------------------------------------
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await prisma.user.findUnique({
    where: { id: req.auth.userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) {
    throw AppError.unauthorized('Compte introuvable.', 'ACCOUNT_NOT_FOUND');
  }

  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) {
    await recordAudit({ actorId: user.id, action: 'AUTH_PASSWORD_CHANGE_FAILED', req });
    throw AppError.badRequest('Le mot de passe actuel est incorrect.', 'INVALID_CURRENT_PASSWORD');
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false },
    }),
    // Les autres sessions sont révoquées ; la session courante reste active.
    prisma.session.updateMany({
      where: {
        userId: user.id,
        revokedAt: null,
        ...(req.auth.sessionId ? { id: { not: req.auth.sessionId } } : {}),
      },
      data: { revokedAt: new Date() },
    }),
  ]);

  await recordAudit({ actorId: user.id, action: 'AUTH_PASSWORD_CHANGED', req });

  return ok(res, { message: 'Mot de passe mis à jour. Les autres sessions ont été déconnectées.' });
});

import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';

export const ACCESS_COOKIE = 'reem_at';

/** Code renvoyé quand la session est close pour inactivité prolongée. */
export const SESSION_IDLE_TIMEOUT_CODE = 'SESSION_IDLE_TIMEOUT';

// Écriture de `lastUsedAt` au plus une fois par minute et par session :
// l'horloge d'inactivité reste précise à la minute près sans écrire en base
// à chaque requête authentifiée.
const SESSION_TOUCH_THROTTLE_MS = 60_000;

export function sessionIdleTimeoutMs() {
  return env.SESSION_IDLE_TIMEOUT_MINUTES * 60_000;
}

/** Dernière activité connue : dernier usage, sinon création de la session. */
export function sessionLastActivityAt(session) {
  return session?.lastUsedAt ?? session?.createdAt ?? null;
}

/**
 * Une session est expirée pour inactivité lorsque son dernier usage (requête
 * authentifiée, renouvellement ou signal d'activité du client) remonte à plus
 * de `SESSION_IDLE_TIMEOUT_MINUTES` minutes (15 par défaut).
 */
export function isSessionIdleExpired(session, now = new Date()) {
  const lastActivity = sessionLastActivityAt(session);
  if (!lastActivity) return false;
  return now.getTime() - new Date(lastActivity).getTime() > sessionIdleTimeoutMs();
}

export function sessionIdleTimeoutMessage() {
  return `Session expirée pour inactivité (${env.SESSION_IDLE_TIMEOUT_MINUTES} minutes). Reconnectez-vous.`;
}

/**
 * Vérifie le jeton d'accès (en-tête Authorization: Bearer ... ou cookie
 * httpOnly), puis recharge l'utilisateur et sa session en base pour que :
 *   - une déconnexion ou un changement de mot de passe prenne effet immédiatement ;
 *   - une suspension soit appliquée sans attendre l'expiration du jeton ;
 *   - les rôles et permissions reflètent toujours l'état réel.
 *
 * req.auth = { userId, sessionId, roles, permissions, memberId, memberStatus }
 */
export async function authenticate(req, res, next) {
  const header = req.get('authorization');
  const bearer = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const token = bearer || req.cookies?.[ACCESS_COOKIE];

  if (!token) {
    return next(AppError.unauthorized('Jeton d’accès manquant.'));
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: 'reem',
      audience: 'reem-web',
    });
  } catch (error) {
    const code = error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
    return next(AppError.unauthorized('Session expirée ou invalide.', code));
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        status: true,
        deletedAt: true,
        member: { select: { id: true, status: true } },
        userRoles: {
          where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
          select: {
            role: {
              select: {
                key: true,
                permissions: { select: { permission: { select: { key: true } } } },
              },
            },
          },
        },
      },
    });

    if (!user || user.deletedAt) {
      throw AppError.unauthorized('Compte introuvable.', 'ACCOUNT_NOT_FOUND');
    }

    if (user.status !== 'ACTIVE') {
      throw AppError.forbidden(
        user.status === 'SUSPENDED'
          ? 'Compte suspendu. Contactez le bureau du REEM.'
          : 'Compte en attente de validation.',
        `ACCOUNT_${user.status}`,
      );
    }

    // Le jeton d'accès porte l'identifiant de session (jti). Vérifier son état
    // rend la déconnexion et la révocation immédiates, sans attendre 15 minutes.
    if (payload.jti) {
      const session = await prisma.session.findUnique({
        where: { id: payload.jti },
        select: { id: true, userId: true, revokedAt: true, expiresAt: true, lastUsedAt: true, createdAt: true },
      });

      if (
        !session ||
        session.userId !== user.id ||
        session.revokedAt ||
        session.expiresAt <= new Date()
      ) {
        // eslint-disable-next-line no-console
        console.log('DIAG-SESSION-EXPIRED', process.pid, req.originalUrl, JSON.stringify(session), new Date().toISOString());
        throw AppError.unauthorized('Session close. Reconnectez-vous.', 'SESSION_EXPIRED');
      }

      // Inactivité prolongée : la session est révoquée définitivement, le
      // refresh token ne peut donc pas la relancer.
      if (isSessionIdleExpired(session)) {
        // eslint-disable-next-line no-console
        console.log('DIAG-IDLE', process.pid, req.originalUrl, JSON.stringify(session), new Date().toISOString());
        await prisma.session.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw AppError.unauthorized(sessionIdleTimeoutMessage(), SESSION_IDLE_TIMEOUT_CODE);
      }

      // Toute requête authentifiée compte comme une activité : on rafraîchit
      // l'horloge d'inactivité (au plus une fois par minute).
      const lastActivity = sessionLastActivityAt(session);
      if (!lastActivity || Date.now() - new Date(lastActivity).getTime() > SESSION_TOUCH_THROTTLE_MS) {
        // eslint-disable-next-line no-console
        console.log('DIAG-TOUCH-FIRE', process.pid, req.originalUrl, session.id, 'last=', lastActivity?.toISOString?.() ?? lastActivity, 'created=', session.createdAt?.toISOString?.() ?? session.createdAt, 'now=', new Date().toISOString());
        try {
          await prisma.session.updateMany({
            where: { id: session.id, revokedAt: null },
            data: { lastUsedAt: new Date() },
          });
        } catch {
          // Le marquage d'activité est best-effort : il ne doit pas bloquer la requête.
        }
      }
    }

    const roles = user.userRoles.map((item) => item.role.key);
    const permissions = [
      ...new Set(
        user.userRoles.flatMap((item) => item.role.permissions.map((p) => p.permission.key)),
      ),
    ];

    req.auth = {
      userId: user.id,
      sessionId: payload.jti ?? null,
      memberId: user.member?.id ?? null,
      memberStatus: user.member?.status ?? null,
      roles,
      permissions,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

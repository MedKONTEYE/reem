import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { ok, created, paginated } from '../utils/http.js';
import { prisma } from '../config/prisma.js';
import { findAvailableMemberNumber, hashPassword, recordAudit } from '../services/auth.service.js';

/**
 * Administration des comptes utilisateurs (permission `users:manage`).
 * Droits : créer, modifier (email, statut, rôles), bloquer/débloquer,
 * réinitialiser le mot de passe, supprimer (désactivation définitive en base :
 * suppression logique avec révocation immédiate des sessions).
 */

const userInclude = {
  member: {
    select: {
      id: true,
      memberNumber: true,
      firstName: true,
      lastName: true,
      status: true,
      level: true,
      institution: true,
    },
  },
  userRoles: {
    where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    select: { role: { select: { key: true, label: true } } },
  },
};

export function serializeAdminUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    emailVerified: Boolean(user.emailVerifiedAt),
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    deletedAt: user.deletedAt ?? null,
    roles: (user.userRoles ?? []).map((item) => ({ key: item.role.key, label: item.role.label })),
    member: user.member
      ? {
          id: user.member.id,
          memberNumber: user.member.memberNumber,
          firstName: user.member.firstName,
          lastName: user.member.lastName,
          status: user.member.status,
          level: user.member.level,
          institution: user.member.institution,
        }
      : null,
  };
}

async function loadAdminUser(id) {
  return prisma.user.findFirst({
    where: { id, deletedAt: null },
    include: userInclude,
  });
}

async function requireUser(id) {
  const user = await loadAdminUser(id);
  if (!user) throw AppError.notFound('Utilisateur introuvable.', 'USER_NOT_FOUND');
  return user;
}

async function resolveRoles(roleKeys) {
  const unique = [...new Set(roleKeys)];
  const roles = await prisma.role.findMany({ where: { key: { in: unique } }, select: { id: true, key: true } });
  const found = new Set(roles.map((role) => role.key));
  const unknown = unique.filter((key) => !found.has(key));
  if (unknown.length > 0) {
    throw AppError.badRequest(`Rôle(s) inconnu(s) : ${unknown.join(', ')}`, 'UNKNOWN_ROLE');
  }
  return roles;
}

async function revokeAllSessions(userId) {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

function assertNotSelf(req, targetId, message) {
  if (req.auth.userId === targetId) {
    throw AppError.forbidden(message, 'SELF_ACTION_FORBIDDEN');
  }
}

function isSuperAdmin(req) {
  return Boolean(req.auth?.roles?.includes('SUPER_ADMIN'));
}

function targetHasSuperAdmin(targetUser) {
  return (targetUser.userRoles ?? []).some((item) => item.role.key === 'SUPER_ADMIN');
}

/** Seul un Super administrateur peut gérer un compte Super administrateur. */
function assertCanManageTarget(req, targetUser) {
  if (targetHasSuperAdmin(targetUser) && !isSuperAdmin(req)) {
    throw AppError.forbidden(
      'Seul un Super administrateur peut agir sur un compte Super administrateur.',
      'SUPER_ADMIN_REQUIRED',
    );
  }
}

/** Seul un Super administrateur peut attribuer le rôle Super administrateur. */
function assertCanGrantRoles(req, roleKeys) {
  if (roleKeys?.includes('SUPER_ADMIN') && !isSuperAdmin(req)) {
    throw AppError.forbidden(
      'Seul un Super administrateur peut attribuer le rôle Super administrateur.',
      'SUPER_ADMIN_REQUIRED',
    );
  }
}

async function assertAnotherActiveSuperAdminExists(targetId) {
  const others = await prisma.user.count({
    where: {
      deletedAt: null,
      status: 'ACTIVE',
      id: { not: targetId },
      userRoles: {
        some: {
          role: { key: 'SUPER_ADMIN' },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      },
    },
  });
  if (others === 0) {
    throw AppError.conflict(
      'Impossible de retirer, désactiver ou supprimer le dernier Super administrateur actif.',
      'LAST_SUPER_ADMIN',
    );
  }
}

async function assertNotLastSuperAdmin(targetUser, nextRoleKeys) {
  if (!targetHasSuperAdmin(targetUser) || nextRoleKeys.includes('SUPER_ADMIN')) return;
  await assertAnotherActiveSuperAdminExists(targetUser.id);
}

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

/** GET /users */
export const listUsers = asyncHandler(async (req, res) => {
  const { status, role, search, page, limit } = req.query;

  let memberUserIds = null;
  if (search) {
    const matches = await prisma.member.findMany({
      where: {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { memberNumber: { contains: search, mode: 'insensitive' } },
        ],
      },
      select: { userId: true },
    });
    memberUserIds = matches.map((member) => member.userId);
  }

  const where = {
    deletedAt: null,
    ...(status ? { status } : {}),
    ...(role
      ? {
          userRoles: {
            some: {
              role: { key: role },
              OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            },
          },
        }
      : {}),
    ...(search
      ? { OR: [{ email: { contains: search, mode: 'insensitive' } }, { id: { in: memberUserIds } }] }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: userInclude,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return paginated(res, {
    items: items.map(serializeAdminUser),
    total,
    page,
    limit,
  });
});

/** GET /users/:id */
export const getUser = asyncHandler(async (req, res) => {
  const user = await requireUser(req.params.id);
  return ok(res, { user: serializeAdminUser(user) });
});

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

/** POST /users */
export const createUser = asyncHandler(async (req, res) => {
  const { email, password, roles: roleKeys, createMember, member: memberData } = req.body;

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw AppError.conflict('Un compte existe déjà avec cette adresse électronique.', 'EMAIL_ALREADY_USED');
  }

  assertCanGrantRoles(req, roleKeys);
  const roles = await resolveRoles(roleKeys);
  const passwordHash = await hashPassword(password);

  const userId = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        status: 'ACTIVE',
        mustChangePassword: true,
        userRoles: { create: roles.map((role) => ({ roleId: role.id })) },
      },
      select: { id: true },
    });

    if (createMember && memberData) {
      const joinedYear = memberData.joinedYear ?? new Date().getFullYear();
      const memberNumber = await findAvailableMemberNumber(tx, joinedYear);
      const member = await tx.member.create({
        data: {
          userId: user.id,
          memberNumber,
          firstName: memberData.firstName,
          lastName: memberData.lastName,
          phone: memberData.phone,
          level: memberData.level,
          institution: memberData.institution ?? null,
          fieldOfStudy: memberData.fieldOfStudy ?? null,
          specialty: memberData.specialty ?? null,
          academicYear: memberData.academicYear ?? null,
          locationType: memberData.locationType ?? 'MISSIRAH',
          city: memberData.city ?? null,
          country: memberData.country ?? 'Sénégal',
          joinedYear,
          status: 'PENDING',
        },
        select: { id: true },
      });
      await tx.membershipRequest.create({
        data: { memberId: member.id, type: 'INITIAL', status: 'PENDING' },
      });
    }

    return user.id;
  });

  await recordAudit({
    actorId: req.auth.userId,
    action: 'USER_CREATED',
    entityType: 'user',
    entityId: userId,
    req,
    metadata: { roles: roleKeys, createdMember: Boolean(createMember) },
  });

  const user = await loadAdminUser(userId);
  return created(res, { user: serializeAdminUser(user) });
});

// ---------------------------------------------------------------------------
// Modification (email, statut, rôles)
// ---------------------------------------------------------------------------

/** PATCH /users/:id */
export const updateUser = asyncHandler(async (req, res) => {
  const target = await requireUser(req.params.id);
  assertCanManageTarget(req, target);
  const { email, status, roles: roleKeys } = req.body;

  if (email && email !== target.email) {
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw AppError.conflict('Un compte existe déjà avec cette adresse électronique.', 'EMAIL_ALREADY_USED');
    }
  }

  if (status && status !== 'ACTIVE') {
    assertNotSelf(req, target.id, 'Vous ne pouvez pas bloquer ou désactiver votre propre compte.');
    if (target.status === 'ACTIVE' && targetHasSuperAdmin(target)) {
      await assertAnotherActiveSuperAdminExists(target.id);
    }
  }

  let roles = null;
  if (roleKeys) {
    assertNotSelf(req, target.id, 'Vous ne pouvez pas modifier vos propres rôles.');
    assertCanGrantRoles(req, roleKeys);
    await assertNotLastSuperAdmin(target, roleKeys);
    roles = await resolveRoles(roleKeys);
  }

  const changed = [];
  await prisma.$transaction(async (tx) => {
    const data = {};
    if (email) { data.email = email; changed.push('email'); }
    if (status) { data.status = status; changed.push('status'); }
    if (Object.keys(data).length > 0) {
      await tx.user.update({ where: { id: target.id }, data });
    }
    if (roles) {
      await tx.userRole.deleteMany({ where: { userId: target.id } });
      await tx.userRole.createMany({
        data: roles.map((role) => ({ userId: target.id, roleId: role.id })),
      });
      changed.push('roles');
    }
  });

  if (status && status !== 'ACTIVE') {
    await revokeAllSessions(target.id);
  }

  await recordAudit({
    actorId: req.auth.userId,
    action: 'USER_UPDATED',
    entityType: 'user',
    entityId: target.id,
    req,
    metadata: { changed, status: status ?? undefined, roles: roleKeys ?? undefined },
  });

  return ok(res, { user: serializeAdminUser(await loadAdminUser(target.id)) });
});

// ---------------------------------------------------------------------------
// Blocage / déblocage
// ---------------------------------------------------------------------------

/** POST /users/:id/block */
export const blockUser = asyncHandler(async (req, res) => {
  const target = await requireUser(req.params.id);
  assertCanManageTarget(req, target);
  assertNotSelf(req, target.id, 'Vous ne pouvez pas bloquer votre propre compte.');

  if (target.status !== 'SUSPENDED') {
    if (target.status === 'ACTIVE' && targetHasSuperAdmin(target)) {
      await assertAnotherActiveSuperAdminExists(target.id);
    }
    await prisma.user.update({ where: { id: target.id }, data: { status: 'SUSPENDED' } });
    await revokeAllSessions(target.id);
  }

  await recordAudit({
    actorId: req.auth.userId,
    action: 'USER_BLOCKED',
    entityType: 'user',
    entityId: target.id,
    req,
    metadata: { reason: req.body?.reason ?? null },
  });

  return ok(res, { user: serializeAdminUser(await loadAdminUser(target.id)) });
});

/** POST /users/:id/unblock */
export const unblockUser = asyncHandler(async (req, res) => {
  const target = await requireUser(req.params.id);
  assertCanManageTarget(req, target);

  if (target.status !== 'ACTIVE') {
    await prisma.user.update({
      where: { id: target.id },
      data: { status: 'ACTIVE', failedLoginCount: 0, lockedUntil: null },
    });
  }

  await recordAudit({
    actorId: req.auth.userId,
    action: 'USER_UNBLOCKED',
    entityType: 'user',
    entityId: target.id,
    req,
  });

  return ok(res, { user: serializeAdminUser(await loadAdminUser(target.id)) });
});

// ---------------------------------------------------------------------------
// Suppression (logique) et réinitialisation du mot de passe
// ---------------------------------------------------------------------------

/** DELETE /users/:id — suppression logique : compte désactivé, sessions révoquées. */
export const deleteUser = asyncHandler(async (req, res) => {
  const target = await requireUser(req.params.id);
  assertCanManageTarget(req, target);
  assertNotSelf(req, target.id, 'Vous ne pouvez pas supprimer votre propre compte.');
  await assertNotLastSuperAdmin(target, []);

  const now = new Date();
  await prisma.user.update({
    where: { id: target.id },
    data: { deletedAt: now, status: 'DISABLED' },
  });
  await revokeAllSessions(target.id);

  await recordAudit({
    actorId: req.auth.userId,
    action: 'USER_DELETED',
    entityType: 'user',
    entityId: target.id,
    req,
  });

  return ok(res, { deleted: true, id: target.id });
});

/** POST /users/:id/password — réinitialisation par l'administrateur. */
export const resetUserPassword = asyncHandler(async (req, res) => {
  const target = await requireUser(req.params.id);
  assertCanManageTarget(req, target);
  const passwordHash = await hashPassword(req.body.newPassword);

  await prisma.user.update({
    where: { id: target.id },
    data: { passwordHash, mustChangePassword: true, failedLoginCount: 0, lockedUntil: null },
  });
  await revokeAllSessions(target.id);

  await recordAudit({
    actorId: req.auth.userId,
    action: 'USER_PASSWORD_RESET',
    entityType: 'user',
    entityId: target.id,
    req,
  });

  return ok(res, {
    message: 'Mot de passe réinitialisé. L’utilisateur devra le changer à sa prochaine connexion ; toutes ses sessions ont été fermées.',
  });
});

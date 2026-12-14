import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

/**
 * Seed minimal et idempotent : rôles, permissions et compte super administrateur.
 *
 * Ce script n'introduit AUCUNE règle métier ou électorale : les conditions
 * d'éligibilité, les montants de cotisation et les modes de scrutin restent
 * à décider par le bureau du REEM (voir documentation/DECISIONS.md).
 *
 * Exécution : npm run db:seed -w backend
 */

const prisma = new PrismaClient();

const PERMISSIONS = [
  // Membres
  ['members:read', 'Consulter les membres', 'members'],
  ['members:create', 'Créer un membre', 'members'],
  ['members:update', 'Modifier un membre', 'members'],
  ['members:validate', 'Valider ou suspendre une adhésion', 'members'],
  ['members:delete', 'Supprimer ou anonymiser un membre', 'members'],

  // Adhésions & cartes de membre
  ['cards:read', 'Consulter les cartes de membre', 'memberships'],
  ['cards:manage', 'Suspendre, révoquer ou réémettre une carte', 'memberships'],

  // Rôles
  ['roles:manage', 'Gérer les rôles et permissions', 'roles'],
  ['users:manage', 'Gérer les comptes utilisateurs (ajouter, modifier, bloquer, supprimer, réinitialiser)', 'users'],

  // Communication
  ['announcements:read', 'Consulter les publications', 'announcements'],
  ['announcements:write', 'Rédiger une publication', 'announcements'],
  ['announcements:publish', 'Publier ou archiver une publication', 'announcements'],
  ['announcements:delete', 'Supprimer une publication', 'announcements'],
  ['announcements:moderate', 'Modérer les commentaires', 'announcements'],

  // Événements
  ['events:read', 'Consulter les événements', 'events'],
  ['events:write', 'Créer et modifier un événement', 'events'],
  ['events:manage_participants', 'Gérer les participants', 'events'],

  // Documentation
  ['documents:read', 'Consulter la bibliothèque', 'documents'],
  ['documents:write', 'Ajouter ou modifier un document', 'documents'],
  ['documents:manage_access', 'Définir les droits d’accès aux documents', 'documents'],

  // Opportunités
  ['opportunities:read', 'Consulter les opportunités', 'opportunities'],
  ['opportunities:write', 'Publier une opportunité', 'opportunities'],

  // Finances
  ['finance:read', 'Consulter la situation financière', 'finance'],
  ['finance:write', 'Enregistrer un paiement ou une cotisation', 'finance'],
  ['finance:validate', 'Valider un paiement', 'finance'],

  // Élections
  ['elections:read', 'Consulter les élections', 'elections'],
  ['elections:manage', 'Créer et paramétrer une élection', 'elections'],
  ['elections:candidacies_review', 'Valider ou rejeter les candidatures', 'elections'],
  ['elections:voters_manage', 'Gérer la liste des électeurs', 'elections'],
  ['elections:open', 'Ouvrir une élection ou les candidatures', 'elections'],
  ['elections:close', 'Clôturer un scrutin', 'elections'],
  ['elections:results_publish', 'Publier les résultats officiels', 'elections'],
  ['elections:results_audit', 'Auditer le scrutin et les bulletins', 'elections'],
  ['candidacies:submit', 'Déposer sa propre candidature', 'elections'],

  // Réclamations
  ['complaints:create', 'Déposer une réclamation', 'complaints'],
  ['complaints:manage', 'Instruire une réclamation', 'complaints'],

  // Rapports
  ['reports:read', 'Consulter les statistiques', 'reports'],
  ['reports:export', 'Exporter des rapports PDF / Excel', 'reports'],

  // Paramétrage
  ['settings:manage', 'Modifier les paramètres de la plateforme', 'settings'],
  ['audit:read', 'Consulter le journal d’audit', 'audit'],
  ['notifications:manage', 'Envoyer des notifications', 'notifications'],
];

const ALL = PERMISSIONS.map(([key]) => key);

const ROLE_DEFINITIONS = [
  {
    key: 'SUPER_ADMIN',
    label: 'Super administrateur',
    description: 'Gestion complète de la plateforme et des accès.',
    permissions: ALL,
  },
  {
    key: 'PRESIDENT',
    label: 'Président',
    description: 'Supervision de la vie associative.',
    permissions: [
      'members:read',
      'cards:read',
      'announcements:read',
      'announcements:write',
      'announcements:publish',
      'announcements:moderate',
      'events:read',
      'events:write',
      'events:manage_participants',
      'documents:read',
      'documents:write',
      'opportunities:read',
      'opportunities:write',
      'finance:read',
      'elections:read',
      'reports:read',
      'reports:export',
      'complaints:manage',
      'notifications:manage',
      'audit:read',
    ],
  },
  {
    key: 'SECRETAIRE_GENERAL',
    label: 'Secrétaire général',
    description: 'Gestion administrative et des membres.',
    permissions: [
      'members:read',
      'members:create',
      'members:update',
      'members:validate',
      'cards:read',
      'cards:manage',
      'announcements:read',
      'announcements:write',
      'announcements:publish',
      'announcements:moderate',
      'events:read',
      'events:write',
      'events:manage_participants',
      'documents:read',
      'documents:write',
      'documents:manage_access',
      'opportunities:read',
      'reports:read',
      'notifications:manage',
    ],
  },
  {
    key: 'TRESORIER',
    label: 'Trésorier',
    description: 'Gestion financière et des cotisations.',
    permissions: [
      'members:read',
      'finance:read',
      'finance:write',
      'finance:validate',
      'reports:read',
      'reports:export',
      'notifications:manage',
    ],
  },
  {
    key: 'ADMINISTRATEUR',
    label: 'Administrateur',
    description: 'Gestion quotidienne des contenus de la plateforme.',
    permissions: [
      'members:read',
      'members:update',
      'cards:read',
      'announcements:read',
      'announcements:write',
      'announcements:publish',
      'announcements:moderate',
      'announcements:delete',
      'events:read',
      'events:write',
      'events:manage_participants',
      'documents:read',
      'documents:write',
      'opportunities:read',
      'opportunities:write',
      'notifications:manage',
      'reports:read',
    ],
  },
  {
    key: 'COMMISSION_ELECTORALE',
    label: 'Commission électorale',
    description: 'Organisation et supervision des élections.',
    permissions: [
      'members:read',
      'elections:read',
      'elections:manage',
      'elections:candidacies_review',
      'elections:voters_manage',
      'elections:open',
      'elections:close',
      'elections:results_publish',
      'elections:results_audit',
      'complaints:manage',
      'reports:read',
      'reports:export',
      'audit:read',
    ],
  },
  {
    key: 'CANDIDAT',
    label: 'Candidat',
    description: 'Gestion de sa candidature et de sa campagne.',
    permissions: ['elections:read', 'candidacies:submit', 'announcements:read', 'events:read'],
  },
  {
    key: 'MEMBRE',
    label: 'Membre',
    description: 'Consultation, participation et vote.',
    permissions: [
      'announcements:read',
      'events:read',
      'documents:read',
      'opportunities:read',
      'elections:read',
      'complaints:create',
    ],
  },
];

const SETTINGS = [
  {
    key: 'organization.name',
    value: 'Rassemblement des Élèves et Étudiants de Missirah',
    description: 'Nom officiel de l’association.',
  },
  {
    key: 'organization.acronym',
    value: 'REEM',
    description: 'Sigle officiel.',
  },
  {
    key: 'organization.city',
    value: 'Missirah',
    description: 'Ville de rattachement.',
  },
  {
    key: 'organization.country',
    value: 'Sénégal',
    description: 'Pays de rattachement.',
  },
  {
    key: 'app.locale',
    value: 'fr',
    description: 'Langue par défaut de l’interface.',
  },
];

async function main() {
  console.log('Seed REEM — démarrage…');

  // 1. Permissions
  for (const [key, label, module] of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      update: { label, module },
      create: { key, label, module },
    });
  }
  console.log(`  ${PERMISSIONS.length} permissions synchronisées.`);

  // 2. Rôles + rattachement des permissions
  const permissionRows = await prisma.permission.findMany({ select: { id: true, key: true } });
  const permissionIdByKey = new Map(permissionRows.map((row) => [row.key, row.id]));

  for (const definition of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { key: definition.key },
      update: { label: definition.label, description: definition.description },
      create: {
        key: definition.key,
        label: definition.label,
        description: definition.description,
        isSystem: true,
      },
    });

    const validKeys = definition.permissions.filter((key) => permissionIdByKey.has(key));
    if (validKeys.length !== definition.permissions.length) {
      const unknown = definition.permissions.filter((key) => !permissionIdByKey.has(key));
      throw new Error(`Permissions inconnues pour ${definition.key} : ${unknown.join(', ')}`);
    }

    // On resynchronise : ajout des manquantes, retrait des obsolètes.
    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id, permissionId: { notIn: validKeys.map((key) => permissionIdByKey.get(key)) } },
    });
    await prisma.rolePermission.createMany({
      data: validKeys.map((key) => ({ roleId: role.id, permissionId: permissionIdByKey.get(key) })),
      skipDuplicates: true,
    });
  }
  console.log(`  ${ROLE_DEFINITIONS.length} rôles synchronisés.`);

  // 3. Paramètres non controversés
  for (const setting of SETTINGS) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: { description: setting.description },
      create: setting,
    });
  }
  console.log(`  ${SETTINGS.length} paramètres initialisés.`);

  // 4. Super administrateur
  const email = (process.env.SEED_SUPERADMIN_EMAIL ?? 'admin@reem-missirah.sn').toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD;

  if (!password || password.length < 12) {
    throw new Error(
      'SEED_SUPERADMIN_PASSWORD est absent ou trop court (12 caractères minimum). Définissez-le dans backend/.env.',
    );
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456, // 19 MiB — recommandation OWASP 2024
    timeCost: 2,
    parallelism: 1,
  });

  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      mustChangePassword: true,
    },
  });

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: 'SUPER_ADMIN' } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
    update: {},
    create: { userId: admin.id, roleId: adminRole.id },
  });

  console.log(`  Super administrateur prêt : ${email} (mot de passe à changer au premier login).`);
  console.log('Seed terminé.');
}

main()
  .catch((error) => {
    console.error('Échec du seed :', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

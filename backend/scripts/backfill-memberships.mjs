import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

/**
 * Rattrapage pour les dossiers créés avant le module adhésions/cartes :
 * chaque membre en attente sans demande reçoit une demande INITIALE
 * en attente d'examen par l'administration.
 * Idempotent : peut être relancé sans effet.
 */
const prisma = new PrismaClient();

async function main() {
  const pending = await prisma.member.findMany({
    where: { status: 'PENDING', membershipRequests: { none: {} } },
    select: { id: true, memberNumber: true },
  });

  for (const member of pending) {
    await prisma.membershipRequest.create({
      data: { memberId: member.id, type: 'INITIAL', status: 'PENDING' },
    });
    console.log(`  Demande créée pour ${member.memberNumber}`);
  }

  console.log(`Rattrapage terminé : ${pending.length} demande(s) créée(s).`);
}

main()
  .catch((error) => {
    console.error('Échec du rattrapage :', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

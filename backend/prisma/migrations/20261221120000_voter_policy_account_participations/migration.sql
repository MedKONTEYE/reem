-- CreateEnum
CREATE TYPE "VoterPolicy" AS ENUM ('VOTER_LIST', 'ALL_ACCOUNTS', 'MEMBER_CARD');

-- AlterTable
ALTER TABLE "elections" ADD COLUMN "voterPolicy" "VoterPolicy" NOT NULL DEFAULT 'VOTER_LIST';

-- AlterTable : la participation est désormais rattachée au compte (userId)
-- pour permettre aux comptes sans dossier de membre de voter.
ALTER TABLE "vote_participations" ADD COLUMN "userId" TEXT;

-- Backfill des participations existantes depuis le membre.
UPDATE "vote_participations" AS vp
SET "userId" = m."userId"
FROM "members" AS m
WHERE vp."memberId" = m."id";

ALTER TABLE "vote_participations" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "vote_participations" ALTER COLUMN "memberId" DROP NOT NULL;

-- DropForeignKey
ALTER TABLE "vote_participations" DROP CONSTRAINT "vote_participations_memberId_fkey";

-- DropIndex
DROP INDEX "vote_participations_electionId_memberId_key";

-- AddForeignKey
ALTER TABLE "vote_participations" ADD CONSTRAINT "vote_participations_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vote_participations" ADD CONSTRAINT "vote_participations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "vote_participations_userId_idx" ON "vote_participations"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "vote_participations_electionId_userId_key" ON "vote_participations"("electionId", "userId");

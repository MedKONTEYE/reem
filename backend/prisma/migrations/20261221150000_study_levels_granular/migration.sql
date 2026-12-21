-- Niveaux d'études détaillés : du primaire au doctorat.
-- Les anciennes valeurs agrégées sont rattachées au niveau terminal de leur cycle
-- (Licence -> L3, Master -> M2, Doctorat -> D2) ; BTS et AUTRE deviennent
-- AUTRES_PARCOURS. Le remplacement passe par un type texte intermédiaire pour
-- convertir les colonnes existantes sans perte.

-- CreateEnum
CREATE TYPE "StudyLevel_new" AS ENUM (
  'ELEMENTAIRE',
  'SIXIEME',
  'CINQUIEME',
  'QUATRIEME',
  'TROISIEME',
  'SECONDE',
  'PREMIERE',
  'TERMINALE',
  'LICENCE_1',
  'LICENCE_2',
  'LICENCE_3',
  'MASTER_1',
  'MASTER_2',
  'DOCTORAT_1',
  'DOCTORAT_2',
  'AUTRES_PARCOURS'
);

-- AlterTable : membres
ALTER TABLE "members" ALTER COLUMN "level" TYPE TEXT USING "level"::TEXT;

UPDATE "members"
SET "level" = CASE "level"
  WHEN 'LYCEE' THEN 'TERMINALE'
  WHEN 'BTS' THEN 'AUTRES_PARCOURS'
  WHEN 'LICENCE' THEN 'LICENCE_3'
  WHEN 'MASTER' THEN 'MASTER_2'
  WHEN 'DOCTORAT' THEN 'DOCTORAT_2'
  WHEN 'AUTRE' THEN 'AUTRES_PARCOURS'
  ELSE "level"
END;

ALTER TABLE "members"
  ALTER COLUMN "level" TYPE "StudyLevel_new"
  USING ("level"::"StudyLevel_new");

-- AlterTable : opportunités (niveau optionnel)
ALTER TABLE "opportunities" ALTER COLUMN "level" TYPE TEXT USING "level"::TEXT;

UPDATE "opportunities"
SET "level" = CASE "level"
  WHEN 'LYCEE' THEN 'TERMINALE'
  WHEN 'BTS' THEN 'AUTRES_PARCOURS'
  WHEN 'LICENCE' THEN 'LICENCE_3'
  WHEN 'MASTER' THEN 'MASTER_2'
  WHEN 'DOCTORAT' THEN 'DOCTORAT_2'
  WHEN 'AUTRE' THEN 'AUTRES_PARCOURS'
  ELSE "level"
END
WHERE "level" IS NOT NULL;

ALTER TABLE "opportunities"
  ALTER COLUMN "level" TYPE "StudyLevel_new"
  USING ("level"::"StudyLevel_new");

-- Remplace l'ancien type par le nouveau
DROP TYPE "StudyLevel";
ALTER TYPE "StudyLevel_new" RENAME TO "StudyLevel";

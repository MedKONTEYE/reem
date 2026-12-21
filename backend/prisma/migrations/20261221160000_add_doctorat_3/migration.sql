-- Ajoute le niveau Doctorat 3 (D3) aux niveaux d'études.
ALTER TYPE "StudyLevel" ADD VALUE IF NOT EXISTS 'DOCTORAT_3' BEFORE 'AUTRES_PARCOURS';

-- ===========================================================================
-- Vérifications d'intégrité de la base REEM
--
-- Usage (serveur XAMPP, port 3306) :
--   Get-Content scripts/verify-db.sql -Raw -Encoding UTF8 |
--     C:\xampp\mysql\bin\mysql.exe --protocol=TCP --host 127.0.0.1 --port 3306 -ureem -preem reem --table
--
-- Autre serveur : adapter le chemin du client et le port (3307 pour l'instance portable).
--
-- À exécuter avant chaque scrutin : les contrôles 2, 3 et 4 doivent être vides
-- ou conformes aux valeurs attendues. Ce script ne modifie aucune donnée.
-- ===========================================================================

SELECT '1. Tables métier (attendu : 32)' AS controle, COUNT(*) AS valeur
FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_name NOT LIKE '\_%';

-- Aucune colonne identifiante ne doit exister dans les tables de jetons et de bulletins.
SELECT '2. Colonnes identifiantes dans les tables anonymes (attendu : 0)' AS controle;
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN ('ballots', 'ballot_lines', 'voting_tokens')
  AND column_name IN ('memberId', 'userId', 'voterId');

-- Aucune clé étrangère ne doit relier bulletins/jetons à une identité.
SELECT '3. Clés étrangères interdites (attendu : 0)' AS controle;
SELECT table_name, column_name, referenced_table_name
FROM information_schema.key_column_usage
WHERE table_schema = DATABASE()
  AND referenced_table_name IS NOT NULL
  AND table_name IN ('ballots', 'ballot_lines', 'voting_tokens')
  AND referenced_table_name IN ('members', 'voters', 'vote_participations', 'users');

-- Contraintes d'unicité qui empêchent le double vote et le rejeu de jeton.
SELECT '4. Contraintes anti-double-vote' AS controle;
SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS colonnes
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND non_unique = 0
  AND table_name IN ('vote_participations', 'ballots', 'voting_tokens', 'voters')
  AND index_name <> 'PRIMARY'
GROUP BY table_name, index_name
ORDER BY table_name;

-- Réconciliation à effectuer après la clôture d'un scrutin :
--   SELECT (SELECT COUNT(*) FROM ballots WHERE electionId = '<id>') AS bulletins,
--          (SELECT COUNT(*) FROM vote_participations WHERE electionId = '<id>') AS participations;
-- Les deux valeurs doivent être égales, sinon incident majeur à documenter.

SELECT '5. Rôles et permissions' AS controle;
SELECT r.key AS role, COUNT(rp.permissionId) AS permissions
FROM roles r
LEFT JOIN role_permissions rp ON rp.roleId = r.id
GROUP BY r.key
ORDER BY r.key;

SELECT '6. Encodage des tables' AS controle;
SELECT table_name, table_collation
FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_name IN ('members', 'announcements', 'election_results');

# Sécurité et confidentialité du scrutin

Ce document décrit la conception retenue pour le module électoral, ce qu'elle garantit
réellement, et ce qu'elle ne garantit pas. Il est destiné à la commission électorale, au bureau
du REEM et à l'auditeur indépendant.

> **Principe de rédaction** : aucune promesse d'« anonymat absolu ». Un système de vote en ligne
> exécuté sur un serveur unique offre un anonymat **cryptographique applicatif**, pas un anonymat
> mathématique de bout en bout. La commission doit connaître et assumer cette limite.

---

## 1. Les quatre garanties et leur mécanisme

| Garantie | Mécanisme technique | Où c'est appliqué |
| --- | --- | --- |
| Un compte, un vote | Contrainte unique `(election_id, user_id)` sur `vote_participations` + transaction atomique ; éligibilité contrôlée selon `elections.voter_policy` | Base de données + service de vote |
| Confidentialité du choix | Bulletin sans `user_id`, jeton haché avec deux clés HMAC distinctes | `ballots`, `voting_tokens` |
| Transparence | Décompte automatique depuis `ballot_lines`, taux de participation calculable, procès-verbal | `election_results` |
| Intégrité | Bulletin non modifiable (aucune route de mise à jour), journal d'audit append-only, verrouillage du paramétrage | API + `audit_logs` |

---

## 2. Séparation en trois mondes

```
┌──────────────────────┐      ┌──────────────────────┐      ┌──────────────────────┐
│  1. IDENTITÉ         │      │  2. JETONS           │      │  3. BULLETINS        │
│  voters              │      │  voting_tokens       │      │  ballots             │
│  vote_participations │      │  token_hash          │      │  token_digest        │
│  → user_id           │      │  (aucun user_id)     │      │  (aucun user_id)     │
└──────────────────────┘      └──────────────────────┘      └──────────────────────┘
         │                                                              ▲
         │            aucune clé étrangère entre les trois              │
         └──────────────────────────────────────────────────────────────┘
```

Le jeton en clair n'existe que deux fois : dans la mémoire du serveur pendant la requête, et dans
la réponse remise à l'électeur sous forme de code de vérification. Il n'est **jamais** écrit en
base ni journalisé.

Dérivation :

```
token          ← 32 octets aléatoires (crypto.randomBytes), base64url
token_hash     = HMAC-SHA256(K_token,  "token:"  + token)   → voting_tokens
token_digest   = HMAC-SHA256(K_ballot, "ballot:" + token)   → ballots
receipt_code   = 16 premiers caractères hex de token_digest, groupés par 4
```

`K_token` et `K_ballot` sont deux clés **différentes** (contrôlé au démarrage : le serveur refuse
de démarrer si elles sont identiques). Les préfixes `token:` et `ballot:` assurent une séparation
de domaine : même sans changer de clé, les deux empreintes seraient distinctes.

Sans les deux clés, une personne disposant d'un export complet de la base ne peut pas :
- retrouver un jeton à partir de son empreinte (HMAC-SHA256, 256 bits) ;
- associer un bulletin à un jeton ;
- associer un bulletin à un membre.

---

## 3. Déroulement d'un vote (transaction unique)

```sql
BEGIN;

-- 1. Élection ouverte et dans la fenêtre de vote (verrou de lecture)
SELECT status, opens_at, closes_at FROM elections WHERE id = ? FOR UPDATE;
--    → si status <> 'VOTING_OPEN' ou hors fenêtre : ROLLBACK, 409

-- 2. Éligibilité du compte selon elections.voter_policy :
--    VOTER_LIST  : membre présent dans voters avec status = 'APPROVED' ;
--    ALL_ACCOUNTS: user actif (status = 'ACTIVE', deleted_at IS NULL) ;
--    MEMBER_CARD : member du user possédant une carte VALID non supplantée,
--                  non expirée, rattachée à une adhésion ACTIVE non expirée.
SELECT 1 FROM voters
 WHERE election_id = ? AND member_id = ? AND status = 'APPROVED'; -- (VOTER_LIST)

-- 3. Consommation du jeton : 0 ligne affectée ⇒ jeton inconnu, révoqué ou déjà utilisé
UPDATE voting_tokens
   SET consumed_at = NOW()
 WHERE election_id = ? AND token_hash = ? AND consumed_at IS NULL AND revoked_at IS NULL;
--    → si affected_rows = 0 : ROLLBACK, 409 VOTE_TOKEN_INVALID

-- 4. Marquage de la participation : l'unicité (election_id, user_id) bloque le double vote,
--    y compris si deux requêtes arrivent au même instant sur deux instances applicatives.
--    member_id est conservé en simple commodité statistique, sans lien avec le bulletin.
INSERT INTO vote_participations (id, election_id, user_id, member_id) VALUES (?, ?, ?, ?);
--    → violation d'unicité (P2002) : ROLLBACK, 409 ALREADY_VOTED

-- 5. Dépôt du bulletin anonyme
INSERT INTO ballots (id, election_id, token_digest, receipt_code) VALUES (?, ?, ?, ?);
INSERT INTO ballot_lines (id, ballot_id, position_id, candidate_id, rank) VALUES (...);

COMMIT;
```

**Pourquoi cet ordre ?** L'étape 4 échoue avant l'écriture du bulletin : un second vote ne peut pas
laisser de bulletin orphelin. L'étape 3 garantit qu'un jeton volé et rejoué est rejeté. Les
contraintes d'unicité font le travail même en cas de concurrence : aucun verrou applicatif n'est
nécessaire, PostgreSQL sérialise les insertions conflictuelles.

**Multi-postes** — l'électeur peut voter pour un ou plusieurs postes. Deux stratégies sont
possibles, à trancher par la commission :

- **Bulletin unique** (recommandé) : un seul `ballots` contenant plusieurs `ballot_lines`, déposé
  en une fois. L'interface conserve l'avancement localement (`sessionStorage`) pour permettre de
  revenir plus tard avant validation.
- **Bulletins successifs** : un dépôt par poste. Plus souple, mais multiplie les horodatages et
  donc le risque de corrélation temporelle.

Le schéma supporte les deux ; le mode est un paramètre de l'élection.

---

## 4. Modèle de menace

| Menace | Qui ? | Contre-mesure | Résiduel |
| --- | --- | --- | --- |
| Double vote par requêtes parallèles | Électeur techniquement avisé | Unicité base + transaction | Nul |
| Rejeu d'un jeton intercepté | Attaquant réseau | HTTPS, jeton à usage unique, expiration | Faible si HTTPS correctement configuré |
| Lecture des choix par un administrateur | Admin plateforme / DBA | Aucune jointure possible, aucune route d'export des bulletins | Voir §5 |
| Modification des bulletins après dépôt | Admin | Aucune route update/delete, audit | Faible |
| Suppression d'un bulletin pour fausser le résultat | Admin | Décompte = `COUNT(ballots)` après clôture, écart détecté ; audit | Détectable, non empêché |
| Bourrage d'urnes (inscription d'électeurs fictifs) | Commission compromise | Liste validée, journal d'audit, contrôle croisé avec `members` | Nécessite gouvernance |
| Achat de voix / contrainte sur l'électeur | Tiers | Vote à distance, code de vérification, signalement | Hors périmètre technique |
| Déni de service à la clôture | Attaquant | Rate limiting, hébergement, marge de temps | Faible |
| Fuite des clés HMAC | Admin / hébergeur | Clés hors base, coffre-fort, rotation par élection | Critique si compromise |

---

## 5. Limites assumées

1. **Corrélation temporelle.** Un bulletin porte un `submitted_at`. Si l'élection ne compte que
   quelques votants à une heure précise, un observateur ayant accès à la base peut rapprocher un
   bulletin d'un membre dont il connaît l'heure de connexion. Mitigations :
   - ne pas stocker d'horodatage de connexion corrélé dans les journaux applicatifs au moment du
     vote (le journal d'audit enregistre l'action, pas le contenu) ;
   - horodatages arrondis à un créneau de 15 minutes ancré sur `opensAt` (implémenté pour
     `vote_participations`, `voting_tokens` et `ballots`) ;
   - privilégier le bulletin unique multi-postes, qui réduit le nombre d'événements horodatés ;
   - pour un scrutin à fort enjeu, prévoir un mélange (mixnet) ou un chiffrement des bulletins.
2. **Confiance dans le serveur.** Le code applicatif voit le jeton et le bulletin dans la même
   requête. Un administrateur modifiant le code pourrait journaliser les deux. Contre-mesures :
   revue de code indépendante, déploiement à partir d'un commit signé, journal d'audit exporté
   vers un stockage externe, et idéalement séparation des rôles entre l'équipe technique et la
   commission.
3. **Custody des clés.** Si les clés HMAC sont stockées dans le même `.env` que la base, la
   séparation n'est que logique. Recommandation : les clés de scrutin sont générées **par
   élection**, remises à la commission (ou à l'auditeur) et injectées au moment du scrutin, puis
   détruites après le dépouillement. Le schéma actuel utilise des clés globales ; une évolution
   prévoit une table `election_keys` chiffrée par une clé maître détenue hors serveur.
4. **Client compromis.** Un navigateur infecté peut lire le choix avant envoi. Aucune solution
   serveur ne l'empêche.
5. **Pas de vérifiabilité de bout en bout.** L'électeur peut vérifier que son bulletin *existe*
   (via le code de réception), pas que son contenu a été compté sans altération. Une vraie
   vérifiabilité exigerait des bulletins chiffrés et un bulletin board public.

---

## 6. Contrôles applicatifs déjà implémentés (socle)

| Contrôle | Statut | Emplacement |
| --- | --- | --- |
| Mots de passe Argon2id (19 MiB, t=2) | Prêt (seed) | `prisma/seed.js`, module Auth phase 2 |
| Refus de démarrer avec secrets faibles ou identiques | Fait | `src/config/env.js` |
| Hachage des jetons à deux clés | Fait | `src/utils/voteToken.js` |
| Comparaison à temps constant | Fait | `src/utils/voteToken.js` |
| Journalisation sans données sensibles (redaction) | Fait | `src/config/logger.js` |
| Helmet, CORS restreint, rate limiting | Fait | `src/app.js`, `src/middlewares/rateLimits.js` |
| Validation stricte des entrées (Zod) | Fait | `src/middlewares/validate.js` |
| Authentification + rechargement des droits à chaque requête | Fait | `src/middlewares/authenticate.js` |
| Autorisation par permission | Fait | `src/middlewares/authorize.js` |
| Contraintes d'unicité anti-double-vote | Fait (schéma + service) | `prisma/schema.prisma`, `src/services/vote.service.js` |
| Dépôt du bulletin transactionnel (verrou élection + participation + jeton + bulletin) | Fait | `src/services/vote.service.js` |
| Validation des choix (candidat validé, poste, plafond, vote blanc/partiel) | Fait | `src/utils/scrutin.js`, `src/validators/elections.js` |
| Machine à états du scrutin et verrouillage de configuration | Fait | `src/utils/scrutin.js`, `src/services/election.service.js` |
| Corps électoral (import CSV, éligibilité, approbation/révocation) | Fait | `src/services/election.service.js` |
| Vérification du bulletin par code de reçu (sans contenu) | Fait | `src/services/vote.service.js` (`POST /elections/:id/receipts/verify`) |
| Décompte idempotent, réconciliation et publication conditionnée | Fait | `src/services/vote.service.js` (`tally`, `results/publish`) |
| Journal d'audit anonyme du vote (ni membre, ni choix, ni reçu) | Fait | `src/services/vote.service.js` |
| Politiques d'électorat : liste approuvée (défaut), tous comptes actifs, carte de membre valide | Fait | `prisma/schema.prisma`, `src/services/vote.service.js` |
| Candidatures : dépôt, modification, soumission, validation/rejet motivé, verrouillage | Fait | `src/services/candidacy.service.js`, `src/routes/candidacy.routes.js` |
| Interface web : liste des scrutins, bulletin de vote, vérification de reçu, résultats publiés | Fait | `frontend/src/pages/Elections.jsx`, `ElectionDetail.jsx`, `ElectionResults.jsx` |
| Réclamations | Phase 4 restante | non implémenté |
| Export PDF du procès-verbal | Phase 4 restante | non implémenté |
| Rotation des clés par élection | Évolution | non implémenté |

---

## 7. Procédure opérationnelle recommandée

### Avant le scrutin

1. La commission valide la liste des électeurs et l'exporte pour contrôle.
2. Un **scrutin blanc** est organisé avec des données de test : il doit produire exactement
   autant de bulletins que de votants, et zéro double vote.
3. Les clés `VOTE_TOKEN_HMAC_KEY` et `VOTE_BALLOT_HMAC_KEY` sont générées pour le scrutin :

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

   Elles sont conservées par au moins deux personnes distinctes de l'équipe de développement.
4. La configuration est verrouillée (`config_locked_at`) : plus aucune modification des postes ni
   du mode de scrutin sans décision tracée.

### Pendant le scrutin

5. Surveillance du taux de participation (nombre de `vote_participations`), sans jamais croiser
   avec les bulletins. Rappel : `ALL_ACCOUNTS` élargit l’électorat à tous les comptes actifs et
   `MEMBER_CARD` remplace la liste approuvée par la détention d’une carte valide ; ces choix
   doivent être décidés par la commission avant l’ouverture des candidatures et sont journalisés.
6. Toute anomalie technique fait l'objet d'une `complaint` de type `INCIDENT_TECHNIQUE`,
   horodatée. La suspension éventuelle est une décision de la commission, pas du système.

### Après la clôture

7. Le statut passe à `CLOSED` : plus aucun dépôt possible (vérifié en base, pas seulement en
   interface).
8. Réconciliation : `COUNT(ballots)` doit égaler `COUNT(vote_participations)` pour l'élection.
   Un écart est un incident majeur.
9. Décompte automatique, génération du procès-verbal, publication après validation.
10. Les clés de scrutin sont détruites ; les empreintes restent en base pour l'archivage.

---

## 8. Checklist de réception électorale

- [ ] Scrutin blanc effectué avec au moins 50 comptes de test.
- [ ] Tentative de double vote depuis deux sessions : rejetée avec `ALREADY_VOTED`.
- [ ] Tentative de rejeu d'un jeton consommé : rejetée avec `VOTE_TOKEN_INVALID`.
- [ ] Export SQL complet : aucune requête ne permet de joindre `voting_tokens` et `ballots`.
- [ ] Aucune route API ne retourne un `ballot` avec un identifiant de membre.
- [ ] Journal d'audit vérifié : aucune entrée ne contient de choix de vote ni de jeton.
- [ ] Compte administrateur : impossible de modifier ou supprimer un bulletin.
- [ ] Procès-verbal généré et signé par la commission.
- [ ] Audit indépendant réalisé par une personne extérieure à la commission.
- [ ] Sauvegarde chiffrée et test de restauration effectués avant le scrutin.

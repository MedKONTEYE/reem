# Modèle conceptuel de données — Plateforme REEM

Version 1.0 — décembre 2026
SGBD : MySQL 8.4 · compatible MariaDB 10.4 (XAMPP) · ORM : Prisma (`backend/prisma/schema.prisma`)

Le schéma comporte **32 tables**. Ce document présente le modèle par domaine, puis détaille les
règles structurantes — en particulier celles qui garantissent l'anonymat du vote.

---

## 1. Vue d'ensemble

| Domaine | Tables |
| --- | --- |
| Identité et accès | `users`, `sessions`, `roles`, `permissions`, `role_permissions`, `user_roles` |
| Membres | `members` |
| Fichiers | `files` |
| Communication | `announcements`, `announcement_attachments`, `comments`, `reactions` |
| Événements | `events`, `event_participants` |
| Documentation | `documents` |
| Opportunités | `opportunities` |
| Finances | `contributions`, `payments` |
| Élections — paramétrage | `elections`, `election_positions`, `candidate_lists` |
| Élections — candidatures | `candidates` |
| Élections — corps électoral | `voters`, `vote_participations` |
| Élections — jetons | `voting_tokens` |
| Élections — bulletins | `ballots`, `ballot_lines` |
| Élections — résultats | `election_results` |
| Réclamations | `complaints` |
| Transverse | `notifications`, `audit_logs`, `settings` |

---

## 2. Noyau : comptes, rôles et membres

```mermaid
erDiagram
    users ||--o| members : "possède un dossier"
    users ||--o{ sessions : "ouvre"
    users ||--o{ user_roles : "reçoit"
    roles ||--o{ user_roles : "attribué via"
    roles ||--o{ role_permissions : "contient"
    permissions ||--o{ role_permissions : "accordée par"
    members ||--o{ contributions : "doit"
    contributions ||--o{ payments : "réglée par"
    members ||--o{ event_participants : "participe"
    events ||--o{ event_participants : "accueille"
    files ||--o{ members : "justificatif"
    files ||--o{ documents : "support"
```

**Séparation `users` / `members`** — un compte (`users`) peut exister sans dossier d'adhésion
(`members`) : c'est le cas d'un administrateur technique ou d'un membre du bureau extérieur au
corps électoral. Inversement, l'adhésion porte les données académiques et le statut de validation,
tandis que le compte porte l'authentification et les rôles.

**Statuts** — `users.status` (`PENDING`, `ACTIVE`, `SUSPENDED`, `DISABLED`) et
`members.status` (`PENDING`, `ACTIVE`, `SUSPENDED`, `ARCHIVED`) sont indépendants.
Un membre suspendu conserve son compte mais perd l'accès aux contenus réservés.

**Rôles et permissions** — attribution many-to-many via `user_roles`, avec `scope` optionnel
(par exemple une commission limitée à une élection) et `expiresAt` pour les mandats à durée
déterminée. Les permissions sont nommées `domaine:action` (`members:validate`, `elections:open`).

---

## 3. Contenus, événements, finances

```mermaid
erDiagram
    users ||--o{ announcements : "rédige"
    announcements ||--o{ announcement_attachments : "joint"
    announcements ||--o{ comments : "reçoit"
    announcements ||--o{ reactions : "reçoit"
    users ||--o{ comments : "écrit"
    users ||--o{ reactions : "réagit"
    users ||--o{ events : "organise"
    users ||--o{ opportunities : "publie"
    users ||--o{ documents : "dépose"
```

Points de conception :

- **Unicité des réactions** : `reactions` porte une contrainte unique `(announcement_id, user_id)`,
  ce qui empêche un membre de réagir plusieurs fois à la même publication.
- **Publications** : `announcements.status` distingue brouillon, publié et archivé ; seul
  `PUBLISHED` assorti d'un `published_at` non nul est visible publiquement.
- **Documents** : `documents.access` (`PUBLIC`, `MEMBERS`, `RESTRICTED`) est vérifié à chaque
  téléchargement. Le fichier n'est jamais servi par un répertoire statique.
- **Cotisations** : `contributions` possède une contrainte unique `(member_id, year)`, une seule
  ligne par membre et par exercice. Les paiements multiples (acomptes) sont des lignes `payments`.
  Le statut de la cotisation est recalculé à partir de la somme des paiements confirmés.

---

## 4. Module électoral

### 4.1. Paramétrage d'une élection

```mermaid
erDiagram
    elections ||--o{ election_positions : "définit"
    elections ||--o{ candidate_lists : "accepte"
    elections ||--o{ candidates : "reçoit"
    election_positions ||--o{ candidates : "concerne"
    candidate_lists ||--o{ candidates : "regroupe"
```

| Table | Rôle | Champs structurants |
| --- | --- | --- |
| `elections` | Un scrutin | `mode`, `status`, dates de candidature et de vote, `eligibility_rules`, `config_locked_at` |
| `election_positions` | Postes à pourvoir | `order`, `seats`, `mode` (surcharge), `max_choices` |
| `candidate_lists` | Listes (mode LISTE) | `name`, `slogan`, `submitted_by_id` |
| `candidates` | Candidature individuelle | `position_id`, `user_id`, `status`, contenus de campagne, `locked_at` |

**Mode de scrutin (décision C)** — `elections.mode` fixe le mode par défaut
(`UNINOMINAL` ou `LISTE`). `election_positions.mode` peut le surcharger poste par poste, ce qui
autorise une élection mixte (président uninominal, bureau élu par liste). Une fois
`config_locked_at` renseigné à l'ouverture des candidatures, le mode et la liste des postes ne
sont plus modifiables : toute modification ultérieure passe par une décision tracée de la
commission, journalisée dans `audit_logs`.

**Unicité d'une candidature** — contrainte `(election_id, position_id, user_id)` : un membre ne
peut déposer qu'une candidature par poste. Le statut `WITHDRAWN` conserve la trace d'un retrait.

### 4.2. Corps électoral, jetons et bulletins

```mermaid
erDiagram
    elections ||--o{ voters : "autorise"
    members ||--o{ voters : "est électeur"
    elections ||--o{ voting_tokens : "émet"
    elections ||--o{ ballots : "reçoit"
    ballots ||--o{ ballot_lines : "contient"
    election_positions ||--o{ ballot_lines : "porte"
    candidates ||--o{ ballot_lines : "choisi"
    elections ||--o{ vote_participations : "trace"
    members ||--o{ vote_participations : "a voté"
    elections ||--o{ election_results : "produit"
```

> **Aucune arête ne relie `voters`, `voting_tokens` et `ballots`.** C'est la propriété
> fondamentale du modèle : l'identité, le jeton et le bulletin vivent dans trois graphes
> disjoints.

| Table | Contenu | Lien vers un membre ? |
| --- | --- | --- |
| `voters` | Qui est autorisé à voter, statut de validation | Oui (`member_id`) |
| `vote_participations` | Qui a déjà voté (booléen de fait) | Oui (`member_id`) |
| `voting_tokens` | Jetons à usage unique, stockés hachés | **Non** |
| `ballots` | Un bulletin anonyme | **Non** |
| `ballot_lines` | Les choix d'un bulletin | **Non** (via `ballot_id` seulement) |

**Contraintes d'intégrité**

- `voters (election_id, member_id)` unique → un électeur inscrit une seule fois.
- `vote_participations (election_id, member_id)` unique → un seul vote par élection,
  garanti au niveau base, y compris en cas de requêtes simultanées.
- `voting_tokens.token_hash` unique → un jeton ne peut être consommé deux fois.
- `ballots.token_digest` unique → un jeton ne peut produire deux bulletins.
- `ballot_lines (ballot_id, position_id, rank)` unique → cohérence du rang en cas de choix multiple.

**Anonymat** — le jeton est dérivé en deux empreintes HMAC avec deux clés distinctes
(`token_hash` pour la consommation, `token_digest` pour le bulletin). Ces clés ne sont pas en base :
elles proviennent de l'environnement ou d'un coffre-fort de secrets. Conséquence : même avec un
accès SQL complet, on ne peut pas joindre `voting_tokens` à `ballots`. Voir
[`SECURITE-SCRUTIN.md`](./SECURITE-SCRUTIN.md).

### 4.3. Résultats

`election_results` stocke, pour chaque `(election_id, position_id, candidate_id)`, le nombre de
voix, le pourcentage, le rang et l'élection éventuelle. Les résultats sont **recalculés** à partir
des `ballot_lines` puis figés ; ils ne sont jamais saisis à la main. La publication officielle
(`published_at`) est un acte distinct du calcul, réservé à la permission
`elections:results_publish`.

---

## 5. Réclamations, notifications, audit

```mermaid
erDiagram
    elections ||--o{ complaints : "concerne"
    users ||--o{ complaints : "dépose"
    users ||--o{ complaints : "instruit"
    users ||--o{ notifications : "reçoit"
    users ||--o{ audit_logs : "est l'auteur"
```

- `complaints.type` couvre la contestation de candidature, l'incident technique et la réclamation
  électorale. Une réclamation n'annule jamais un scrutin automatiquement : elle est instruite par
  la commission, dont la décision est horodatée et journalisée.
- `audit_logs` est append-only par convention applicative (aucune route de mise à jour ni de
  suppression). `metadata` (JSON) ne doit jamais contenir de choix de vote ni de jeton en clair.
- `notifications` est indexé sur `(user_id, read_at)` pour un compteur de non-lus efficace.

---

## 6. Règles transverses

1. **Identifiants** : cuid textuels, non devinables, jamais des entiers séquentiels exposés.
2. **Suppression** : les entités sensibles utilisent une suppression logique (`deleted_at`,
   `archived_at`) afin de préserver l'historique des mandats ; les données véritablement
   supprimées relèvent d'une procédure d'anonymisation.
3. **Horodatage** : tous les `DateTime` sont stockés en UTC ; l'affichage en heure de Dakar
   (GMT) est fait côté interface.
4. **Montants** : `Decimal(12,2)` et devise explicite (`XOF` par défaut). Aucun flottant pour
   l'argent.
5. **Fichiers** : `files.storage_key` pointe vers un répertoire hors racine web ; l'accès passe
   obligatoirement par une route contrôlée.
6. **Index** : chaque table porte les index nécessaires aux listes filtrées (statut, date,
   élection) plutôt que de reposer sur des scans complets.
7. **Encodage** : `utf8mb4` partout (noms, prénoms et textes accentués). Prisma applique
   `utf8mb4_unicode_ci` aux tables, indépendamment de la collation du serveur
   (`utf8mb4_0900_ai_ci`), ce qui garantit le même comportement sur MySQL 5.7, 8.x et MariaDB.
   Les comparaisons restent insensibles à la casse et aux accents, comme attendu pour la recherche
   de membres.

---

## 7. Écarts assumés par rapport au cahier des charges

| Cahier des charges | Implémentation | Raison |
| --- | --- | --- |
| 23 tables listées | 32 tables | Ajout de `sessions`, `files`, `comments`, `reactions`, `vote_participations`, `candidate_lists` et des jointures `role_permissions` / `user_roles` nécessaires au fonctionnement réel |
| « Le poste est marqué comme voté » | Suivi global `vote_participations` + état local côté client | Éviter qu'un horodatage par poste permette de réidentifier un votant |
| « Résultats infalsifiables » | Calcul automatique + journal d'audit + bulletin non modifiable | L'infalsifiabilité absolue exige un audit indépendant et une custody de clés, hors périmètre logiciel |

# Documentation de l'API — REEM

Version 0.1.0 · Base : `/api` · Format : JSON / UTF-8
En développement : `http://localhost:4000/api` (proxy Vite depuis `http://localhost:5173/api`)

---

## 1. Conventions générales

### Enveloppe de réponse

Succès :

```json
{
  "success": true,
  "data": { "…": "…" },
  "meta": { "total": 42, "page": 1, "limit": 20, "totalPages": 3, "hasNext": true }
}
```

Erreur :

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Les données envoyées sont invalides.",
    "details": [{ "field": "email", "message": "Adresse électronique invalide." }]
  },
  "requestId": "c1f0…"
}
```

`requestId` est également renvoyé dans l'en-tête `X-Request-Id`. Il permet de retrouver une erreur
dans les journaux du serveur sans exposer de données personnelles.

### Codes d'erreur applicatifs

| Code | HTTP | Signification |
| --- | --- | --- |
| `BAD_REQUEST` | 400 | Requête malformée |
| `UNAUTHORIZED` | 401 | Jeton absent |
| `TOKEN_EXPIRED` | 401 | Jeton expiré, renouveler |
| `INVALID_TOKEN` | 401 | Jeton falsifié |
| `INVALID_CREDENTIALS` | 401 | Adresse ou mot de passe incorrect |
| `SESSION_EXPIRED` | 401 | Session de rafraîchissement invalide ou expirée |
| `ACCOUNT_PENDING` | 403 | Compte en attente de validation |
| `ACCOUNT_SUSPENDED` | 403 | Compte suspendu |
| `ACCOUNT_DISABLED` | 403 | Compte désactivé |
| `CSRF_ORIGIN_FORBIDDEN` / `CSRF_CROSS_SITE` | 403 | Requête mutante d'origine non autorisée |
| `FORBIDDEN` / `MISSING_PERMISSION` | 403 | Permission manquante |
| `MEMBERSHIP_INACTIVE` | 403 | Adhésion non active |
| `NOT_FOUND` | 404 | Ressource inconnue |
| `ROUTE_NOT_FOUND` | 404 | Route inexistante |
| `DUPLICATE_VALUE` | 409 | Violation d'unicité |
| `EMAIL_ALREADY_USED` | 409 | Un compte existe déjà avec cette adresse |
| `ALREADY_VOTED` | 409 | Vote déjà enregistré pour cette élection |
| `VOTE_TOKEN_INVALID` | 409 | Jeton inconnu, révoqué ou consommé |
| `ELECTION_CLOSED` | 409 | Scrutin hors fenêtre de vote |
| `NOT_ELIGIBLE` | 403 | Membre absent de la liste électorale approuvée |
| `INVALID_CHOICE` | 422 | Candidat non validé, poste incohérent ou plafond dépassé |
| `INVALID_ELECTION_STATUS` | 409 | Transition de statut non autorisée |
| `ELECTION_LOCKED` | 409 | Configuration ou corps électoral figé |
| `RESULTS_NOT_PUBLISHED` | 403 | Résultats non encore publiés |
| `RESULTS_NOT_COMPUTED` | 409 | Décompte non calculé avant publication |
| `ELECTION_NOT_RECONCILED` | 409 | Bulletins et participations non concordants |
| `PAYLOAD_TOO_LARGE` | 413 | Corps ou fichier trop volumineux |
| `VALIDATION_ERROR` | 422 | Échec de validation Zod |
| `ACCOUNT_LOCKED` | 423 | Compte temporairement verrouillé après échecs |
| `RATE_LIMITED` | 429 | Trop de requêtes |
| `INTERNAL` | 500 | Erreur serveur |

### Pagination, tri, dates

- `?page=1&limit=20` — `limit` borné à 100.
- Champs de date au format ISO 8601 UTC (`2027-01-15T09:00:00.000Z`).
- Identifiants : cuid (chaîne de 25 caractères), jamais d'entiers séquentiels.

---

## 2. Authentification — implémentée

| Méthode | Route | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | — | Créer un compte + dossier d'adhésion (`PENDING`) et ouvrir la session |
| `POST` | `/auth/login` | — | Authentifier, poser les cookies `reem_at` et `reem_rt` |
| `POST` | `/auth/refresh` | cookie `reem_rt` | Renouveler l'accès et faire tourner le refresh token |
| `POST` | `/auth/logout` | cookie `reem_rt` | Révoquer la session et effacer les cookies |
| `POST` | `/auth/activity` | oui | Signaler une présence devant l'écran (remet à zéro l'horloge d'inactivité) |
| `GET` | `/auth/me` | oui | Profil, adhésion, rôles et permissions |
| `POST` | `/auth/change-password` | oui | Changer le mot de passe et révoquer les autres sessions |

**Réinitialisation** — `forgot-password` / `reset-password` ne sont pas encore exposés : ils
supposent un service d'envoi d'e-mails, qui sera branché en phase 2. En attendant, la
réinitialisation est assurée par le secrétariat général.

**Transport** — cookie `reem_at` (`httpOnly`, `Secure` en production, `SameSite=Lax`, 15 min).
Le renouvellement utilise `reem_rt` (opaque, 48 octets aléatoires, `Path=/api/auth`, 7 jours),
stocké **uniquement** sous forme de SHA-256 dans la table `sessions`. Un
`Authorization: Bearer <token>` reste accepté pour de futurs clients mobiles. Aucun jeton n'est
stocké dans `localStorage`.

**Rotation** — chaque `/auth/refresh` remplace le refresh token. Rejouer l'ancien token renvoie
`401 SESSION_EXPIRED`. Changer le mot de passe révoque toutes les autres sessions.

**Inactivité** — une session sans activité depuis plus de 15 minutes
(`SESSION_IDLE_TIMEOUT_MINUTES`, 15 par défaut) est révoquée côté serveur : l'accès comme le
renouvellement renvoient `401 SESSION_IDLE_TIMEOUT`, même si le refresh token n'a pas atteint
son délai absolu de 7 jours. Toute requête authentifiée, tout renouvellement et tout signal
`POST /auth/activity` (présence souris/clavier/tactile détectée par le client) remettent
l'horloge à zéro (`sessions.last_used_at`). Les réponses d'authentification exposent ce délai
dans `data.session.idleTimeoutMinutes`.

**Anti-CSRF** — les requêtes mutantes vérifient l'en-tête `Origin` (liste `CORS_ORIGIN`) et
`Sec-Fetch-Site`. `SameSite=Lax` complète la protection. Les clients non-navigateur (curl,
tests) sans en-tête `Origin` restent autorisés.

**Verrouillage** — `AUTH_MAX_FAILED_ATTEMPTS` (5 par défaut) échecs consécutifs bloquent le
compte pendant `AUTH_LOCK_MINUTES` (15 par défaut). Le décompte est par compte ; `authLimiter`
plafonne en plus les tentatives par IP. Les IP sont hachées avant écriture dans `audit_logs`.

### Exemple — inscription

```bash
curl -i -X POST http://localhost:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{
    "firstName": "Aminata", "lastName": "Diop",
    "email": "aminata.diop@exemple.sn", "phone": "+221 77 123 45 67",
    "level": "LICENCE_3", "institution": "UCAD", "fieldOfStudy": "Informatique",
    "academicYear": "2026-2027", "locationType": "DAKAR", "city": "Dakar",
    "country": "Sénégal", "joinedYear": 2026,
    "password": "MotDePasseSolide!2026", "acceptTerms": true
  }'
```

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "cmxn…",
      "email": "aminata.diop@exemple.sn",
      "status": "ACTIVE",
      "mustChangePassword": false,
      "member": {
        "memberNumber": "REEM-2026-AB12CD",
        "firstName": "Aminata",
        "lastName": "Diop",
        "status": "PENDING",
        "level": "LICENCE_3"
      },
      "roles": [{ "key": "MEMBRE", "label": "Membre" }],
      "permissions": ["announcements:read", "events:read", "documents:read", "…"]
    }
  }
}
```

Le compte est immédiatement utilisable ; **seul le dossier d'adhésion reste `PENDING`** jusqu'à
validation par le bureau. Le droit de vote est indépendant : il dépend de l'inscription dans la
liste des électeurs d'une élection (décision du bureau).

Niveaux d'études acceptés (`level`) : `ELEMENTAIRE`, `SIXIEME`, `CINQUIEME`, `QUATRIEME`,
`TROISIEME`, `SECONDE`, `PREMIERE`, `TERMINALE`, `LICENCE_1`, `LICENCE_2`, `LICENCE_3`,
`MASTER_1`, `MASTER_2`, `DOCTORAT_1`, `DOCTORAT_2`, `DOCTORAT_3`, `AUTRES_PARCOURS`. Le même ensemble
s'applique à `eligibility_rules.minLevel` des élections.

### Exemple — connexion

```bash
curl -i -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" -c cookies.txt \
  -d '{"email":"aminata.diop@exemple.sn","password":"MotDePasseSolide!2026"}'
```

Réponse `200` + `Set-Cookie: reem_at=…; HttpOnly; SameSite=Lax; Path=/` et
`Set-Cookie: reem_rt=…; HttpOnly; SameSite=Lax; Path=/api/auth`.

Erreurs : `401 INVALID_CREDENTIALS` (message générique), `423 ACCOUNT_LOCKED`,
`403 ACCOUNT_SUSPENDED`, `422 VALIDATION_ERROR`.

---

## 2bis. Adhésions et cartes de membre — implémenté

Cycle de vie : inscription → demande `INITIAL` en attente → validation par un administrateur
autorisé (`members:validate`) → adhésion active de **12 mois** + carte `VALID` générée
automatiquement. À l'échéance, l'adhésion et la carte passent en `EXPIRED` (balayage quotidien
et expiration paresseuse à chaque accès) ; le membre demande un renouvellement, validé par un
administrateur avant l'émission d'une nouvelle carte. L'historique (anciennes adhésions, cartes
supplantées, renouvellements) est conservé.

Une seule carte `VALID` existe à la fois par adhésion : une réémission supplante l'ancienne
(`supersededAt`, statut dérivé `REPLACED`). Aucun utilisateur ne peut générer sa carte sans
validation administrative. Toutes les décisions écrivent une ligne `audit_logs` et une
notification en application pour le membre.

| Méthode | Route | Auth / permission | Description |
| --- | --- | --- | --- |
| `GET` | `/memberships/me` | authentifié | Dossier adhésion complet (demandes, adhésions, cartes, renouvellements) |
| `POST` | `/memberships/me/requests` | authentifié | (Re)soumettre une demande initiale après refus |
| `POST` | `/memberships/me/renewals` | authentifié | Demander le renouvellement (à échéance ou 30 jours avant) |
| `POST` | `/memberships/me/photo` | authentifié | Photo de profil (multipart `photo`, JPEG/PNG/WebP ≤ 5 Mo, recadrée serveur) |
| `GET` | `/memberships/me/photo` | authentifié (propriétaire) | Sa photo de profil |
| `GET` | `/memberships/me/card/image` | authentifié (propriétaire) | Sa carte en image JPG (logo officiel, photo) |
| `GET` | `/memberships/admin/requests` | `members:read` | Demandes (`?status=`, `?search=`, pagination) |
| `GET` | `/memberships/admin/requests/:id` | `members:read` | Dossier complet d'un demandeur (photo incluse via l'endpoint photo) |
| `POST` | `/memberships/admin/requests/:id/approve` | `members:validate` | Valider → adhésion 12 mois + carte générée |
| `POST` | `/memberships/admin/requests/:id/reject` | `members:validate` | Refuser avec `{ reason }` obligatoire |
| `GET` | `/memberships/admin/cards` | `cards:read` | Cartes délivrées (`?status=VALID|EXPIRED|SUSPENDED|REVOKED`, `?search=`) |
| `GET` | `/memberships/admin/cards/:id` | `cards:read` | Détail d'une carte |
| `GET` | `/memberships/admin/cards/:id/image` | `cards:read` | Image JPG d'une carte (téléchargement / impression) |
| `POST` | `/memberships/admin/cards/:id/suspend` | `cards:manage` | Suspendre une carte (`{ reason }`) |
| `POST` | `/memberships/admin/cards/:id/revoke` | `cards:manage` | Révoquer une carte (`{ reason }`) |
| `POST` | `/memberships/admin/cards/:id/reactivate` | `cards:manage` | Réactiver une carte suspendue |
| `POST` | `/memberships/admin/cards/:id/reissue` | `cards:manage` | Réémettre (nouvelle version, ancienne supplantée) |
| `GET` | `/memberships/admin/renewals` | `members:read` | Demandes de renouvellement |
| `POST` | `/memberships/admin/renewals/:id/decide` | `members:validate` | `{ action: "APPROVE" }` ou `{ action: "REJECT", reason }` |
| `POST` | `/memberships/admin/members/:memberId/suspend` | `members:validate` | Suspendre adhésion + carte (`{ reason }`) |
| `POST` | `/memberships/admin/members/:memberId/reactivate` | `members:validate` | Réactiver une adhésion suspendue non échue |
| `POST` | `/memberships/admin/members/:memberId/revoke` | `members:validate` | Révoquer adhésion + carte (`{ reason }`) |
| `GET` | `/memberships/admin/members/:memberId/history` | `members:read` | Historique complet d'un dossier |
| `GET` | `/memberships/admin/members/:memberId/photo` | `members:read` | Photo de profil d'un membre |

**Image JPG** — la carte est composée en SVG (logo officiel intégré en image, photo du membre
recadrée ou initiales, nom, N° de membre, établissement, niveau, filière, dates de
délivrance/expiration, mention « Membre du REEM », filigrane lorsque la carte n'est plus valide)
puis rasterisée en JPEG 1536 × 964 par Sharp. Le logo est lu depuis `CARD_LOGO_PATH`, sinon
`frontend/src/logo.jpeg` (emplacement officiel du logo du REEM), sinon
`backend/assets/logo-reem.png`. Régénérer le PNG de secours après remplacement du logo :
`npm run cards:logo -w backend`. Il n'y a **aucun QR code** sur les cartes.

**Notifications** — types ajoutés à l'énumération : `MEMBERSHIP_SUBMITTED`, `MEMBERSHIP_APPROVED`,
`MEMBERSHIP_REJECTED`, `MEMBERSHIP_SUSPENDED`, `MEMBERSHIP_REVOKED`, `MEMBERSHIP_EXPIRED`,
`MEMBERSHIP_RENEWAL_SUBMITTED`, `MEMBERSHIP_RENEWED`, `MEMBERSHIP_CARD_ISSUED`,
`MEMBERSHIP_CARD_REISSUED`, `MEMBERSHIP_CARD_SUSPENDED`, `MEMBERSHIP_CARD_REVOKED`.

---

## 2ter. Gestion des utilisateurs (admin) — implémenté

Espace réservé aux comptes disposant de la permission `users:manage` (Super administrateur).
Toutes les opérations sont journalisées (`audit_logs`) ; un administrateur ne peut ni bloquer,
ni supprimer, ni modifier les rôles de **son propre** compte, et le dernier Super administrateur
ne peut pas être rétrogradé.

| Méthode | Route | Description |
| --- | --- | --- |
| `GET` | `/users?status=&role=&search=&page=&limit=` | Liste des comptes (recherche email, nom, N° de membre) |
| `GET` | `/users/:id` | Détail d'un compte (rôles, dossier de membre) |
| `POST` | `/users` | Créer un compte (`email`, `password`, `roles[]`, `createMember` + dossier optionnel) ; mot de passe à changer à la première connexion |
| `PATCH` | `/users/:id` | Modifier email, statut (`ACTIVE`/`SUSPENDED`/`PENDING`/`DISABLED`) et/ou rôles |
| `POST` | `/users/:id/block` | Bloquer le compte (sessions révoquées immédiatement) |
| `POST` | `/users/:id/unblock` | Débloquer le compte |
| `POST` | `/users/:id/password` | Réinitialiser le mot de passe (`{ newPassword }`) — sessions fermées, changement exigé |
| `DELETE` | `/users/:id` | Supprimer le compte (logique : désactivé, sessions révoquées, historique conservé) |

Erreurs spécifiques : `409 EMAIL_ALREADY_USED`, `400 UNKNOWN_ROLE`, `403 SELF_ACTION_FORBIDDEN`,
`409 LAST_SUPER_ADMIN`.

---

## 3. Routes implémentées

| Méthode | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api` | — | Index de l'API et état des modules |
| `GET` | `/api/health/live` | — | Vivacité du processus (sans accès base) |
| `GET` | `/api/health/ready` | — | Disponibilité (vérifie PostgreSQL) |
| `GET` | `/api/health` | — | Alias de `ready` |
| `POST` | `/api/auth/register` | — | Inscription + session |
| `POST` | `/api/auth/login` | — | Connexion + cookies |
| `POST` | `/api/auth/refresh` | cookie | Renouvellement avec rotation |
| `POST` | `/api/auth/logout` | cookie | Déconnexion |
| `GET` | `/api/auth/me` | cookie | Profil connecté |
| `POST` | `/api/auth/change-password` | cookie | Changement de mot de passe |
| *(adhésions/cartes)* | `/api/memberships/*` | voir §2bis | Demandes, cartes JPG, renouvellements, administration |
| *(utilisateurs admin)* | `/api/users/*` | `users:manage` | Comptes : créer, modifier, bloquer, mot de passe, supprimer |

Exemple :

```bash
curl http://localhost:4000/api/health/ready
```

```json
{
  "success": true,
  "data": { "status": "ok", "database": "up", "latencyMs": 3, "uptimeSeconds": 12 },
  "requestId": "…"
}
```

---

## 4. Membres (phase 2)

| Méthode | Route | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/members` | `members:read` | Liste filtrée (`status`, `level`, `institution`, `locationType`, `q`) |
| `GET` | `/members/:id` | `members:read` | Dossier complet |
| `PATCH` | `/members/me` | authentifié | Mise à jour de son propre profil |
| `POST` | `/members/:id/validate` | `members:validate` | Valider une adhésion |
| `POST` | `/members/:id/suspend` | `members:validate` | Suspendre avec motif |
| `POST` | `/members/:id/student-proof` | authentifié | Téléverser un justificatif (multipart) |
| `GET` | `/members/export` | `members:read` + export | Export CSV/Excel |

Les champs personnels (téléphone, email) ne sont jamais renvoyés dans les listes publiques.

---

## 5. Rôles et permissions (phase 2)

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/roles` | `roles:manage` |
| `POST` | `/roles` | `roles:manage` |
| `PATCH` | `/roles/:id` | `roles:manage` |
| `PUT` | `/roles/:id/permissions` | `roles:manage` |
| `POST` | `/users/:id/roles` | `roles:manage` |
| `DELETE` | `/users/:id/roles/:roleId` | `roles:manage` |

Chaque changement de rôle est écrit dans `audit_logs` avec l'auteur et la date d'effet.

---

## 6. Actualités (phase 3)

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/announcements` | public / `announcements:read` |
| `GET` | `/announcements/:slug` | public / `announcements:read` |
| `POST` | `/announcements` | `announcements:write` |
| `PATCH` | `/announcements/:id` | `announcements:write` |
| `POST` | `/announcements/:id/publish` | `announcements:publish` |
| `POST` | `/announcements/:id/archive` | `announcements:publish` |
| `DELETE` | `/announcements/:id` | `announcements:delete` |
| `POST` | `/announcements/:id/comments` | authentifié + membre actif |
| `POST` | `/announcements/:id/reactions` | authentifié + membre actif |

Un visiteur ne voit que les publications `PUBLISHED` et de visibilité `PUBLIC`.

---

## 7. Événements (phase 3)

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/events` | public (`upcoming`, `past`, `status`) |
| `GET` | `/events/:slug` | public |
| `POST` | `/events` | `events:write` |
| `PATCH` | `/events/:id` | `events:write` |
| `POST` | `/events/:id/register` | membre actif |
| `DELETE` | `/events/:id/register` | membre actif (annulation) |
| `GET` | `/events/:id/participants` | `events:manage_participants` |
| `PATCH` | `/events/:id/participants/:memberId` | `events:manage_participants` (présence) |
| `POST` | `/events/:id/report` | `events:write` (compte rendu) |

La capacité maximale renvoie `409 EVENT_FULL` ; les inscriptions en liste d'attente sont
possibles si `waitlist` est activé dans la configuration de l'événement.

---

## 8. Bibliothèque documentaire (phase 3)

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/documents` | `documents:read` (filtre par catégorie) |
| `POST` | `/documents` | `documents:write` (multipart) |
| `PATCH` | `/documents/:id` | `documents:write` |
| `PATCH` | `/documents/:id/access` | `documents:manage_access` |
| `GET` | `/documents/:id/download` | selon `access` |

`GET /documents/:id/download` vérifie le rôle, incrémente un compteur de consultation et renvoie
le flux avec `Content-Disposition: attachment`. Le répertoire `uploads/` n'est jamais exposé
statiquement.

---

## 9. Opportunités (phase 3)

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/opportunities` | public (`type`, `level`, `field`, `q`, `deadline`) |
| `GET` | `/opportunities/:slug` | public |
| `POST` | `/opportunities` | `opportunities:write` |
| `PATCH` | `/opportunities/:id` | `opportunities:write` |
| `POST` | `/opportunities/:id/close` | `opportunities:write` |

---

## 10. Cotisations et paiements (phase 3)

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/contributions` | `finance:read` ou son propre dossier |
| `POST` | `/contributions` | `finance:write` (ouverture d'un exercice) |
| `GET` | `/contributions/me` | authentifié |
| `POST` | `/contributions/:id/payments` | `finance:write` |
| `POST` | `/payments/:id/confirm` | `finance:validate` |
| `POST` | `/payments/:id/reject` | `finance:validate` |
| `GET` | `/payments/:id/receipt` | auteur ou `finance:read` (PDF) |
| `GET` | `/finance/summary` | `finance:read` |

Un paiement confirmé ne peut plus être supprimé : il est annulé par un paiement de sens opposé
(`REFUNDED`), afin de conserver la piste d'audit comptable.

---

## 11. Élections (module vote livré, phase 4)

> **Implémenté** : paramétrage, transitions, corps électoral, candidatures, bulletin selon
> politique d’électorat, dépôt transactionnel, participation, vérification de reçu, décompte,
> publication et audit. L’interface web de consultation des scrutins, du vote et des résultats
> est branchée sur ces routes.
> **Reste à livrer** : réclamations (§11.6), export PDF du procès-verbal et temps réel Socket.IO.

### 11.1. Paramétrage — implémenté

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/elections` | public (résumé) / `elections:read` |
| `GET` | `/elections/:slug` | public / `elections:read` |
| `POST` | `/elections` | `elections:manage` |
| `PATCH` | `/elections/:id` | `elections:manage` (refusé si `config_locked_at`) |
| `POST` | `/elections/:id/positions` | `elections:manage` |
| `PATCH` | `/elections/:id/positions/:positionId` | `elections:manage` |
| `POST` | `/elections/:id/open-candidacies` | `elections:open` |
| `POST` | `/elections/:id/close-candidacies` | `elections:open` |
| `POST` | `/elections/:id/open-voting` | `elections:open` |
| `POST` | `/elections/:id/close-voting` | `elections:close` |
| `POST` | `/elections/:id/archive` | `elections:manage` |

Le mode de scrutin (`UNINOMINAL` / `LISTE`) est fixé à la création et figé à l'ouverture des
candidatures. Un poste peut surcharger le mode via `election_positions.mode`.

Chaque élection porte aussi une politique d’électorat `voterPolicy`, modifiable via `POST` /
`PATCH` avant l’ouverture des candidatures :

| Valeur | Droit de vote |
| --- | --- |
| `VOTER_LIST` (défaut) | Le membre doit figurer sur la liste électorale au statut `APPROVED`. |
| `ALL_ACCOUNTS` | Tout compte actif authentifié peut voter, même sans dossier de membre. |
| `MEMBER_CARD` | Le membre doit détenir une carte `VALID`, non supplantée et non expirée, rattachée à une adhésion `ACTIVE` non expirée. |

Quelle que soit la politique, la participation reste unique par compte et par élection :
`(electionId, userId)` dans `vote_participations`. Un compte ne peut donc voter qu’une seule fois,
même s’il possède un dossier de membre. Le compteur `eligibleCount` est calculé selon la politique
(nombre d’électeurs approuvés, de comptes actifs ou de membres porteurs d’une carte valide).

`POST /elections` accepte aussi un tableau `positions` pour créer les postes dans la même
transaction. `PATCH /elections/:id`, `POST /elections/:id/positions` et
`PATCH /elections/:id/positions/:positionId` renvoient `409 ELECTION_LOCKED` dès que
`configLockedAt` est renseigné (ouverture des candidatures). Les transitions invalides renvoient
`409 INVALID_ELECTION_STATUS`. Le calendrier est vérifié :
`candidacyOpensAt < candidacyClosesAt <= opensAt < closesAt`.

### 11.2. Candidatures — implémenté

| Méthode | Route | Permission |
| --- | --- | --- |
| `POST` | `/elections/:id/candidacies` | `candidacies:submit` |
| `GET` | `/elections/:id/candidacies/me` | authentifié |
| `PATCH` | `/candidacies/:id` | auteur, avant `locked_at` |
| `POST` | `/candidacies/:id/submit` | auteur |
| `GET` | `/elections/:id/candidates` | public (validées uniquement) |
| `POST` | `/candidacies/:id/validate` | `elections:candidacies_review` |
| `POST` | `/candidacies/:id/reject` | `elections:candidacies_review` (motif obligatoire) |

Cycle : `DRAFT` → `SUBMITTED` → `VALIDATED` ou `REJECTED`. Une candidature rejetée peut être
corrigée par son auteur (retour `DRAFT`) puis resoumise tant que la fenêtre de dépôt est ouverte.
Le corps de `POST /elections/:id/candidacies` accepte `positionId` et, en option, `headline`,
`presentation`, `academicPath`, `associativeExperience`, `program`, `vision`. Un dossier de membre
est requis (`403 MEMBER_REQUIRED` sinon). Le dépôt exige le
statut `CANDIDACIES_OPEN` et une date dans `[candidacyOpensAt, candidacyClosesAt)`, sinon
`409 CANDIDACY_CLOSED`. Un doublon pour le même compte, la même élection et le même poste renvoie
`409 CANDIDACY_ALREADY_EXISTS`.

La commission ne peut valider ou rejeter que des candidatures `SUBMITTED` et uniquement avant
l’ouverture du vote (`409 ELECTION_LOCKED` ensuite). Le rejet exige `{ "reason": "…" }`. Après
`candidacy_closes_at`, la transition `close-candidacies` positionne `locked_at` et toute
modification renvoie `409 CANDIDACY_LOCKED`. Seules les candidatures `VALIDATED` et non retirées
sont exposées par `GET /elections/:id/candidates`, le bulletin et le décompte.

### 11.3. Corps électoral — implémenté

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/elections/:id/voters` | `elections:voters_manage` |
| `POST` | `/elections/:id/voters/import` | `elections:voters_manage` (CSV ou liste JSON) |
| `POST` | `/elections/:id/voters/:voterId/approve` | `elections:voters_manage` |
| `POST` | `/elections/:id/voters/:voterId/revoke` | `elections:voters_manage` |

L'import accepte `{ "csv": "memberNumber,note\nREEM-…" }` ou `{ "memberNumbers": ["REEM-…"] }`.
Chaque membre doit exister, être actif et respecter `eligibility_rules` (`minJoinedYear`,
`maxJoinedYear`, `minLevel`, `contributionRequired`). Les importés sont créés au statut
`PROPOSED` ; seule l'approbation explicite donne le droit de vote. Le résultat détaillé
(acceptés, rejetés et motif) est renvoyé. Le corps électoral est figé à la clôture du scrutin
(`409 ELECTION_LOCKED`).

### 11.4. Vote — implémenté

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/elections/:id/ballot` | compte éligible selon `voterPolicy` (postes et candidats) |
| `POST` | `/elections/:id/vote` | compte éligible selon `voterPolicy` |
| `GET` | `/elections/:id/participation` | `elections:read` (compteur global) |
| `POST` | `/elections/:id/receipts/verify` | public (code de réception) |

Corps de `POST /elections/:id/vote` :

```json
{
  "choices": [
    { "positionId": "clx…", "candidateIds": ["clx…"] },
    { "positionId": "cly…", "candidateIds": ["cly…"] }
  ]
}
```

Réponse `201` :

```json
{
  "success": true,
  "data": {
    "ballotId": "clz…",
    "receiptCode": "A1B2-C3D4-E5F6-7890",
    "submittedAt": "2027-01-16T10:42:00.000Z"
  }
}
```

`ballotId` est un identifiant technique sans lien avec le votant. Le `receiptCode` permet de
vérifier la présence du bulletin sans révéler le choix.

Déroulement serveur : le jeton de vote (32 octets aléatoires) est généré **pendant** la requête
de dépôt et consommé dans la même transaction ; il n'est jamais écrit en clair ni renvoyé. Ses
deux empreintes HMAC distinctes alimentent `voting_tokens.token_hash` et `ballots.token_digest`.
La participation liée au compte `(election_id, user_id)` est réservée avant le bulletin : un second
vote renvoie `ALREADY_VOTED`, y compris en concurrence. La ligne élection est verrouillée
(`SELECT … FOR UPDATE`) pendant la transaction, ce qui sérialise vote et clôture.
Les horodatages écrits dans `vote_participations`, `voting_tokens` et `ballots` sont arrondis au
début d'un créneau de 15 minutes ancré sur `opensAt` : ils ne permettent pas de relier un jeton
à un bulletin par égalité à la milliseconde. `submittedAt` renvoyé est cet horodatage de créneau.

`GET /elections/:id/ballot` exige un compte actif satisfaisant `voterPolicy` (`VOTER_LIST` :
voter `APPROVED` ; `ALL_ACCOUNTS` : tout compte actif ; `MEMBER_CARD` : carte de membre valide),
un scrutin `VOTING_OPEN` dans sa fenêtre, et renvoie `hasVoted` sans jamais exposer un bulletin.
`POST /receipts/verify` accepte le code avec ou sans tirets, insensible à la casse, et renvoie
uniquement `{ valid, ballotId, submittedAt }`.

Codes d'erreur spécifiques : `ELECTION_CLOSED`, `NOT_ELIGIBLE`, `ALREADY_VOTED`,
`VOTE_TOKEN_INVALID`, `INVALID_CHOICE` (candidat non validé, poste incohérent, doublon ou
plafond `maxChoices` dépassé).

### 11.5. Résultats — implémenté (hors PDF)

| Méthode | Route | Permission |
| --- | --- | --- |
| `POST` | `/elections/:id/tally` | `elections:close` (calcul, non publié) |
| `GET` | `/elections/:id/results` | public si publiés, sinon `elections:read` |
| `POST` | `/elections/:id/results/publish` | `elections:results_publish` |
| `GET` | `/elections/:id/results/pdf` | non livré (procès-verbal PDF à venir) |
| `GET` | `/elections/:id/audit` | `elections:results_audit` |

`tally` est idempotent : il supprime puis réinsère les `election_results` de l'élection dans une
transaction. Il exige le statut `CLOSED` ; la réponse inclut `participation` et
`reconciliation` (bulletins / participations). `publish` fige les résultats et passe le statut à
`RESULTS_PUBLISHED` ; il refuse si le décompte est absent (`RESULTS_NOT_COMPUTED`) ou si la
réconciliation échoue (`ELECTION_NOT_RECONCILED`). Avant publication, `GET /results` exige
`elections:read` (`403 RESULTS_NOT_PUBLISHED` sinon). Aucune route n'expose un bulletin individuel.

### 11.6. Réclamations — non livré dans cette étape

| Méthode | Route | Permission |
| --- | --- | --- |
| `POST` | `/complaints` | `complaints:create` |
| `GET` | `/complaints/me` | authentifié |
| `GET` | `/complaints` | `complaints:manage` |
| `POST` | `/complaints/:id/review` | `complaints:manage` |
| `POST` | `/complaints/:id/resolve` | `complaints:manage` (décision motivée) |

Une réclamation ne modifie jamais automatiquement un résultat : elle documente, la commission
décide.

---

## 12. Notifications et rapports (phase 3-4)

| Méthode | Route | Permission |
| --- | --- | --- |
| `GET` | `/notifications` | authentifié |
| `POST` | `/notifications/:id/read` | authentifié |
| `POST` | `/notifications/read-all` | authentifié |
| `GET` | `/reports/dashboard` | `reports:read` |
| `GET` | `/reports/members` | `reports:read` |
| `GET` | `/reports/finance` | `finance:read` |
| `GET` | `/reports/export` | `reports:export` (`format=pdf\|xlsx`) |

---

## 13. Téléversements

- `multipart/form-data`, champ `file`.
- Types acceptés : `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.
- Taille maximale : `MAX_UPLOAD_MB` (15 par défaut).
- Le nom d'origine est conservé en base mais le fichier est stocké sous un nom aléatoire
  (UUID), hors racine web, avec calcul d'empreinte SHA-256.
- Toute réponse d'erreur reste au format JSON standard.

---

## 14. Temps réel (Socket.IO, phase 4)

| Événement | Émis par | Payload |
| --- | --- | --- |
| `election:updated` | serveur | `{ electionId, status, participationRate }` |
| `notification:new` | serveur | `{ notification }` |
| `event:updated` | serveur | `{ eventId, startsAt, capacity }` |

Le canal est authentifié par le même cookie de session ; les rooms sont limitées aux rôles
concernés. Aucun événement ne transporte de contenu de bulletin.

# Plateforme numérique du REEM

**Rassemblement des Élèves et Étudiants de Missirah**

Socle technique de la plateforme associative : gestion des membres, communication, événements,
ressources pédagogiques, cotisations, bibliothèque documentaire et **élections en ligne à vote
secret**.

> État : **phase 1 (analyse et conception) et phase 2 (socle technique) engagées**.
> Le schéma de données complet, l'API de base, le système de rôles et le frontend public sont en
> place. Les modules métier sont à brancher dans l'ordre défini plus bas.

---

## Sommaire

- [Contenu du dépôt](#contenu-du-dépôt)
- [Prérequis](#prérequis)
- [Installation](#installation)
- [Scripts disponibles](#scripts-disponibles)
- [Architecture](#architecture)
- [Modèle électoral](#modèle-électoral)
- [Documentation](#documentation)
- [Sécurité](#sécurité)
- [Prochaines étapes](#prochaines-étapes)

---

## Contenu du dépôt

```
reem-platform/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # 32 tables, modèle électoral anonymisé
│   │   ├── migrations/          # historique SQL des migrations
│   │   └── seed.js              # rôles, permissions, super administrateur
│   ├── src/
│   │   ├── config/              # env validé au démarrage, Prisma, logs
│   │   ├── controllers/
│   │   ├── middlewares/         # auth, RBAC, validation, erreurs, rate limit
│   │   ├── routes/              # /api/health, index des modules
│   │   ├── services/
│   │   ├── utils/               # AppError, réponses HTTP, primitives du scrutin
│   │   ├── validators/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   └── uploads/                 # hors racine web, accès contrôlé
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   └── App.jsx
│   └── vite.config.js
├── documentation/
│   ├── MCD.md                   # modèle conceptuel et règles de données
│   ├── API.md                   # conventions et routes
│   ├── SECURITE-SCRUTIN.md      # modèle de menace et procédure électorale
│   └── DECISIONS.md             # décisions à valider par le bureau
├── docker-compose.yml           # MySQL 8 de développement (option Docker)
├── scripts/
│   ├── mysql-xampp.ps1          # base et utilisateur sur le serveur XAMPP
│   ├── mysql-local.ps1          # MySQL 8.4 portable, sans Docker ni admin
│   └── verify-db.sql            # contrôles d'intégrité du module électoral
└── README.md
```

---

## Prérequis

| Outil | Version minimale |
| --- | --- |
| Node.js | 20 (testé sur 24) |
| npm | 10 |
| MySQL **ou** MariaDB | MySQL 8.0+ / MariaDB 10.4+ (utf8mb4) |
| XAMPP | optionnel, fournit MariaDB 10.4 sur le port 3306 |
| Docker | optionnel, pour la base de développement MySQL 8.4 |

---

## Installation

### 1. Dépendances

```bash
npm install
```

Les workspaces installent `backend` et `frontend` en une seule commande.

### 2. Configuration

```powershell
Copy-Item backend/.env.example backend/.env
```

Puis générer de vrais secrets (ne jamais réutiliser les valeurs d'exemple) :

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Renseigner dans `backend/.env` :

- `DATABASE_URL`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`
- `VOTE_TOKEN_HMAC_KEY`, `VOTE_BALLOT_HMAC_KEY` — **deux valeurs différentes**, contrôlé au démarrage
- `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD`

### 3. Base de données

Le projet fonctionne à l'identique sur **MySQL 8.4 LTS** et sur la **MariaDB 10.4 fournie par
XAMPP** : le schéma et le seed ont été validés sur les deux moteurs.

**Option A — XAMPP (Windows, si vous utilisez déjà XAMPP)**

XAMPP n'embarque pas Oracle MySQL : son module « MySQL » est **MariaDB 10.4**. C'est sans
conséquence pour cette plateforme, mais il faut le savoir avant de comparer avec la production.

1. Démarrer « MySQL » dans le panneau de contrôle XAMPP (port `3306`).
2. Créer la base et l'utilisateur applicatif :

   ```powershell
   npm run db:xampp:init
   ```

   Le script ne touche ni à `my.ini` ni aux binaires de XAMPP ; il crée seulement la base `reem`,
   l'utilisateur `reem` et les droits associés. Si le compte `root` de XAMPP a un mot de passe :

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\mysql-xampp.ps1 init -RootPassword 'votreMotDePasse'
   ```

3. Vérifier : `npm run db:xampp:status`, puis ouvrir phpMyAdmin. La base `reem` y apparaît
   directement, avec les autres bases du serveur.

`DATABASE_URL` correspondante :

```env
DATABASE_URL="mysql://reem:reem@127.0.0.1:3306/reem"
```

**Option B — Docker (MySQL 8.4 LTS)**

```bash
docker compose up -d
```

Le conteneur expose MySQL 8.4 sur `127.0.0.1:3306`. Si XAMPP tourne déjà sur ce port, remplacer la
correspondance par `"3307:3306"` dans `docker-compose.yml` et adapter `DATABASE_URL`.

**Option C — MySQL 8.4 portable (sans Docker ni droits administrateur)**

```powershell
npm run db:local:setup
```

`scripts/mysql-local.ps1` installe MySQL 8.4 LTS dans `.local/mysql` (ignoré par Git) et l'expose
sur `127.0.0.1:3307`. Utile pour tester sur le moteur exact de production sans toucher à XAMPP.

```powershell
npm run db:local:status
npm run db:local:start
npm run db:local:stop
```

### 4. Schéma et données initiales

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

`npm run db:migrate` ouvre Prisma Migrate et demande un nom de migration (utiliser `init` pour la
première). Depuis `backend/`, l'équivalent explicite est :

```bash
npx prisma migrate dev --name init
```

Prisma crée une base « shadow » temporaire pour calculer les migrations : l'utilisateur `reem`
dispose donc des droits `CREATE`/`DROP` en développement. En production, utiliser un utilisateur
distinct avec des droits limités et `prisma migrate deploy`.

### 5. Démarrage

```bash
npm run dev
```

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| API | http://localhost:4000/api |
| Santé API | http://localhost:4000/api/health/ready |

### 6. Vérifier l'intégrité de la base

```powershell
Get-Content scripts/verify-db.sql -Raw -Encoding UTF8 |
  C:\xampp\mysql\bin\mysql.exe --protocol=TCP --host 127.0.0.1 --port 3306 -ureem -preem reem --table
```

Avec l'instance portable MySQL, remplacer le chemin par `.\.local\mysql\bin\mysql.exe` et le port
par `3307`.

Contrôles attendus : 32 tables métier, **aucune** colonne identifiante dans `ballots` /
`ballot_lines` / `voting_tokens`, **aucune** clé étrangère de ces tables vers `members` ou `voters`,
et les contraintes d'unicité anti-double-vote présentes.

> L'instance portable ne démarre pas automatiquement avec Windows. Après un redémarrage :
> `npm run db:local:start`.

### 7. Tests backend

Les tests d'intégration utilisent une base **séparée** (`reem_test`), définie dans
`backend/vitest.config.js`, pour ne jamais toucher aux données de développement. À créer une fois :

```powershell
C:\xampp\mysql\bin\mysql.exe --protocol=TCP --host 127.0.0.1 -ureem -preem `
  -e "CREATE DATABASE IF NOT EXISTS reem_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

cd backend
$env:DATABASE_URL = "mysql://reem:reem@127.0.0.1:3306/reem_test"
npx prisma migrate deploy
node prisma/seed.js
npm test
```

Les 44 tests couvrent la santé de l'API, les primitives de jeton de vote et l'authentification
(inscription, cookies, rotation du refresh token, déconnexion pour inactivité, verrouillage,
changement de mot de passe, CSRF).

---

## Scripts disponibles

| Commande | Effet |
| --- | --- |
| `npm run dev` | Lance l'API (port 4000) et Vite (port 5173) en parallèle |
| `npm run dev:api` | API seule, rechargement à chaud |
| `npm run dev:web` | Frontend seul |
| `npm run build` | Build de production du frontend |
| `npm run db:xampp:init` | Crée la base `reem` et l'utilisateur sur XAMPP |
| `npm run db:xampp:status` | Version du serveur XAMPP et état de la base |
| `npm run db:local:setup` | Installe et démarre le MySQL 8.4 portable (première fois) |
| `npm run db:local:start` / `stop` / `status` | Gestion de l'instance portable |
| `npm run db:generate` | Génère le client Prisma |
| `npm run db:migrate` | Crée et applique une migration de développement |
| `npm run db:deploy` | Applique les migrations en production |
| `npm run db:seed` | Synchronise rôles, permissions et compte initial |
| `npm run db:studio` | Explorateur de base Prisma Studio |
| `npm run db:validate` | Valide le schéma Prisma |
| `npm run test` | Tests backend (Vitest + Supertest) |
| `npm run deploy:api` | Déploie l'API Express sur Firebase Functions (projet `reem-985c4`) |

---

## Déploiement Firebase du backend

Le backend Express est exposé par une fonction Cloud Functions 2e génération nommée `api`
(région `europe-west1`). Configuration : `firebase.json`, `.firebaserc`,
`backend/src/firebase.js`.

Prérequis :

1. Projet Firebase `reem-985c4` avec le plan **Blaze** activé (obligatoire pour les fonctions
   2e génération et la sortie réseau vers une base externe).
2. Base **PostgreSQL** hébergée (Supabase) — Firebase n'héberge pas PostgreSQL.
3. Bucket **Firebase Storage** créé (les photos et cartes ne sont plus stockées sur disque).
4. Authentification CLI : `npx firebase-tools login`.

Configuration de production : renseigner `DATABASE_URL` (pooler Supabase, port 6543,
`?pgbouncer=true&connection_limit=1`) et `CORS_ORIGIN` (URL Vercel du frontend) dans
`backend/.env.reem-985c4` (ignoré par Git, chargé automatiquement au déploiement).

```bash
# Appliquer les migrations et le seed sur la base de production
# (utiliser la connexion directe Supabase, port 5432, pour les migrations)
$env:DATABASE_URL = "postgresql://...:5432/postgres"
npm run db:deploy
npm run db:seed

# Déployer l'API
npm run deploy:api
```

L'URL publique de la fonction est affichée par le CLI après déploiement
(`https://europe-west1-reem-985c4.cloudfunctions.net/api`). Côté frontend Vercel, définir
`VITE_API_URL` avec cette URL puis redéployer. Les appels sont ensuite de la forme
`<URL_API>/api/...` (le préfixe `/api` est normalisé côté fonction).

Le balayage quotidien des adhésions échues n'est plus lancé par un timer de processus : il
reste appliqué paresseusement à chaque consultation d'un dossier. Pour un balayage planifié,
ajouter une fonction planifiée (`onSchedule`) dans `backend/src/firebase.js`.

---

## Architecture

```
React 19 + Vite + Tailwind 4  ──HTTPS/JSON──▶  Node 20 + Express 4
                                                    │
                                            Prisma ORM
                                                    │
                                    MySQL 8.4 ou MariaDB 10.4 (utf8mb4)
```

- **Séparation frontend / backend** : permet d'ajouter une application mobile sans réécrire l'API.
- **Validation en double** : Zod côté serveur (source de vérité) et contraintes HTML côté client.
- **Rôles et permissions** : stockés en base, vérifiés à chaque requête par `authenticate` puis
  `authorize`. Le frontend ne fait que masquer ce que le serveur refuse de toute façon.
- **Fichiers** : jamais servis statiquement ; tout téléchargement passe par une route qui vérifie
  les droits.
- **Logs** : Pino, avec caviardage des mots de passe, jetons et en-têtes sensibles.

### Dépendances prévues par phase

| Composant | Bibliothèque | Ajoutée en |
| --- | --- | --- |
| Authentification | `jsonwebtoken`, `argon2` | déjà installée (socle) |
| Validation | `zod` | déjà installée (socle) |
| Sécurité HTTP | `helmet`, `cors`, `express-rate-limit` | déjà installée (socle) |
| Génération d'images des cartes (JPG) | `sharp` (SVG rasterisé) | déjà installée (cartes) |
| Graphiques des rapports | `recharts` | phase 3 |
| Temps réel | `socket.io` | phase 4 |
| Téléversements (photos de profil) | `multer` + `sharp` | déjà installée (adhésions) |
| Export Excel | `exceljs` | phase 3 |

---

## Adhésions et cartes de membre

- L'inscription ouvre une demande d'adhésion en attente. Un administrateur autorisé
  (`members:validate`, écran **Administration → Adhésions & cartes**) examine le dossier
  (photo, parcours), puis valide ou refuse avec motif. La validation génère automatiquement
  une adhésion de **12 mois** et une carte de membre numérique (une seule carte valide à la fois).
- Le membre retrouve sa carte dans **« Ma carte de membre »** : aperçu, téléchargement en
  **image JPG** (logo officiel, photo), plein écran, dates de validité et demande de
  renouvellement. Les cartes ne contiennent aucun QR code.
- À échéance, l'adhésion et la carte passent automatiquement en « Expirée » ; le renouvellement
  est demandé par le membre puis validé par l'administration, et l'historique des anciennes
  cartes est conservé. Toutes les décisions sont journalisées et notifiées.
- **Gestion des utilisateurs** (permission `users:manage`, écran Administration) : créer un
  compte (avec ou sans dossier de membre), modifier email/statut/rôles, bloquer/débloquer
  (sessions fermées immédiatement), réinitialiser un mot de passe, supprimer un compte.
  L'administrateur ne peut pas agir sur son propre compte.
- **Logo officiel** : fichier `frontend/src/logo.jpeg`, utilisé tel quel dans l'interface et sur
  les cartes JPG (médaillon blanc, proportions conservées). Pour le régénérer en secours côté
  backend : `npm run cards:logo -w backend`.

---

## Modèle électoral

Trois mondes **sans clé étrangère commune** :

| Monde | Tables | Contenu |
| --- | --- | --- |
| Identité | `voters`, `vote_participations` | Qui peut voter, qui a voté |
| Jetons | `voting_tokens` | Jetons hachés (HMAC clé 1), sans membre |
| Bulletins | `ballots`, `ballot_lines` | Choix anonymes (HMAC clé 2), sans membre |

Le jeton remis à l'électeur est dérivé en deux empreintes avec **deux clés distinctes** ; aucune
jointure SQL ne permet de relier un bulletin à un électeur. Détail complet, modèle de menace et
limites assumées : [`documentation/SECURITE-SCRUTIN.md`](documentation/SECURITE-SCRUTIN.md).

---

## Documentation

| Document | Contenu |
| --- | --- |
| [`documentation/MCD.md`](documentation/MCD.md) | 32 tables, diagrammes, contraintes, écarts assumés |
| [`documentation/API.md`](documentation/API.md) | Enveloppes, codes d'erreur, routes par module |
| [`documentation/SECURITE-SCRUTIN.md`](documentation/SECURITE-SCRUTIN.md) | Menaces, transaction de vote, limites, checklist de réception |
| [`documentation/DECISIONS.md`](documentation/DECISIONS.md) | 10 décisions à valider par le bureau et leur impact technique |

---

## Sécurité

- Mots de passe **Argon2id** (19 MiB, t=2, p=1), paramètres OWASP.
- Session par **cookies httpOnly** (`reem_at` 15 min, `reem_rt` 7 jours), sans aucun jeton dans
  `localStorage`. Le refresh token est opaque, haché SHA-256 en base et **renouvelé à chaque usage**.
- **Déconnexion pour inactivité** : après 15 minutes sans activité (`SESSION_IDLE_TIMEOUT_MINUTES`),
  la session est révoquée côté serveur — ni le jeton d'accès ni le refresh ne la relancent.
  Toute requête authentifiée, tout renouvellement et le signal de présence du client
  (`POST /auth/activity`, souris/clavier/tactile) remettent le délai à zéro.
- Jetons JWT signés HS256, durée courte, refresh token révocable par session.
- Verrouillage temporaire après 5 échecs, délai constant pour les comptes inexistants, IP hachées.
- Refus de démarrer si un secret est absent, trop court ou encore une valeur de démonstration en
  production.
- Helmet, CORS restreint, rate limiting global et renforcé sur l'authentification, contrôle
  d'origine anti-CSRF sur les requêtes mutantes.
- Validation Zod de toutes les entrées ; requêtes Prisma paramétrées (pas d'injection SQL).
- Journal d'audit des opérations sensibles, sans contenu de vote.
- Sauvegardes : à mettre en place au déploiement (quotidiennes, chiffrées, restauration testée).

---

## Accessibilité et interface

- Interface intégralement en français, `lang="fr"`, hiérarchie de titres cohérente, lien
  d'évitement vers le contenu principal.
- Contrastes conformes **WCAG 2.2 AA** : corps de texte ≥ 4,5:1, grands titres ≥ 3:1 ; aucune
  information portée par la seule couleur (statuts accompagnés d'un libellé).
- Cibles tactiles de 44 px minimum, anneau de focus visible (3 px) sur fond clair et sombre,
  navigation mobile au clavier avec fermeture par `Échap`.
- Formulaires : labels associés, `autocomplete`, `aria-invalid`, `aria-describedby`, résumé
  d'erreurs annoncé (`role="alert"`), focus placé sur le premier champ invalide, bouton
  afficher/masquer le mot de passe accessible (`aria-pressed`).
- Respect de `prefers-reduced-motion` et `prefers-contrast` ; aucune police distante (aucun
  chargement réseau supplémentaire, utile en connexion faible).
- Vérification visuelle desktop et mobile effectuée sous Chrome. Un audit automatisé
  (axe-core / Lighthouse) et un test avec lecteur d'écran restent à planifier avant mise en
  production.

---

## Prochaines étapes

| Phase | Contenu | Dépend de |
| --- | --- | --- |
| 2 | **Authentification livrée** (inscription, connexion, sessions, mot de passe) ; **adhésions & cartes de membre livrées** (validation, carte JPG, renouvellements) ; **gestion des utilisateurs livrée** (admin) ; membres, rôles, tableau de bord | Décision 1 |
| 3 | Actualités, événements, documents, opportunités, cotisations, notifications | Décisions 2 et 3 |
| 4 | Candidatures, corps électoral, vote secret, résultats, réclamations | Décisions 3, 4, 5, 6, 8, 9 |
| 5 | Tests de charge et scrutin blanc | Phases 2-4 |
| 6 | Déploiement, sauvegardes, formation | Audit de sécurité |

Avant la première élection réelle : scrutin blanc, vérification de l'absence de double vote,
contrôle de l'anonymat des bulletins et audit par une personne indépendante de la commission.

---

## Propriété

La plateforme et ses données sont la propriété du **REEM**. Les accès administratifs sont
nominatifs et transmis officiellement à chaque renouvellement de bureau. Aucun compte partagé.

# Déploiement en production

Architecture retenue :

| Partie | Hébergeur |
| --- | --- |
| Frontend React (Vite) | Vercel (site statique) |
| API Express + Prisma | Render (service web Node) |
| Base de données | Supabase (PostgreSQL) |

Le backend peut aussi tourner sur Railway : la configuration est identique,
seuls les commandes de déploiement changent.

## 1. Base de données Supabase

1. Créer un projet sur supabase.com (ou via l'intégration Vercel).
2. Récupérer les chaînes de connexion : **Project Settings > Database >
   Connection string**.
   - **Application** : *Transaction pooler*, port `6543`, en ajoutant
     `?pgbouncer=true&connection_limit=5`.
   - **Migrations** : *Session mode* ou connexion directe, port `5432`
     (le pooler en mode transaction ne supporte pas les migrations).
3. Renseigner la chaîne *migrations* dans `backend/.env` sur `DATABASE_URL`,
   puis créer le schéma :
   ```
   npm run db:deploy
   ```
4. (Optionnel) Données initiales (rôles, super administrateur) :
   ```
   npm run db:seed
   ```

## 2. API sur Render

1. Pousser le dépôt sur GitHub.
2. Sur render.com : **New > Blueprint**, sélectionner ce dépôt.
   Render lit `render.yaml` et crée le service `reem-api`.
3. Renseigner les variables demandées dans le tableau de bord :
   - `DATABASE_URL` : la chaîne Supabase *Transaction pooler*.
   - `CORS_ORIGIN` : l'URL exacte du frontend Vercel, par exemple
     `https://reem.vercel.app` (sans slash final).
   Render génère automatiquement les secrets (JWT, cookies, clés HMAC).
4. Déployer. La sonde `/api/health/live` doit répondre.

> Plan gratuit Render : le service s'endort après inactivité et le disque est
> éphémère (les photos téléversées sont perdues à chaque redéploiement).
> Pour conserver les fichiers, passer sur une instance payante et activer le
> disque décrit dans `render.yaml`.

## 3. Frontend sur Vercel

Dans le projet Vercel : **Settings > Environment Variables** :
```
VITE_API_URL = https://reem-api.onrender.com/api
```
Puis redéployer (les variables Vite sont figées à la compilation).

`frontend/vercel.json` configure déjà le build Vite et la réécriture SPA.

## Points de vigilance

- **Cookies** : le front (Vercel) et l'API (Render) sont sur des domaines
  différents. En production, les cookies sont émis avec `SameSite=None;
  Secure`, et `CORS_ORIGIN` doit contenir l'origine exacte du front
  (`https://...`), sinon la connexion échoue.
- **Uploads** : les photos et cartes sont écrites sur le disque du serveur
  (`UPLOAD_DIR`) ; voir la note ci-dessus.
- **Migrations** : à lancer manuellement après chaque changement de schéma,
  avec la connexion Supabase en mode *session* (port 5432).
- **MySQL local** : le projet cible désormais PostgreSQL ; les scripts
  `db:local:*` (MySQL) ne servent plus qu'aux anciennes installations.

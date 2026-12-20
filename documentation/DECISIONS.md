# Décisions à valider par le bureau du REEM

Le développeur traduit les règles adoptées par l'association en fonctionnalités. Il ne les invente
pas. Ce document reprend les décisions ouvertes du cahier des charges (§17) et précise, pour
chacune, **l'impact technique** afin que le bureau mesure les conséquences de son choix.

> État au 14 décembre 2026 : **aucune de ces décisions n'est encore arrêtée**.
> Colonne « Retenu » à compléter lors de l'assemblée, avec date et signature.

---

## Décisions déjà arrêtées (porteur de projet)

| Sujet | Décision | Date |
| --- | --- | --- |
| Mode de scrutin | **Les deux, paramétrables** : uninominal et liste, configurables par élection et surchargeables par poste | 14/12/2026 |
| Architecture | Frontend React/Vite/Tailwind, API Node/Express, MySQL 8, Prisma | 14/12/2026 |
| Hébergement de production | Frontend Vercel, API Render, base Supabase (PostgreSQL) | 20/12/2026 |
| Langue de l'interface | Français | 14/12/2026 |
| Anonymat du vote | Jeton à usage unique haché avec deux clés HMAC distinctes, aucune jointure identité ↔ bulletin | 14/12/2026 |

---

## 1. Inscription

**Question** — L'inscription est-elle libre, ou soumise à validation du secrétariat général ?

| Option | Conséquence technique |
| --- | --- |
| Validation obligatoire | `members.status = PENDING` à la création, écran de validation, notification « compte validé », aucun accès aux contenus membres avant validation |
| Inscription libre | `status = ACTIVE` immédiatement, mais l'éligibilité électorale doit être contrôlée séparément |

**Recommandation** — Validation obligatoire. Elle protège la base des inscriptions fictives, ce qui
conditionne la fiabilité du corps électoral.

**Retenu :** ______________________ ; **date :** __________ ; **visa :** __________

---

## 2. Adhésion

**Question** — L'adhésion est-elle gratuite ou soumise à cotisation ?

| Option | Conséquence technique |
| --- | --- |
| Gratuite | Module finances limité aux contributions volontaires |
| Cotisation annuelle | `contributions` générées par exercice, statut `PAID` requis pour l'éligibilité si décidé |

**Recommandation** — Cotisation annuelle avec montant voté en assemblée et stocké dans `settings`
(clé `finance.annualAmount`), afin d'éviter un redéploiement à chaque changement de tarif.

**Retenu :** ______________________ ; **montant :** __________ FCFA ; **date :** __________

---

## 3. Éligibilité électorale

**Question** — Quelles conditions pour être **électeur** ?

| Condition possible | Implémentation |
| --- | --- |
| Ancienneté minimale | `eligibility_rules.minJoinedYear` comparé à `members.joinedYear` |
| Cotisation à jour | Vérification d'une `contribution` `PAID` pour l'exercice |
| Niveau d'études minimal | `eligibility_rules.minLevel` comparé à `members.level` |
| Validation manuelle de la commission | Statut `voters.status` piloté poste par poste |

Le champ `elections.eligibility_rules` (JSON) est conçu pour ces combinaisons. Les règles retenues
seront **codées une seule fois**, puis appliquées automatiquement à l'import du corps électoral.

**Recommandation** — Ancienneté ≥ 1 an **et** cotisation à jour, avec validation finale par la
commission. C'est le compromis le plus défendable en cas de contestation.

**Retenu :** ______________________ ; **date :** __________

---

## 4. Conditions de candidature

**Question** — Quelles conditions pour être **candidat** à chaque poste ?

Éléments à préciser par poste : ancienneté minimale, niveau d'études, cotisation à jour, avoir
déjà exercé une responsabilité, parrainages éventuels.

**Impact technique** — Les règles sont stockées dans `election_positions` (ou dans
`elections.eligibility_rules.candidacy`), et vérifiées à la soumission puis à la validation. Un
rejet doit toujours être motivé (`candidates.rejection_reason`).

**Retenu :** ______________________ ; **date :** __________

---

## 5. Mode de scrutin par élection

**Question** — Pour l'élection du bureau 2027, uninominal, liste, ou mixte ?

| Scrutin | Usage typique |
| --- | --- |
| Uninominal | Chaque poste est élu séparément (président, SG, trésorier…) |
| Liste | Une équipe complète est élue en bloc |
| Mixte | Président uninominal + reste du bureau par liste |

**Impact technique** — Aucun développement supplémentaire : le mode est un paramètre. Il est figé
à l'ouverture des candidatures.

**Retenu :** ______________________ ; **date :** __________

---

## 6. Modalité de vote

**Question** — L'électeur vote-t-il poste par poste, ou dépose-t-il un bulletin unique pour
l'ensemble des postes ?

| Option | Conséquence |
| --- | --- |
| Bulletin unique multi-postes | Un seul horodatage par électeur, anonymat renforcé, avancement conservé côté navigateur |
| Un dépôt par poste | Plus souple, mais multiplie les horodatages et le risque de corrélation temporelle |

**Recommandation** — Bulletin unique, avec possibilité de voter pour seulement certains postes si
`allow_partial_vote` est vrai.

**Retenu :** ______________________ ; **date :** __________

---

## 7. Périodicité des élections

**Question** — Tous les ans, tous les deux ans, ou selon les statuts ?

**Impact technique** — Aucun : la périodicité relève de la gouvernance, pas du logiciel. La
plateforme conserve l'historique des mandats et permet d'archiver chaque élection.

**Retenu :** ______________________ ; **date :** __________

---

## 8. Publication des résultats

**Question** — Publication automatique à la clôture, ou après validation de la commission ?

| Option | Conséquence |
| --- | --- |
| Automatique | Résultats visibles dès `CLOSED` |
| Après validation | Statut intermédiaire, publication par `elections:results_publish` |

**Recommandation** — Après validation explicite de la commission, avec génération du
procès-verbal avant publication. Cela laisse le temps de traiter une réclamation.

**Retenu :** ______________________ ; **date :** __________

---

## 9. Réclamations et recours

**Question** — Quel délai et quelle procédure ?

À définir : délai de dépôt après publication (par exemple 48 h), autorité compétente, effet d'une
réclamation sur la publication des résultats, possibilité de scrutin partiel.

**Impact technique** — Le délai sera stocké dans `settings` (`elections.complaintWindowHours`).
Aucune annulation automatique : la décision reste humaine et journalisée.

**Retenu :** ______________________ ; **délai :** ______ h ; **date :** __________

---

## 10. Administration de la plateforme

**Question** — Qui détient les accès, et selon quelle procédure de transmission ?

À désigner nominativement :

| Accès | Titulaire | Suppléant |
| --- | --- | --- |
| Super administrateur technique | | |
| Président | | |
| Secrétariat général | | |
| Trésorerie | | |
| Commission électorale | | |

**Impact technique** — Chaque compte est nominatif : aucun compte partagé. La transmission se fait
par création d'un nouveau compte et désactivation de l'ancien, jamais par communication d'un mot
de passe. Les clés de scrutin sont conservées hors du serveur applicatif.

**Retenu :** ______________________ ; **date :** __________

---

## 11. Décisions techniques restant à confirmer

| Sujet | Question | Proposition |
| --- | --- | --- |
| Hébergement | VPS Sénégal / Europe ? | VPS 2 vCPU / 4 Go suffit pour 200-500 membres |
| Nom de domaine | `reem-missirah.sn` ou `.com` ? | Réserver les deux, rediriger vers le principal |
| Emails transactionnels | Fournisseur ? | SMTP dédié, pas de Gmail en production |
| Sauvegardes | Fréquence et rétention ? | Quotidienne chiffrée, 30 jours, test de restauration mensuel |
| Audit de sécurité | Interne ou externe ? | Externe avant la première élection réelle |
| Paiements Wave / Orange Money | Phase 1 ou ultérieure ? | Ultérieure : saisie manuelle du trésorier en V1 |

---

## 12. Ce qui bloque le développement sans ces décisions

| Fonctionnalité | Dépend de |
| --- | --- |
| Validation des adhésions | Décision 1 |
| Génération des cotisations | Décisions 2 et 3 |
| Import du corps électoral | Décisions 3 et 10 |
| Formulaire de candidature | Décision 4 |
| Écran de vote | Décision 6 |
| Publication des résultats | Décision 8 |
| Traitement des réclamations | Décision 9 |

Les phases 2 (socle, membres) et 3 (contenus) peuvent avancer avec des valeurs par défaut
réversibles. La **phase 4 (élections) ne doit pas être livrée avant validation des décisions 3, 4,
5, 6, 8 et 9**.

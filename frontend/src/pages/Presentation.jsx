import { Icon } from '../components/Icon.jsx';

const MISSIONS = [
  {
    icon: 'users',
    title: 'Rassembler',
    text: 'Créer un cadre de rencontre et de solidarité entre tous les élèves et étudiants originaires de Missirah.',
  },
  {
    icon: 'graduation-cap',
    title: 'Promouvoir l’excellence',
    text: 'Encourager la réussite scolaire et universitaire, valoriser les parcours et faciliter l’entraide académique.',
  },
  {
    icon: 'shield',
    title: 'Gouverner avec transparence',
    text: 'Garantir des élections régulières, vérifiables et démocratiques, et une gestion documentée des mandats.',
  },
];

const ROLES = [
  ['Super administrateur', 'Gestion technique complète de la plateforme et des accès.'],
  ['Président', 'Supervision de la vie associative.'],
  ['Secrétaire général', 'Gestion administrative et validation des adhésions.'],
  ['Trésorier', 'Cotisations, paiements et rapports financiers.'],
  ['Administrateur', 'Gestion quotidienne des contenus.'],
  ['Commission électorale', 'Organisation et supervision des scrutins.'],
  ['Candidat', 'Candidature et présentation du programme.'],
  ['Membre', 'Consultation, participation et vote.'],
  ['Visiteur', 'Consultation des contenus publics.'],
];

const DATA_POINTS = [
  [
    'Minimisation',
    'Seules les informations nécessaires au suivi de l’adhésion sont demandées : identité, contact, parcours académique et localisation.',
  ],
  [
    'Sécurité',
    'Mots de passe hachés avec Argon2id, communications chiffrées en HTTPS, contrôle d’accès par rôle et journal d’audit des opérations sensibles.',
  ],
  [
    'Confidentialité du vote',
    'Le choix d’un électeur n’est accessible ni aux administrateurs, ni aux candidats, ni à la commission.',
  ],
  [
    'Droits des personnes',
    'Consultation, rectification et suppression ou anonymisation des données selon les règles applicables et les durées de conservation définies.',
  ],
];

export function Presentation() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:py-16">
      <header className="max-w-3xl">
        <p className="eyebrow">L’association</p>
        <h1 className="mt-3 text-3xl text-brand-950 sm:text-4xl lg:text-5xl">
          Le Rassemblement des Élèves et Étudiants de Missirah
        </h1>
        <p className="prose-reem mt-5">
          Le REEM constitue un cadre de rassemblement, de solidarité, d’entraide et de promotion de
          l’excellence scolaire et universitaire des jeunes originaires de Missirah. Cette plateforme
          numérique est le patrimoine de l’association : elle ne dépend ni d’un développeur ni d’un
          membre du bureau, et sa gestion est transmise officiellement à chaque renouvellement.
        </p>
      </header>

      <section className="mt-12" aria-labelledby="missions-titre">
        <h2 id="missions-titre" className="sr-only">
          Nos missions
        </h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {MISSIONS.map((mission) => (
            <div key={mission.title} className="card">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-900">
                <Icon name={mission.icon} className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-display text-xl text-brand-950">{mission.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{mission.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16" aria-labelledby="roles-titre">
        <h2 id="roles-titre" className="text-2xl text-brand-950 sm:text-3xl">
          Rôles et permissions
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-700">
          Chaque compte reçoit un ou plusieurs rôles. Les permissions associées sont vérifiées côté
          serveur à chaque requête, jamais uniquement dans l’interface.
        </p>
        <div className="mt-6 overflow-x-auto rounded-2xl border border-sand-200 bg-white shadow-soft">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <caption className="sr-only">
              Rôles de la plateforme et responsabilités associées
            </caption>
            <thead className="bg-sand-100 text-xs font-semibold tracking-wide text-ink-700 uppercase">
              <tr>
                <th scope="col" className="px-5 py-3.5">
                  Profil
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Responsabilités
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-200">
              {ROLES.map(([role, responsibility]) => (
                <tr key={role}>
                  <th scope="row" className="px-5 py-3.5 align-top font-semibold text-ink-900">
                    {role}
                  </th>
                  <td className="px-5 py-3.5 text-ink-700">{responsibility}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="donnees-personnelles" className="mt-16 scroll-mt-28" aria-labelledby="donnees-titre">
        <h2 id="donnees-titre" className="text-2xl text-brand-950 sm:text-3xl">
          Protection des données personnelles
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {DATA_POINTS.map(([title, text]) => (
            <div key={title} className="card p-5">
              <h3 className="text-base font-semibold text-ink-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ink-700">
          Le traitement s’inscrit dans le cadre de la loi sénégalaise n° 2008-12 du 25 janvier 2008
          portant sur la protection des données à caractère personnel. Les formalités applicables
          auprès de la Commission de Protection des Données Personnelles (CDP) seront accomplies
          avant la mise en production.
        </p>
      </section>
    </div>
  );
}

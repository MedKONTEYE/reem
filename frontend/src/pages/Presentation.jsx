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
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-16">
      <header className="section-dark relative overflow-hidden rounded-[2.25rem] bg-brand-950 p-8 text-white shadow-lift sm:p-12">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-gold-400/20 blur-[90px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-brand-500/25 blur-[100px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -right-28 hidden h-80 w-80 -translate-y-1/2 rounded-full border border-gold-400/15 sm:block"
        />
        <div className="relative max-w-3xl">
          <p className="eyebrow-light">L’association</p>
          <h1 className="mt-5 font-display text-3xl leading-[1.08] font-semibold text-white sm:text-4xl lg:text-[3.1rem]">
            Le Rassemblement des Élèves et Étudiants de{' '}
            <span className="italic text-gold-400">Missirah</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-brand-100/85">
            Le REEM constitue un cadre de rassemblement, de solidarité, d’entraide et de promotion
            de l’excellence scolaire et universitaire des jeunes originaires de Missirah. Cette
            plateforme numérique est le patrimoine de l’association : elle ne dépend ni d’un
            développeur ni d’un membre du bureau, et sa gestion est transmise officiellement à
            chaque renouvellement.
          </p>
        </div>
      </header>

      <section className="mt-14" aria-labelledby="missions-titre">
        <h2 id="missions-titre" className="sr-only">
          Nos missions
        </h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {MISSIONS.map((mission, index) => (
            <div key={mission.title} className="card group overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-950 text-gold-300 transition-colors group-hover:bg-gold-400 group-hover:text-brand-950">
                  <Icon name={mission.icon} className="h-5 w-5" />
                </span>
                <span aria-hidden="true" className="font-display text-3xl font-semibold text-sand-200">
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-5 font-display text-xl leading-snug font-semibold text-brand-950">
                {mission.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-600">{mission.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16" aria-labelledby="roles-titre">
        <p className="eyebrow">Gouvernance</p>
        <h2 id="roles-titre" className="mt-4 text-2xl text-brand-950 sm:text-3xl">
          Rôles et permissions
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-700">
          Chaque compte reçoit un ou plusieurs rôles. Les permissions associées sont vérifiées côté
          serveur à chaque requête, jamais uniquement dans l’interface.
        </p>
        <div className="mt-6 overflow-x-auto rounded-3xl border border-sand-200 bg-white shadow-soft">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <caption className="sr-only">
              Rôles de la plateforme et responsabilités associées
            </caption>
            <thead className="bg-brand-950 text-[11px] font-bold tracking-[0.14em] text-gold-200 uppercase">
              <tr>
                <th scope="col" className="px-6 py-4">
                  Profil
                </th>
                <th scope="col" className="px-6 py-4">
                  Responsabilités
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-200">
              {ROLES.map(([role, responsibility]) => (
                <tr key={role} className="transition-colors hover:bg-sand-50/70">
                  <th scope="row" className="px-6 py-4 align-top font-semibold text-brand-950">
                    {role}
                  </th>
                  <td className="px-6 py-4 text-ink-700">{responsibility}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="donnees-personnelles" className="mt-16 scroll-mt-28" aria-labelledby="donnees-titre">
        <p className="eyebrow">Vos données</p>
        <h2 id="donnees-titre" className="mt-4 text-2xl text-brand-950 sm:text-3xl">
          Protection des données personnelles
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {DATA_POINTS.map(([title, text], index) => (
            <div key={title} className="card p-6">
              <span
                aria-hidden="true"
                className="font-display text-sm font-bold tracking-wide text-gold-600"
              >
                0{index + 1}
              </span>
              <h3 className="mt-2 font-display text-lg font-semibold text-brand-950">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 flex max-w-3xl items-start gap-3 rounded-2xl border border-brand-700/15 bg-brand-50 p-5 text-sm leading-relaxed text-brand-900">
          <Icon name="shield" className="mt-0.5 h-5 w-5 flex-none text-brand-800" />
          <span>
            Le traitement s’inscrit dans le cadre de la loi sénégalaise n° 2008-12 du 25 janvier 2008
            portant sur la protection des données à caractère personnel. Les formalités applicables
            auprès de la Commission de Protection des Données Personnelles (CDP) seront accomplies
            avant la mise en production.
          </span>
        </p>
      </section>
    </div>
  );
}

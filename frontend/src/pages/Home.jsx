import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';

const MODULES = [
  {
    icon: 'users',
    title: 'Gestion des membres',
    text: 'Dossier d’adhésion complet : niveau d’études, établissement, filière et statut de validation.',
    to: '/presentation',
  },
  {
    icon: 'megaphone',
    title: 'Actualités & annonces',
    text: 'Communiqués du bureau, vie universitaire, bourses et informations administratives.',
    to: '/actualites',
  },
  {
    icon: 'calendar',
    title: 'Événements',
    text: 'Assemblées générales, journées d’intégration, conférences : inscription et rappels.',
    to: '/evenements',
  },
  {
    icon: 'graduation-cap',
    title: 'Pédagogie & opportunités',
    text: 'Supports de cours, mémoires, offres de stage, emplois, bourses et concours.',
    to: '/opportunites',
  },
  {
    icon: 'wallet',
    title: 'Cotisations & finances',
    text: 'Suivi des cotisations annuelles, reçus et rapports financiers du bureau.',
    to: '/cotisations',
  },
  {
    icon: 'book-open',
    title: 'Bibliothèque documentaire',
    text: 'Statuts, règlement intérieur, procès-verbaux et rapports, avec accès contrôlé.',
    to: '/documents',
  },
];

const GUARANTEES = [
  {
    title: 'Un membre, un vote',
    text: 'Un seul bulletin par électeur et par poste, garanti par une contrainte d’unicité en base de données.',
  },
  {
    title: 'Confidentialité',
    text: 'Les bulletins ne contiennent aucune identité. Les administrateurs ne peuvent pas consulter un choix individuel.',
  },
  {
    title: 'Transparence',
    text: 'Décompte automatique, taux de participation vérifiable et procès-verbal électoral exportable.',
  },
  {
    title: 'Intégrité',
    text: 'Un bulletin déposé ne peut plus être modifié ni supprimé, et chaque opération sensible est journalisée.',
  },
];

const PROFILES = [
  { icon: 'users', title: 'Membre', text: 'Consulte, s’inscrit aux activités, suit ses cotisations et vote.' },
  { icon: 'building', title: 'Bureau', text: 'Publie, organise, valide les adhésions et pilote la trésorerie.' },
  { icon: 'shield', title: 'Commission électorale', text: 'Paramètre le scrutin, valide les candidatures, publie les résultats.' },
  { icon: 'ballot', title: 'Candidat', text: 'Dépose sa candidature, présente son programme et sa vision.' },
];

const STEPS = [
  {
    number: '01',
    title: 'Créez votre dossier',
    text: 'Quelques minutes suffisent pour renseigner votre identité, votre parcours et votre rattachement.',
  },
  {
    number: '02',
    title: 'Faites-le valider',
    text: 'Le secrétariat général vérifie les informations et valide votre adhésion au REEM.',
  },
  {
    number: '03',
    title: 'Participez pleinement',
    text: 'Actualités, événements, opportunités, cotisations et scrutins : tout est réuni au même endroit.',
  },
];

export function Home() {
  return (
    <>
      {/* ------------------------------------------------------------------ HERO */}
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_8%_0%,#d1fae0_0%,transparent_62%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(45%_45%_at_96%_8%,rgba(247,201,72,0.28)_0%,transparent_65%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(14,27,23,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(14,27,23,0.04)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(65%_60%_at_50%_15%,black,transparent)]" />
        </div>

        <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:pt-20 lg:pb-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-brand-700/20 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-brand-900 shadow-sm">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gold-600" />
              Plateforme officielle · Missirah, Sénégal
            </p>

            <h1 className="mt-6 font-display text-[2.5rem] leading-[1.05] text-brand-950 sm:text-6xl lg:text-[4.25rem]">
              Là où les élèves et étudiants de Missirah{' '}
              <span className="text-brand-700">se rassemblent</span>.
            </h1>

            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-700">
              Une plateforme associative pour rester connecté, suivre la vie du REEM, accéder aux
              opportunités et participer à des élections en ligne transparentes, sécurisées et
              démocratiques.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/inscription" className="btn-primary">
                Rejoindre le REEM
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
              <Link to="/elections" className="btn-secondary">
                <Icon name="ballot" className="h-4 w-4" />
                Découvrir le vote en ligne
              </Link>
            </div>

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-700">
              <li className="flex items-center gap-2">
                <Icon name="lock" className="h-4 w-4 text-brand-700" />
                Données protégées
              </li>
              <li className="flex items-center gap-2">
                <Icon name="shield" className="h-4 w-4 text-brand-700" />
                Loi n° 2008-12
              </li>
              <li className="flex items-center gap-2">
                <Icon name="users" className="h-4 w-4 text-brand-700" />
                Pensée pour le mobile
              </li>
            </ul>
          </div>

          {/* Carte « élections » */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-3 -z-10 hidden rounded-[2.5rem] border border-brand-700/15 bg-white/50 sm:block"
            />

            <div className="overflow-hidden rounded-[2rem] border border-sand-200 bg-white shadow-lift">
              <div className="relative overflow-hidden bg-brand-950 p-6 text-white sm:p-8">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-gold-400/20 blur-3xl"
                />
                <div className="relative flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-gold-400 uppercase">
                      Module central
                    </p>
                    <h2 className="mt-2 font-display text-3xl text-white">Élections en ligne</h2>
                  </div>
                  <span className="badge bg-white/10 text-white ring-1 ring-white/25">
                    Vote secret
                  </span>
                </div>
              </div>

              <ul className="space-y-4 p-6 sm:p-8">
                {GUARANTEES.map((item) => (
                  <li key={item.title} className="flex gap-3.5">
                    <span className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-full bg-brand-100 text-brand-900">
                      <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.8} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink-900">{item.title}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-ink-600">{item.text}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <p className="mx-6 mb-6 rounded-2xl bg-sand-50 p-4 text-sm leading-relaxed text-ink-700 sm:mx-8 sm:mb-8">
                Un électeur peut revenir plus tard pour voter aux postes restants, sans jamais
                pouvoir modifier un vote déjà validé.
              </p>
            </div>

            <div className="absolute -bottom-5 -left-3 hidden items-center gap-2.5 rounded-full border border-sand-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-900 shadow-lift sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-400 text-brand-950">
                <Icon name="check" className="h-4 w-4" strokeWidth={2.8} />
              </span>
              1 membre = 1 voix
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------------- MODULES */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24" aria-labelledby="modules-titre">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">La vie associative</p>
            <h2 id="modules-titre" className="mt-3 text-3xl text-brand-950 sm:text-4xl lg:text-5xl">
              Six espaces, une seule maison.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink-700">
              La plateforme ne se limite pas au vote : elle accompagne l’association au quotidien,
              entre deux scrutins.
            </p>
          </div>
          <p className="badge badge-neutral w-fit px-4 py-2 text-sm">6 modules complémentaires</p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((module, index) => (
            <Link
              key={module.title}
              to={module.to}
              className="card-interactive group flex flex-col"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-900 transition-colors group-hover:bg-brand-700 group-hover:text-white">
                  <Icon name={module.icon} className="h-5 w-5" />
                </span>
                <span aria-hidden="true" className="font-display text-2xl text-sand-300">
                  {String(index + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-semibold text-ink-900">{module.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-600">{module.text}</p>
              <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-800">
                Explorer
                <Icon
                  name="arrow-right"
                  className="h-4 w-4 transition-transform group-hover:translate-x-1"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------------------- ÉLECTIONS */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6" aria-labelledby="elections-titre">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-brand-950 text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-gold-400/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl"
          />

          <div className="relative grid gap-10 p-7 sm:p-12 lg:grid-cols-[1.05fr_0.95fr] lg:p-16">
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-gold-400 uppercase">
                Gouvernance démocratique
              </p>
              <h2 id="elections-titre" className="mt-4 text-3xl text-white sm:text-4xl lg:text-5xl">
                Des élections vérifiables, sans déplacement obligatoire.
              </h2>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-brand-100">
                La commission électorale crée le scrutin, configure les postes, valide les
                candidatures puis publie les résultats. Le système calcule le décompte et génère le
                procès-verbal ; il ne décide jamais seul de la validité d’une élection contestée.
              </p>

              <ol className="mt-8 space-y-5">
                {[
                  'La commission ouvre les candidatures et vérifie l’éligibilité de chaque dossier.',
                  'Les électeurs autorisés votent une fois par poste, avec un bulletin anonyme.',
                  'À la clôture, le décompte est automatique et le taux de participation publié.',
                ].map((step, index) => (
                  <li key={step} className="flex gap-4">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white/10 font-display text-base font-bold text-gold-400 ring-1 ring-white/15">
                      {index + 1}
                    </span>
                    <p className="pt-1.5 text-base leading-relaxed text-brand-50">{step}</p>
                  </li>
                ))}
              </ol>

              <div className="mt-9 flex flex-wrap gap-3">
                <Link to="/elections" className="btn-light">
                  Espace élections
                  <Icon name="arrow-right" className="h-4 w-4" />
                </Link>
                <Link to="/elections/resultats" className="btn-outline-light">
                  Consulter les résultats
                </Link>
              </div>
            </div>

            <div className="rounded-3xl border border-white/15 bg-white/5 p-6 sm:p-7">
              <p className="text-base font-semibold text-white">Mode de scrutin</p>
              <p className="mt-1.5 text-sm leading-relaxed text-brand-100">
                Configurable pour chaque élection, puis verrouillé dès l’ouverture des candidatures.
              </p>

              <div className="mt-6 space-y-3">
                <div className="rounded-2xl bg-white/10 p-5">
                  <p className="text-base font-semibold text-white">Vote uninominal</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-brand-100">
                    Un candidat par poste : président, trésorier, responsable communication…
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 p-5">
                  <p className="text-base font-semibold text-white">Vote par liste</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-brand-100">
                    Une équipe complète présentée par liste, pour un bureau élu en bloc.
                  </p>
                </div>
              </div>

              <p className="mt-6 flex items-start gap-2.5 text-sm leading-relaxed text-brand-200">
                <Icon name="shield" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
                Jetons de vote à usage unique, hachés avec deux clés distinctes : la liaison
                bulletin ↔ électeur est techniquement impossible.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- PARCOURS */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24" aria-labelledby="parcours-titre">
        <div className="max-w-2xl">
          <p className="eyebrow">Votre parcours</p>
          <h2 id="parcours-titre" className="mt-3 text-3xl text-brand-950 sm:text-4xl">
            De l’inscription à la participation, en trois étapes.
          </h2>
        </div>

        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step.number} className="card relative overflow-hidden">
              <span
                aria-hidden="true"
                className="font-display text-5xl font-bold text-brand-200"
              >
                {step.number}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-ink-900">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* -------------------------------------------------------------- PROFILS */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6" aria-labelledby="profils-titre">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <h2 id="profils-titre" className="text-3xl text-brand-950 sm:text-4xl">
              Un espace adapté à chaque rôle.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink-700">
              Les permissions sont configurables, conformément aux statuts et au règlement
              intérieur du REEM.
            </p>
          </div>
          <Link to="/presentation" className="btn-secondary w-fit py-2.5">
            En savoir plus
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PROFILES.map((profile) => (
            <div key={profile.title} className="card p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sand-100 text-brand-800">
                <Icon name={profile.icon} className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-ink-900">{profile.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{profile.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ CTA */}
      <section className="mx-auto mt-16 max-w-6xl px-4 sm:mt-20 sm:px-6">
        <div className="relative overflow-hidden rounded-[2.5rem] border border-brand-700/15 bg-brand-50 p-8 sm:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-10 h-64 w-64 rounded-full bg-gold-400/25 blur-3xl"
          />
          <div className="relative flex flex-col items-start justify-between gap-7 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="eyebrow">Adhésion</p>
              <h2 className="mt-3 text-3xl text-brand-950 sm:text-4xl">
                Vous êtes élève ou étudiant originaire de Missirah ?
              </h2>
              <p className="mt-4 text-base leading-relaxed text-ink-700">
                Créez votre dossier d’adhésion en quelques minutes. Le secrétariat général valide
                ensuite votre inscription avant l’ouverture des droits de vote.
              </p>
            </div>
            <div className="flex flex-none flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
              <Link to="/inscription" className="btn-primary">
                Créer mon compte
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
              <Link to="/connexion" className="btn-secondary">
                J’ai déjà un compte
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

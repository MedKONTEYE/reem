import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.jsx';
import logoUrl from '../logo.jpeg';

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

const VALUES = ['Rassembler', 'Entraider', 'Former', 'Réussir'];

export function Home() {
  return (
    <>
      {/* ------------------------------------------------------------------ HERO */}
      <section className="section-dark relative overflow-hidden bg-brand-950 text-white">
        <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-48 right-[-8rem] h-[34rem] w-[34rem] rounded-full bg-gold-400/20 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-56 left-[-10rem] h-[36rem] w-[36rem] rounded-full bg-brand-500/25 blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -right-56 hidden h-[44rem] w-[44rem] -translate-y-1/2 rounded-full border border-gold-400/15 lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -right-36 hidden h-[32rem] w-[32rem] -translate-y-1/2 rounded-full border border-gold-400/10 lg:block"
        />

        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-16 sm:px-6 lg:grid-cols-[1.06fr_0.94fr] lg:gap-12 lg:pt-20 lg:pb-24">
          <div>
            <p className="inline-flex items-center gap-2.5 rounded-full border border-gold-400/30 bg-white/[0.06] px-4 py-1.5 text-xs font-semibold text-gold-200 shadow-sm backdrop-blur-sm">
              <span aria-hidden="true" className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-gold-400/60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-gold-400" />
              </span>
              Plateforme officielle · Missirah, Sénégal
            </p>

            <h1 className="mt-7 font-display text-[2.75rem] leading-[1.03] font-semibold text-white sm:text-6xl lg:text-[4.4rem]">
              Là où les élèves et étudiants de Missirah{' '}
              <span className="italic text-gold-400">se rassemblent</span>.
            </h1>

            <p className="mt-7 max-w-xl text-lg leading-relaxed text-brand-100/90">
              Une plateforme associative pour rester connecté, suivre la vie du REEM, accéder aux
              opportunités et participer à des élections en ligne transparentes, sécurisées et
              démocratiques.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/inscription" className="btn-gold px-7">
                Rejoindre le REEM
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
              <Link to="/elections" className="btn-outline-light px-6">
                <Icon name="ballot" className="h-4 w-4 text-gold-300" />
                Découvrir le vote en ligne
              </Link>
            </div>

            <ul className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-brand-100/90">
              {[
                ['lock', 'Données protégées'],
                ['shield', 'Loi n° 2008-12'],
                ['users', 'Pensée pour le mobile'],
              ].map(([icon, label]) => (
                <li key={label} className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-gold-400/25 bg-gold-400/10 text-gold-300">
                    <Icon name={icon} className="h-3.5 w-3.5" />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </div>

          {/* Composition visuelle : carte de membre & sceaux */}
          <div className="relative mx-auto w-full max-w-[29rem]">
            <div
              aria-hidden="true"
              className="absolute inset-x-6 top-8 h-full rotate-[4deg] rounded-[2rem] border border-gold-400/25 bg-gradient-to-br from-brand-800 to-brand-900 shadow-2xl"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-4 top-4 h-full -rotate-[2deg] rounded-[2rem] border border-white/10 bg-brand-900/90 shadow-2xl"
            />

            <article
              aria-hidden="true"
              className="relative overflow-hidden rounded-[1.9rem] bg-[#fffdf8] shadow-[0_36px_80px_-28px_rgba(0,0,0,0.7)] ring-1 ring-white/40"
            >
              {/* Bandeau vert de la carte */}
              <div className="texture-weave relative overflow-hidden bg-gradient-to-br from-brand-900 via-brand-950 to-[#011a10] px-6 pt-6 pb-7 text-white sm:px-7">
                <div
                  aria-hidden="true"
                  className="absolute -top-16 -right-12 h-44 w-44 rounded-full border border-gold-400/25"
                />
                <div
                  aria-hidden="true"
                  className="absolute -top-8 -right-4 h-28 w-28 rounded-full border border-gold-400/20"
                />
                <div className="relative flex items-center gap-3.5">
                  <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-white p-1.5 shadow-lg ring-2 ring-gold-400/60">
                    <img src={logoUrl} alt="" className="h-full w-full rounded-xl object-contain" width="56" height="56" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-xl leading-tight font-bold tracking-tight sm:text-2xl">
                      CARTE DE MEMBRE
                    </p>
                    <p className="mt-1 text-[11px] font-semibold tracking-[0.12em] text-gold-300 uppercase">
                      Rassemblement des Élèves et Étudiants de Missirah
                    </p>
                  </div>
                </div>

                <div className="relative mt-7 flex items-center gap-4">
                  <span className="flex h-16 w-16 flex-none items-center justify-center rounded-2xl border border-gold-400/40 bg-gold-400/10 font-display text-2xl font-bold text-gold-300">
                    R
                  </span>
                  <div>
                    <p className="font-display text-2xl leading-tight text-white">Votre communauté</p>
                    <p className="mt-1 text-sm text-brand-100/80">Un espace, une identité, une voix.</p>
                  </div>
                </div>
                <div className="mt-6 flex items-center justify-between gap-3 text-[10px] font-bold tracking-[0.18em] text-brand-100/70 uppercase">
                  <span>Plateforme numérique officielle</span>
                  <span className="rounded-full bg-gold-400 px-2.5 py-1 tracking-[0.08em] text-brand-950">
                    Membre
                  </span>
                </div>
              </div>
              <div aria-hidden="true" className="h-1.5 bg-gradient-to-r from-gold-600 via-gold-400 to-gold-600" />

              {/* Corps de la carte */}
              <div className="px-6 py-6 sm:px-7">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold tracking-[0.18em] text-ink-600 uppercase">
                      Valeurs du REEM
                    </p>
                    <p className="mt-2 font-display text-2xl leading-snug text-brand-950">
                      Rassembler, former,
                      <br />
                      faire réussir.
                    </p>
                  </div>
                  <span className="flex h-16 w-16 flex-none flex-col items-center justify-center rounded-full border-2 border-dashed border-gold-600/60 text-center text-[8px] leading-tight font-bold tracking-wider text-gold-700 uppercase">
                    REEM
                    <span className="mt-0.5 text-[7px] font-semibold tracking-normal normal-case">
                      Missirah
                    </span>
                  </span>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-sand-200 pt-4 text-center">
                  {['Adhésion', 'Vie associative', 'Élections'].map((item) => (
                    <span
                      key={item}
                      className="rounded-xl bg-sand-50 px-2 py-2 text-[10px] font-semibold text-ink-700"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </article>

            {/* Bulles flottantes */}
            <div className="absolute -top-5 -right-3 hidden items-center gap-2 rounded-full border border-white/15 bg-white/95 px-3.5 py-2 text-xs font-bold text-brand-950 shadow-lift backdrop-blur sm:flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-950 text-gold-300">
                <Icon name="shield" className="h-3.5 w-3.5" />
              </span>
              Vote secret &amp; vérifiable
            </div>
            <div className="absolute -bottom-5 -left-3 flex items-center gap-2.5 rounded-full border border-sand-200 bg-white px-4 py-2.5 text-sm font-bold text-brand-950 shadow-lift">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-400 text-brand-950">
                <Icon name="check" className="h-4 w-4" strokeWidth={2.8} />
              </span>
              1 membre = 1 voix
            </div>
          </div>
        </div>

        {/* Piliers */}
        <div className="relative border-t border-white/10">
          <div className="mx-auto grid max-w-6xl gap-0 px-4 sm:grid-cols-3 sm:px-6">
            {[
              ['users', 'Adhésion numérique', 'Un dossier unique, suivi par le secrétariat général.'],
              ['megaphone', 'Vie associative', 'Actualités, événements et opportunités au même endroit.'],
              ['ballot', 'Scrutins transparents', 'Un vote secret, vérifiable et accessible à distance.'],
            ].map(([icon, title, text], index) => (
              <div
                key={title}
                className={`flex items-start gap-3.5 py-6 sm:px-6 ${
                  index > 0 ? 'border-t border-white/10 sm:border-t-0 sm:border-l' : ''
                }`}
              >
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-gold-400/25 bg-gold-400/10 text-gold-300">
                  <Icon name={icon} className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-white">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-brand-100/75">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bande de valeurs */}
      <div className="border-b border-sand-200 bg-sand-100/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 py-4 text-[11px] font-bold tracking-[0.2em] text-brand-900 uppercase sm:gap-x-8 sm:px-6">
          {VALUES.map((value, index) => (
            <span key={value} className="inline-flex items-center gap-6 sm:gap-8">
              {value}
              {index < VALUES.length - 1 && (
                <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-gold-500" />
              )}
            </span>
          ))}
        </div>
      </div>

      {/* --------------------------------------------------------------- MODULES */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28" aria-labelledby="modules-titre">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">La vie associative</p>
            <h2 id="modules-titre" className="mt-4 text-3xl text-brand-950 sm:text-4xl lg:text-5xl">
              Six espaces, une seule maison.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-ink-700">
              La plateforme ne se limite pas au vote : elle accompagne l’association au quotidien,
              entre deux scrutins.
            </p>
          </div>
          <p className="badge badge-neutral w-fit px-4 py-2 text-sm">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gold-600" />
            6 modules complémentaires
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((module, index) => (
            <Link
              key={module.title}
              to={module.to}
              className="group relative flex flex-col overflow-hidden rounded-[1.75rem] border border-sand-200/90 bg-white p-7 shadow-soft transition duration-300 hover:-translate-y-1.5 hover:border-gold-500/60 hover:shadow-lift"
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 bg-gradient-to-r from-brand-700 via-gold-400 to-transparent transition-transform duration-300 group-hover:scale-x-100"
              />
              <div className="flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-950 text-gold-300 shadow-sm transition-colors duration-300 group-hover:bg-gold-400 group-hover:text-brand-950">
                  <Icon name={module.icon} className="h-5 w-5" />
                </span>
                <span
                  aria-hidden="true"
                  className="font-display text-4xl leading-none font-semibold text-sand-200 transition-colors duration-300 group-hover:text-gold-200"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="mt-6 font-display text-[1.35rem] leading-snug font-semibold text-brand-950">
                {module.title}
              </h3>
              <p className="mt-2.5 flex-1 text-sm leading-relaxed text-ink-600">{module.text}</p>
              <span className="mt-6 flex items-center justify-between border-t border-sand-200 pt-5 text-sm font-bold text-brand-900">
                Explorer
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sand-100 text-brand-900 transition-all duration-300 group-hover:bg-brand-950 group-hover:text-gold-300">
                  <Icon name="arrow-right" className="h-4 w-4" />
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------------------- ÉLECTIONS */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6" aria-labelledby="elections-titre">
        <div className="section-dark relative overflow-hidden rounded-[2.5rem] bg-brand-950 text-white shadow-lift">
          <div aria-hidden="true" className="texture-weave pointer-events-none absolute inset-0 opacity-60" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 right-0 h-96 w-96 rounded-full bg-gold-400/18 blur-[100px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-36 -left-24 h-[28rem] w-[28rem] rounded-full bg-brand-500/22 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -left-40 h-[30rem] w-[30rem] -translate-y-1/2 rounded-full border border-gold-400/10"
          />

          <div className="relative grid gap-12 p-7 sm:p-12 lg:grid-cols-[1.05fr_0.95fr] lg:p-16">
            <div>
              <p className="eyebrow-light">Gouvernance démocratique</p>
              <h2 id="elections-titre" className="mt-5 text-3xl text-white sm:text-4xl lg:text-[2.9rem]">
                Des élections <span className="italic text-gold-400">vérifiables</span>, sans
                déplacement obligatoire.
              </h2>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-brand-100/85">
                La commission électorale crée le scrutin, configure les postes, valide les
                candidatures puis publie les résultats. Le système calcule le décompte et génère le
                procès-verbal ; il ne décide jamais seul de la validité d’une élection contestée.
              </p>

              <ol className="mt-9 space-y-5">
                {[
                  'La commission ouvre les candidatures et vérifie l’éligibilité de chaque dossier.',
                  'Les électeurs autorisés votent une fois par poste, avec un bulletin anonyme.',
                  'À la clôture, le décompte est automatique et le taux de participation publié.',
                ].map((step, index) => (
                  <li key={step} className="flex gap-4">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full border border-gold-400/30 bg-gold-400/10 font-display text-base font-bold text-gold-300">
                      {index + 1}
                    </span>
                    <p className="pt-1.5 text-base leading-relaxed text-brand-50">{step}</p>
                  </li>
                ))}
              </ol>

              <div className="mt-10 flex flex-wrap gap-3">
                <Link to="/elections" className="btn-gold">
                  Espace élections
                  <Icon name="arrow-right" className="h-4 w-4" />
                </Link>
                <Link to="/elections/resultats" className="btn-outline-light">
                  Consulter les résultats
                </Link>
              </div>
            </div>

            <div className="relative">
              <div className="rounded-[2rem] border border-white/15 bg-white/[0.06] p-6 backdrop-blur-sm sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-2xl font-semibold text-white">Mode de scrutin</p>
                    <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-brand-100/80">
                      Configurable pour chaque élection, puis verrouillé dès l’ouverture des
                      candidatures.
                    </p>
                  </div>
                  <span className="badge bg-gold-400 text-brand-950">Vote secret</span>
                </div>

                <div className="mt-7 space-y-3">
                  <div className="group rounded-2xl border border-white/10 bg-white/[0.07] p-5 transition-colors hover:border-gold-400/30 hover:bg-white/[0.1]">
                    <div className="flex items-start gap-3.5">
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gold-400/15 text-gold-300">
                        <Icon name="user" className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-base font-semibold text-white">Vote uninominal</p>
                        <p className="mt-1 text-sm leading-relaxed text-brand-100/80">
                          Un candidat par poste : président, trésorier, responsable communication…
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="group rounded-2xl border border-white/10 bg-white/[0.07] p-5 transition-colors hover:border-gold-400/30 hover:bg-white/[0.1]">
                    <div className="flex items-start gap-3.5">
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gold-400/15 text-gold-300">
                        <Icon name="users" className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-base font-semibold text-white">Vote par liste</p>
                        <p className="mt-1 text-sm leading-relaxed text-brand-100/80">
                          Une équipe complète présentée par liste, pour un bureau élu en bloc.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <ul className="mt-7 space-y-3 border-t border-white/10 pt-6">
                  {GUARANTEES.slice(0, 2).map((item) => (
                    <li key={item.title} className="flex items-start gap-2.5 text-sm leading-relaxed text-brand-100/85">
                      <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-gold-400" strokeWidth={2.6} />
                      <span>
                        <strong className="font-semibold text-white">{item.title}.</strong> {item.text}
                      </span>
                    </li>
                  ))}
                </ul>

                <p className="mt-5 flex items-start gap-2.5 rounded-2xl border border-gold-400/20 bg-gold-400/10 p-4 text-sm leading-relaxed text-gold-200">
                  <Icon name="shield" className="mt-0.5 h-4 w-4 flex-none text-gold-400" />
                  Jetons de vote à usage unique, hachés avec deux clés distinctes : la liaison
                  bulletin ↔ électeur est techniquement impossible.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- PARCOURS */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28" aria-labelledby="parcours-titre">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow justify-center">Votre parcours</p>
          <h2 id="parcours-titre" className="mt-4 text-3xl text-brand-950 sm:text-4xl lg:text-[2.75rem]">
            De l’inscription à la participation, en trois étapes.
          </h2>
        </div>

        <div className="relative mt-14">
          <div
            aria-hidden="true"
            className="absolute top-7 right-[16.66%] left-[16.66%] hidden h-px bg-gradient-to-r from-brand-700/15 via-gold-500/70 to-brand-700/15 md:block"
          />
          <ol className="grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.number} className="relative flex flex-col items-center text-center">
                <span className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full bg-brand-950 font-display text-xl font-bold text-gold-300 shadow-lift ring-8 ring-sand-50">
                  {step.number}
                </span>
                <div className="mt-7 w-full flex-1 rounded-[1.75rem] border border-sand-200/90 bg-white p-7 shadow-soft">
                  <h3 className="font-display text-xl font-semibold text-brand-950">{step.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-600">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* -------------------------------------------------------------- PROFILS */}
      <section
        className="relative overflow-hidden border-y border-sand-200 bg-sand-100/60 py-20 lg:py-24"
        aria-labelledby="profils-titre"
      >
        <div aria-hidden="true" className="texture-weave-dark pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl">
              <p className="eyebrow">Une place pour chacun</p>
              <h2 id="profils-titre" className="mt-4 text-3xl text-brand-950 sm:text-4xl">
                Un espace adapté à chaque rôle.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-ink-700">
                Les permissions sont configurables, conformément aux statuts et au règlement
                intérieur du REEM.
              </p>
            </div>
            <Link to="/presentation" className="btn-secondary w-fit">
              En savoir plus
              <Icon name="arrow-right" className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROFILES.map((profile, index) => (
              <div
                key={profile.title}
                className="group rounded-[1.75rem] border border-sand-200/90 bg-white p-6 shadow-soft transition duration-300 hover:-translate-y-1 hover:border-gold-500/60 hover:shadow-lift"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-950 text-gold-300 transition-colors group-hover:bg-gold-400 group-hover:text-brand-950">
                    <Icon name={profile.icon} className="h-5 w-5" />
                  </span>
                  <span aria-hidden="true" className="font-display text-sm font-bold text-sand-300">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-xl font-semibold text-brand-950">{profile.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{profile.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ CTA */}
      <section className="mx-auto mt-20 max-w-6xl px-4 sm:mt-24 sm:px-6">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-gold-300 via-gold-400 to-gold-600 p-8 text-brand-950 shadow-lift sm:p-12 lg:p-16">
          <div aria-hidden="true" className="texture-weave-dark pointer-events-none absolute inset-0 opacity-70" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -right-16 h-72 w-72 rounded-full border border-brand-950/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-4 h-44 w-44 rounded-full border border-brand-950/15"
          />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-[0.7rem] font-bold tracking-[0.2em] text-brand-900 uppercase">
                <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-brand-950" />
                Adhésion
              </p>
              <h2 className="mt-4 text-3xl text-brand-950 sm:text-4xl lg:text-[2.85rem]">
                Vous êtes élève ou étudiant originaire de Missirah ?
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-brand-950/80">
                Créez votre dossier d’adhésion en quelques minutes. Le secrétariat général valide
                ensuite votre inscription avant l’ouverture des droits de vote.
              </p>
            </div>
            <div className="flex w-full flex-none flex-col gap-3 sm:w-auto sm:flex-row lg:flex-col xl:flex-row">
              <Link to="/inscription" className="btn-primary">
                Créer mon compte
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
              <Link
                to="/connexion"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-brand-950/25 bg-white/60 px-6 py-3 text-sm font-semibold text-brand-950 transition-colors hover:bg-white"
              >
                J’ai déjà un compte
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

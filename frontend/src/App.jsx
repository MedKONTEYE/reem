import { Route, Routes } from 'react-router-dom';
import { PublicLayout } from './layouts/PublicLayout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { Home } from './pages/Home.jsx';
import { Login } from './pages/Login.jsx';
import { Register } from './pages/Register.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { Account } from './pages/Account.jsx';
import { MyCard } from './pages/MyCard.jsx';
import { AdminMemberships } from './pages/AdminMemberships.jsx';
import { AdminUsers } from './pages/AdminUsers.jsx';
import { Presentation } from './pages/Presentation.jsx';
import { ModulePage } from './pages/ModulePage.jsx';
import { Elections } from './pages/Elections.jsx';
import { ElectionDetail } from './pages/ElectionDetail.jsx';
import { ElectionResults } from './pages/ElectionResults.jsx';
import { NotFound } from './pages/NotFound.jsx';

/**
 * Correspondance entre les 15 pages du cahier des charges et les routes.
 * Les écrans marqués « phase 3/4 » utilisent ModulePage tant que leur API
 * n'est pas branchée : aucun contenu factice n'est affiché.
 */
export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />

        <Route
          path="actualites"
          element={
            <ModulePage
              phase="Phase 3 — Vie associative"
              title="Actualités et annonces"
              icon="megaphone"
              description="Les communiqués officiels du bureau, la vie universitaire, les bourses et les informations administratives seront publiés ici, avec un classement par catégorie."
              items={[
                'Publication d’actualités, annonces et communiqués',
                'Photos, vidéos et documents joints',
                'Commentaires et réactions modérés',
                'Archivage et notification des membres',
              ]}
            />
          }
        />

        <Route
          path="evenements"
          element={
            <ModulePage
              phase="Phase 3 — Vie associative"
              title="Événements et activités"
              icon="calendar"
              description="Assemblées générales, journées d’intégration, conférences, activités sportives : chaque événement aura sa fiche, ses inscriptions et son compte rendu."
              items={[
                'Création et publication d’événements',
                'Inscription et confirmation de participation',
                'Rappels automatiques',
                'Compte rendu et archivage après l’activité',
              ]}
            />
          }
        />

        <Route
          path="opportunites"
          element={
            <ModulePage
              phase="Phase 3 — Pédagogie"
              title="Opportunités et ressources"
              icon="graduation-cap"
              description="Stages, emplois, bourses, concours et formations : les opportunités utiles aux élèves et étudiants de Missirah, filtrables par domaine et par niveau."
              items={[
                'Offres de stage et d’emploi',
                'Bourses d’études et concours',
                'Supports pédagogiques et mémoires autorisés',
                'Recherche par filière et niveau',
              ]}
            />
          }
        />

        <Route path="elections" element={<Elections />} />
        <Route path="elections/resultats" element={<ElectionResults />} />
        <Route path="elections/:slug" element={<ElectionDetail />} />

        <Route
          path="documents"
          element={
            <ModulePage
              phase="Phase 3 — Bibliothèque"
              title="Bibliothèque documentaire"
              icon="book-open"
              description="Statuts, règlement intérieur, procès-verbaux des assemblées générales, rapports d’activité et rapports financiers, avec un accès limité selon les responsabilités."
              items={[
                'Classement par catégorie de document',
                'Versionnage des documents officiels',
                'Téléchargement contrôlé par rôle',
                'Archives photographiques',
              ]}
            />
          }
        />

        <Route
          path="cotisations"
          element={
            <ModulePage
              phase="Phase 3 — Finances"
              title="Cotisations et contributions"
              icon="wallet"
              description="Suivi des cotisations annuelles, enregistrement des paiements, reçus et rapports financiers réservés aux responsables autorisés."
              items={[
                'Définition des montants annuels',
                'Enregistrement des paiements et reçus',
                'Suivi des membres à jour',
                'Tableau de bord financier du trésorier',
              ]}
            />
          }
        />

        <Route
          path="tableau-de-bord"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="parametres"
          element={
            <ProtectedRoute>
              <Account />
            </ProtectedRoute>
          }
        />

        <Route path="presentation" element={<Presentation />} />
        <Route path="connexion" element={<Login />} />
        <Route path="inscription" element={<Register />} />
        <Route
          path="ma-carte"
          element={
            <ProtectedRoute>
              <MyCard />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/adhesions"
          element={
            <ProtectedRoute>
              <AdminMemberships />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/utilisateurs"
          element={
            <ProtectedRoute>
              <AdminUsers />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}


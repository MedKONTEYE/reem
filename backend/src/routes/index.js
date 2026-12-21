import { Router } from 'express';
import { ok } from '../utils/http.js';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import membershipRoutes from './membership.routes.js';
import userAdminRoutes from './userAdmin.routes.js';
import electionRoutes from './election.routes.js';
import candidacyRoutes from './candidacy.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/memberships', membershipRoutes);
router.use('/users', userAdminRoutes);
router.use('/elections', electionRoutes);
router.use('/candidacies', candidacyRoutes);

/**
 * Index de l'API : utile pour vérifier le déploiement et suivre l'avancement,
 * sans exposer d'information sensible.
 */
router.get('/', (req, res) =>
  ok(res, {
    name: 'REEM API',
    description: 'Plateforme numérique du Rassemblement des Élèves et Étudiants de Missirah',
    version: '0.1.0',
    documentation: '/documentation/API.md',
    modules: {
      auth: 'ready',
      memberships: 'ready',
      users: 'ready',
      members: 'planned',
      announcements: 'planned',
      events: 'planned',
      documents: 'planned',
      opportunities: 'planned',
      finance: 'planned',
      elections: 'ready',
      candidacies: 'ready',
      complaints: 'planned',
      notifications: 'planned',
      reports: 'planned',
    },
  }),
);

// ---------------------------------------------------------------------------
// Montages à activer au fur et à mesure des phases du cahier des charges :
//
// router.use('/members', memberRoutes);            // Phase 2
// router.use('/roles', roleRoutes);                // Phase 2
// router.use('/announcements', announcementRoutes);// Phase 3
// router.use('/events', eventRoutes);              // Phase 3
// router.use('/documents', documentRoutes);        // Phase 3
// router.use('/opportunities', opportunityRoutes); // Phase 3
// router.use('/contributions', contributionRoutes);// Phase 3
// router.use('/notifications', notificationRoutes);// Phase 3
// Candidatures, réclamations et rapports restent à livrer (phase 4).
// router.use('/complaints', complaintRoutes);      // Phase 4
// router.use('/reports', reportRoutes);            // Phase 4
// ---------------------------------------------------------------------------

export default router;

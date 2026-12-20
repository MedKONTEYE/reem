import { Router } from 'express';
import { live, ready } from '../controllers/health.controller.js';

const router = Router();

// Sonde de vivacité : ne touche pas la base, utilisée par le load balancer.
router.get('/live', live);

// Sonde de disponibilité : vérifie la connexion PostgreSQL.
router.get('/ready', ready);

// Alias par défaut.
router.get('/', ready);

export default router;

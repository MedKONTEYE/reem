import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { csrfGuard } from '../middlewares/csrf.js';
import { requireParam, validate } from '../middlewares/validate.js';
import {
  rejectCandidacySchema,
  updateCandidacySchema,
} from '../validators/elections.js';
import {
  rejectCandidacyController,
  submitCandidacyController,
  updateCandidacyController,
  validateCandidacyController,
} from '../controllers/candidacy.controller.js';

const router = Router();

router.use(csrfGuard);
router.use(authenticate);

router.patch(
  '/:id',
  requireParam('id'),
  validate({ body: updateCandidacySchema }),
  updateCandidacyController,
);
router.post('/:id/submit', requireParam('id'), submitCandidacyController);
router.post(
  '/:id/validate',
  authorize('elections:candidacies_review'),
  requireParam('id'),
  validateCandidacyController,
);
router.post(
  '/:id/reject',
  authorize('elections:candidacies_review'),
  requireParam('id'),
  validate({ body: rejectCandidacySchema }),
  rejectCandidacyController,
);

export default router;

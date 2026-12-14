import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { csrfGuard } from '../middlewares/csrf.js';
import { validate, requireParam } from '../middlewares/validate.js';
import { handlePhotoUpload } from '../middlewares/uploadPhoto.js';
import {
  listRequestsQuerySchema,
  listCardsQuerySchema,
  listRenewalsQuerySchema,
  reasonBodySchema,
  optionalReasonBodySchema,
  renewalDecisionSchema,
} from '../validators/membership.js';
import {
  getMyMembership,
  submitMyRequest,
  submitMyRenewal,
  uploadMyPhoto,
  getMyPhoto,
  downloadMyCardImage,
} from '../controllers/membership.controller.js';
import {
  listRequests,
  getRequest,
  approveRequest,
  rejectRequest,
  listCards,
  getCard,
  downloadCardImage,
  suspendCardAdmin,
  revokeCardAdmin,
  reactivateCardAdmin,
  reissueCardAdmin,
  listRenewals,
  decideRenewalAdmin,
  suspendMember,
  reactivateMember,
  revokeMember,
  getMemberHistory,
  getMemberPhotoAdmin,
} from '../controllers/adminMembership.controller.js';

const router = Router();

router.use(csrfGuard);

// ---------------------------------------------------------------------------
// Espace membre
// ---------------------------------------------------------------------------
router.use('/me', authenticate);
router.get('/me', getMyMembership);
router.post('/me/requests', submitMyRequest);
router.post('/me/renewals', submitMyRenewal);
router.post('/me/photo', handlePhotoUpload, uploadMyPhoto);
router.get('/me/photo', getMyPhoto);
router.get('/me/card/image', downloadMyCardImage);

// ---------------------------------------------------------------------------
// Administration (adhésions)
// ---------------------------------------------------------------------------
router.get('/admin/requests', authenticate, authorize('members:read'), validate({ query: listRequestsQuerySchema }), listRequests);
router.get('/admin/requests/:id', authenticate, authorize('members:read'), requireParam('id'), getRequest);
router.post('/admin/requests/:id/approve', authenticate, authorize('members:validate'), requireParam('id'), validate({ body: optionalReasonBodySchema }), approveRequest);
router.post('/admin/requests/:id/reject', authenticate, authorize('members:validate'), requireParam('id'), validate({ body: reasonBodySchema }), rejectRequest);

// ---------------------------------------------------------------------------
// Administration (cartes de membre)
// ---------------------------------------------------------------------------
router.get('/admin/cards', authenticate, authorize('cards:read'), validate({ query: listCardsQuerySchema }), listCards);
router.get('/admin/cards/:id', authenticate, authorize('cards:read'), requireParam('id'), getCard);
router.get('/admin/cards/:id/image', authenticate, authorize('cards:read'), requireParam('id'), downloadCardImage);
router.post('/admin/cards/:id/suspend', authenticate, authorize('cards:manage'), requireParam('id'), validate({ body: reasonBodySchema }), suspendCardAdmin);
router.post('/admin/cards/:id/revoke', authenticate, authorize('cards:manage'), requireParam('id'), validate({ body: reasonBodySchema }), revokeCardAdmin);
router.post('/admin/cards/:id/reactivate', authenticate, authorize('cards:manage'), requireParam('id'), reactivateCardAdmin);
router.post('/admin/cards/:id/reissue', authenticate, authorize('cards:manage'), requireParam('id'), reissueCardAdmin);

// ---------------------------------------------------------------------------
// Administration (renouvellements)
// ---------------------------------------------------------------------------
router.get('/admin/renewals', authenticate, authorize('members:read'), validate({ query: listRenewalsQuerySchema }), listRenewals);
router.post('/admin/renewals/:id/decide', authenticate, authorize('members:validate'), requireParam('id'), validate({ body: renewalDecisionSchema }), decideRenewalAdmin);

// ---------------------------------------------------------------------------
// Administration (adhésion d'un membre : suspension, historique, photo)
// ---------------------------------------------------------------------------
router.post('/admin/members/:memberId/suspend', authenticate, authorize('members:validate'), requireParam('memberId'), validate({ body: reasonBodySchema }), suspendMember);
router.post('/admin/members/:memberId/reactivate', authenticate, authorize('members:validate'), requireParam('memberId'), reactivateMember);
router.post('/admin/members/:memberId/revoke', authenticate, authorize('members:validate'), requireParam('memberId'), validate({ body: reasonBodySchema }), revokeMember);
router.get('/admin/members/:memberId/history', authenticate, authorize('members:read'), requireParam('memberId'), getMemberHistory);
router.get('/admin/members/:memberId/photo', authenticate, authorize('members:read'), requireParam('memberId'), getMemberPhotoAdmin);

export default router;

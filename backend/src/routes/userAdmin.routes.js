import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { csrfGuard } from '../middlewares/csrf.js';
import { validate, requireParam } from '../middlewares/validate.js';
import { optionalReasonBodySchema } from '../validators/membership.js';
import {
  listUsersQuerySchema,
  createUserSchema,
  updateUserSchema,
  resetPasswordSchema,
} from '../validators/users.js';
import {
  listUsers,
  getUser,
  createUser,
  updateUser,
  blockUser,
  unblockUser,
  deleteUser,
  resetUserPassword,
} from '../controllers/userAdmin.controller.js';

const router = Router();

router.use(csrfGuard);
router.use(authenticate, authorize('users:manage'));

router.get('/', validate({ query: listUsersQuerySchema }), listUsers);
router.get('/:id', requireParam('id'), getUser);
router.post('/', validate({ body: createUserSchema }), createUser);
router.patch('/:id', requireParam('id'), validate({ body: updateUserSchema }), updateUser);
router.post('/:id/block', requireParam('id'), validate({ body: optionalReasonBodySchema }), blockUser);
router.post('/:id/unblock', requireParam('id'), unblockUser);
router.delete('/:id', requireParam('id'), deleteUser);
router.post('/:id/password', requireParam('id'), validate({ body: resetPasswordSchema }), resetUserPassword);

export default router;

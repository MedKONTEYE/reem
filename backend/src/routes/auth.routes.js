import { Router } from 'express';
import { activityLimiter, authLimiter, refreshLimiter } from '../middlewares/rateLimits.js';
import { authenticate } from '../middlewares/authenticate.js';
import { csrfGuard } from '../middlewares/csrf.js';
import { validate } from '../middlewares/validate.js';
import {
  loginSchema,
  registerSchema,
  changePasswordSchema,
} from '../validators/auth.js';
import {
  register,
  login,
  refresh,
  logout,
  activity,
  me,
  changePassword,
} from '../controllers/auth.controller.js';

const router = Router();

router.use(csrfGuard);

router.post('/register', authLimiter, validate({ body: registerSchema }), register);
router.post('/login', authLimiter, validate({ body: loginSchema }), login);
router.post('/refresh', refreshLimiter, refresh);
router.post('/logout', refreshLimiter, logout);

router.post('/activity', authenticate, activityLimiter, activity);
router.get('/me', authenticate, me);
router.post('/change-password', authenticate, authLimiter, validate({ body: changePasswordSchema }), changePassword);

export default router;

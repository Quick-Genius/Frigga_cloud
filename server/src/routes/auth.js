import { Router } from 'express';
import {
  clerkExchange,
  login,
  me,
  register,
  sendTestEmail,
  updateMe,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import {
  clerkExchangeSchema,
  loginSchema,
  registerSchema,
  testEmailSchema,
  updateProfileSchema,
} from '../validations/auth.schema.js';

const router = Router();

router.post('/register', authRateLimiter, validate(registerSchema), register);
router.post('/login', authRateLimiter, validate(loginSchema), login);
router.post('/clerk', authRateLimiter, validate(clerkExchangeSchema), clerkExchange);
router.get('/me', authenticate, me);
router.patch('/me', authenticate, validate(updateProfileSchema), updateMe);
router.post(
  '/me/test-email',
  authenticate,
  authRateLimiter,
  validate(testEmailSchema),
  sendTestEmail
);

export default router;

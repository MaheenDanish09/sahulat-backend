import express from 'express';
import {
  claimInitialAdmin,
  getBootstrapStatus,
  getMe,
  login,
  register,
} from '../controllers/authController.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

router.get('/bootstrap-status', getBootstrapStatus);
router.post('/claim-admin', claimInitialAdmin);
router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticateJWT, getMe);

export default router;

import express from 'express';
import { uploadMiddleware } from '../config/cloudinary.js';
import {
  adminListProviders,
  adminReviewProvider,
  applyOrUpdateProvider,
  getMyProviderProfile,
  listPublicProviders,
  servePreviewDocument,
} from '../controllers/providerController.js';
import { authenticateJWT, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Public verified provider directory
router.get('/', listPublicProviders);

// Preview-mode uploaded document viewer
router.get('/documents/:docId', servePreviewDocument);

// Provider self-service routes
router.get('/me', authenticateJWT, requireRole('Provider'), getMyProviderProfile);
router.post(
  '/apply',
  authenticateJWT,
  requireRole('Provider'),
  uploadMiddleware.array('documents', 4),
  applyOrUpdateProvider
);

// Admin verification routes
router.get('/admin/all', authenticateJWT, requireRole('Admin'), adminListProviders);
router.patch('/admin/:id/verify', authenticateJWT, requireRole('Admin'), adminReviewProvider);

export default router;

import express from 'express';
import {
  createBooking,
  getBookingById,
  getBookings,
  updateBookingStatus,
} from '../controllers/bookingController.js';
import { authenticateJWT, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticateJWT);

router.get('/', getBookings);
router.post('/', requireRole('Customer', 'Admin'), createBooking);
router.get('/:id', getBookingById);
router.patch('/:id/status', updateBookingStatus);

export default router;

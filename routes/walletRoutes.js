import express from 'express';
import {
  getBookingReceipt,
  getWalletSummary,
  payBookingWithWallet,
  topUpWallet,
} from '../controllers/walletController.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticateJWT);

router.get('/', getWalletSummary);
router.post('/topup', topUpWallet);
router.post('/pay/:bookingId', payBookingWithWallet);
router.get('/receipt/:bookingId', getBookingReceipt);

export default router;

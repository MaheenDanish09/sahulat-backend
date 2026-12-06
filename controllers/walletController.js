import crypto from 'crypto';
import { store } from '../db/store.js';
import { asPlainString } from '../middleware/auth.js';
import { dispatchNotification, publishEvent } from '../events.js';

/**
 * GET /api/wallet
 * Returns current Sahulat Wallet PKR balance and transaction history.
 */
export async function getWalletSummary(req, res) {
  try {
    const user = await store.findUserById(req.user._id);
    const transactions = await store.listWalletTransactions(req.user._id);
    res.json({
      walletBalance: user?.walletBalance ?? 0,
      transactions,
    });
  } catch {
    res.status(500).json({ error: 'Failed to load Sahulat Wallet.' });
  }
}

/**
 * POST /api/wallet/topup
 * Simulated Sahulat Wallet PKR top-up with idempotency check.
 */
export async function topUpWallet(req, res) {
  try {
    const amount = Number(req.body.amount);
    const idempotencyKey =
      asPlainString(req.headers['idempotency-key']) ||
      asPlainString(req.body.idempotencyKey) ||
      `topup_${crypto.randomUUID()}`;

    if (Number.isNaN(amount) || amount < 500 || amount > 100000) {
      return res.status(400).json({
        error: 'Top-up amount must be between PKR 500 and PKR 100,000.',
      });
    }

    const existingTx = await store.findTransactionByIdempotencyKey(idempotencyKey);
    if (existingTx) {
      const user = await store.findUserById(req.user._id);
      return res.json({
        idempotentReplay: true,
        walletBalance: user.walletBalance,
        transaction: existingTx,
      });
    }

    const updatedUser = await store.creditWallet(req.user._id, amount);
    const receiptNumber = store.generateReceiptNumber();
    const transaction = await store.createWalletTransaction({
      user: req.user._id,
      booking: null,
      trackingNumber: '',
      type: 'TopUp',
      amount,
      balanceAfter: updatedUser.walletBalance,
      idempotencyKey,
      receiptNumber,
      description: `Sahulat Wallet Top-Up (PKR ${amount.toLocaleString()})`,
    });

    res.status(201).json({
      idempotentReplay: false,
      walletBalance: updatedUser.walletBalance,
      transaction,
    });
  } catch {
    res.status(500).json({ error: 'Wallet top-up failed.' });
  }
}

/**
 * POST /api/wallet/pay/:bookingId
 * Idempotent Sahulat Wallet payment for a booking.
 * Prevents double-charging on network retries using idempotencyKey + booking state check.
 */
export async function payBookingWithWallet(req, res) {
  try {
    const bookingId = asPlainString(req.params.bookingId);
    const idempotencyKey =
      asPlainString(req.headers['idempotency-key']) ||
      asPlainString(req.body.idempotencyKey);

    if (!idempotencyKey) {
      return res.status(400).json({
        error: 'Idempotency-Key header or idempotencyKey field is required.',
      });
    }

    // 1. Check idempotency key first (safe replay on client retry)
    const existingByKey = await store.findTransactionByIdempotencyKey(idempotencyKey);
    if (existingByKey) {
      const booking = await store.findBookingById(bookingId);
      const user = await store.findUserById(req.user._id);
      return res.json({
        idempotentReplay: true,
        message: 'Idempotent replay: payment already processed.',
        booking,
        transaction: existingByKey,
        walletBalance: user.walletBalance,
      });
    }

    const booking = await store.findBookingById(bookingId);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }

    const customerId = String(booking.customer?._id || booking.customer);
    if (req.user.role !== 'Admin' && customerId !== String(req.user._id)) {
      return res.status(403).json({ error: 'You can only pay for your own bookings.' });
    }

    if (booking.status === 'Cancelled') {
      return res.status(400).json({ error: 'Cannot pay for a cancelled booking.' });
    }

    // 2. Guard against double-charging an already paid booking with a new key
    if (booking.paymentStatus === 'Paid') {
      const existingBookingTx = await store.findTransactionByBookingId(booking._id);
      const user = await store.findUserById(customerId);
      return res.json({
        idempotentReplay: true,
        message: 'Booking is already paid. Returning existing receipt.',
        booking,
        transaction: existingBookingTx,
        walletBalance: user.walletBalance,
      });
    }

    // 3. Atomic balance deduction (checks walletBalance >= booking.amount)
    const debitedUser = await store.debitWalletAtomic(customerId, booking.amount);
    if (!debitedUser) {
      return res.status(400).json({
        error: 'Insufficient Sahulat Wallet balance. Please top up your wallet first.',
      });
    }

    const receiptNumber = store.generateReceiptNumber();
    const paidAt = new Date();

    let transaction;
    try {
      transaction = await store.createWalletTransaction({
        user: customerId,
        booking: booking._id,
        trackingNumber: booking.trackingNumber,
        type: 'Debit',
        amount: booking.amount,
        balanceAfter: debitedUser.walletBalance,
        idempotencyKey,
        receiptNumber,
        description: `Payment for ${booking.serviceTitle} (${booking.trackingNumber})`,
      });
    } catch (txErr) {
      // If a concurrent request with the same idempotencyKey won the race, refund atomic debit
      await store.creditWallet(customerId, booking.amount);
      const replayTx = await store.findTransactionByIdempotencyKey(idempotencyKey);
      const refreshedBooking = await store.findBookingById(booking._id);
      const refreshedUser = await store.findUserById(customerId);
      return res.json({
        idempotentReplay: true,
        message: 'Concurrent duplicate request handled safely.',
        booking: refreshedBooking,
        transaction: replayTx,
        walletBalance: refreshedUser.walletBalance,
      });
    }

    const updatedBooking = await store.markBookingPaid(booking._id, {
      receiptNumber,
      paidAt,
    });

    await dispatchNotification({
      recipientId: customerId,
      type: 'wallet_payment',
      title: `Receipt ${receiptNumber} Issued`,
      message: `Paid PKR ${booking.amount.toLocaleString()} from Sahulat Wallet for ${booking.trackingNumber}.`,
      bookingId: booking._id,
      trackingNumber: booking.trackingNumber,
    });

    await publishEvent({
      event: 'wallet:payment_completed',
      data: {
        booking: updatedBooking,
        transaction,
        walletBalance: debitedUser.walletBalance,
      },
      userIds: [customerId],
    });
    await publishEvent({
      event: 'booking:status_updated',
      data: updatedBooking,
      userIds: [customerId],
      roles: ['Admin'],
    });

    res.status(201).json({
      idempotentReplay: false,
      booking: updatedBooking,
      transaction,
      walletBalance: debitedUser.walletBalance,
    });
  } catch {
    res.status(500).json({ error: 'Payment processing failed.' });
  }
}

/**
 * GET /api/wallet/receipt/:bookingId
 * Returns the dedicated receipt view data for a paid booking.
 */
export async function getBookingReceipt(req, res) {
  try {
    const bookingId = asPlainString(req.params.bookingId);
    const booking = await store.findBookingById(bookingId);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }

    const customerId = String(booking.customer?._id || booking.customer);
    if (req.user.role !== 'Admin' && customerId !== String(req.user._id)) {
      return res.status(403).json({ error: 'Access denied to this receipt.' });
    }

    const transaction = await store.findTransactionByBookingId(booking._id);
    res.json({ booking, transaction });
  } catch {
    res.status(500).json({ error: 'Unable to fetch receipt.' });
  }
}

import { store } from '../db/store.js';
import { asPlainString } from '../middleware/auth.js';
import { dispatchNotification, getIO } from '../socket/index.js';
import { validateStatusTransition } from '../utils/bookingWorkflow.js';

/**
 * POST /api/bookings
 * Creates a booking with SH-2026-XXXX tracking number and initial status history.
 * Broadcasts real-time new-job alerts to Providers via Socket.IO and saves DB notifications.
 */
export async function createBooking(req, res) {
  try {
    const serviceId = asPlainString(req.body.serviceId);
    const serviceTitle = asPlainString(req.body.serviceTitle);
    const category = asPlainString(req.body.category);
    const city = asPlainString(req.body.city);
    const area = asPlainString(req.body.area);
    const address = asPlainString(req.body.address);
    const scheduledDate = asPlainString(req.body.scheduledDate);
    const scheduledSlot = asPlainString(req.body.scheduledSlot);
    const notes = asPlainString(req.body.notes);
    const paymentMethod = asPlainString(req.body.paymentMethod, 'Sahulat Wallet');
    const selectedProviderId = asPlainString(req.body.providerProfileId);
    const amount = Number(req.body.amount);

    if (
      !serviceId ||
      !serviceTitle ||
      !category ||
      !city ||
      !area ||
      !address ||
      !scheduledDate ||
      !scheduledSlot ||
      Number.isNaN(amount) ||
      amount < 100
    ) {
      return res.status(400).json({
        error: 'Complete service, location, schedule, and valid PKR amount are required.',
      });
    }

    let providerProfile = null;
    if (selectedProviderId) {
      providerProfile = await store.findProviderById(selectedProviderId);
      if (!providerProfile || !providerProfile.verified) {
        return res.status(400).json({
          error: 'Selected provider must be a verified Sahulat professional.',
        });
      }
    }

    const trackingNumber = await store.generateTrackingNumber();
    const initialHistory = [
      {
        status: 'Requested',
        changedBy: req.user._id,
        changedByName: req.user.name,
        changedByRole: req.user.role,
        note: 'Service booking created by customer',
        timestamp: new Date(),
      },
    ];

    const providerUserId = providerProfile
      ? providerProfile.user?._id || providerProfile.user
      : null;

    const booking = await store.createBooking({
      trackingNumber,
      customer: req.user._id,
      providerProfile: providerProfile ? providerProfile._id : null,
      providerUser: providerUserId,
      serviceId,
      serviceTitle,
      category,
      city,
      area,
      address,
      scheduledDate,
      scheduledSlot,
      notes,
      amount,
      status: 'Requested',
      statusHistory: initialHistory,
      paymentStatus: 'Unpaid',
      paymentMethod:
        paymentMethod === 'Cash on Service' ? 'Cash on Service' : 'Sahulat Wallet',
      receiptNumber: '',
      paidAt: null,
    });

    const io = getIO();

    // Real-time job alert to assigned provider or all providers
    if (providerUserId) {
      await dispatchNotification({
        recipientId: providerUserId,
        type: 'booking_created',
        title: `New Direct Job: ${trackingNumber}`,
        message: `${serviceTitle} in ${area}, ${city} (PKR ${amount.toLocaleString()}).`,
        bookingId: booking._id,
        trackingNumber,
      });
      if (io) {
        io.to(`user:${String(providerUserId)}`).emit('job:new', booking);
      }
    } else {
      const allProviders = await store.findUsersByRole('Provider');
      for (const prov of allProviders) {
        if (prov.passwordHash !== null) {
          await dispatchNotification({
            recipientId: prov._id,
            type: 'booking_created',
            title: `New Job Alert: ${trackingNumber}`,
            message: `${serviceTitle} requested in ${area}, ${city} — PKR ${amount.toLocaleString()}.`,
            bookingId: booking._id,
            trackingNumber,
          });
        }
      }
      if (io) {
        io.to('role:Provider').emit('job:new', booking);
      }
    }

    if (io) {
      io.to('role:Admin').emit('booking:created', booking);
    }

    res.status(201).json({ booking });
  } catch (err) {
    res.status(500).json({ error: 'Unable to create booking.' });
  }
}

/**
 * GET /api/bookings
 * Role-scoped listing:
 * - Customer: own bookings
 * - Provider: assigned jobs + open Requested jobs
 * - Admin: all bookings with search, status/category/area filtering, sorting & revenue analytics
 */
export async function getBookings(req, res) {
  try {
    const status = asPlainString(req.query.status);
    const category = asPlainString(req.query.category);
    const area = asPlainString(req.query.area);
    const city = asPlainString(req.query.city);
    const search = asPlainString(req.query.search).toLowerCase();
    const sortBy = asPlainString(req.query.sortBy, 'newest');

    let bookings = [];
    if (req.user.role === 'Customer') {
      bookings = await store.listBookings({
        customer: req.user._id,
        status,
        category,
        area,
        city,
      });
    } else if (req.user.role === 'Provider') {
      bookings = await store.listBookings({
        openForProviders: true,
        providerIdForOr: req.user._id,
        status,
        category,
        area,
        city,
      });
    } else if (req.user.role === 'Admin') {
      bookings = await store.listBookings({ status, category, area, city });
    }

    if (search) {
      bookings = bookings.filter((b) => {
        const hay = [
          b.trackingNumber,
          b.serviceTitle,
          b.category,
          b.area,
          b.city,
          b.customer?.name,
          b.providerProfile?.businessName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(search);
      });
    }

    // Admin/view sorting options
    if (sortBy === 'status') {
      bookings.sort((a, b) => a.status.localeCompare(b.status));
    } else if (sortBy === 'category') {
      bookings.sort((a, b) => a.category.localeCompare(b.category));
    } else if (sortBy === 'area') {
      bookings.sort((a, b) => a.area.localeCompare(b.area));
    } else if (sortBy === 'amount_desc') {
      bookings.sort((a, b) => b.amount - a.amount);
    } else {
      bookings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    // Compute simulated revenue metrics for Admin dashboard
    let metrics = null;
    if (req.user.role === 'Admin') {
      const all = await store.listBookings({});
      const grossVolume = all
        .filter((b) => b.status !== 'Cancelled')
        .reduce((sum, b) => sum + (b.amount || 0), 0);
      const settledRevenue = all
        .filter((b) => b.paymentStatus === 'Paid')
        .reduce((sum, b) => sum + (b.amount || 0), 0);
      const completedCount = all.filter((b) => b.status === 'Completed').length;
      const activeCount = all.filter((b) =>
        ['Requested', 'Accepted', 'On the way', 'In Progress'].includes(b.status)
      ).length;

      const byStatus = {};
      const byCategory = {};
      const byArea = {};
      for (const b of all) {
        byStatus[b.status] = (byStatus[b.status] || 0) + 1;
        byCategory[b.category] = (byCategory[b.category] || 0) + (b.amount || 0);
        byArea[`${b.city} · ${b.area}`] = (byArea[`${b.city} · ${b.area}`] || 0) + 1;
      }

      metrics = {
        totalBookings: all.length,
        activeCount,
        completedCount,
        grossVolume,
        settledRevenue,
        platformFeeSimulated: Math.round(settledRevenue * 0.15),
        byStatus,
        byCategory,
        byArea,
      };
    }

    res.json({ bookings, metrics });
  } catch {
    res.status(500).json({ error: 'Failed to load bookings.' });
  }
}

/**
 * GET /api/bookings/:id
 * Fetches a single booking with resource-ownership verification.
 */
export async function getBookingById(req, res) {
  try {
    const booking = await store.findBookingById(asPlainString(req.params.id));
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }

    const customerId = String(booking.customer?._id || booking.customer);
    const providerUserId = booking.providerUser
      ? String(booking.providerUser?._id || booking.providerUser)
      : null;

    const isCustomerOwner = customerId === String(req.user._id);
    const isAssignedProvider = providerUserId === String(req.user._id);
    const isOpenJobForProvider =
      req.user.role === 'Provider' && booking.status === 'Requested' && !providerUserId;

    if (
      req.user.role !== 'Admin' &&
      !isCustomerOwner &&
      !isAssignedProvider &&
      !isOpenJobForProvider
    ) {
      return res.status(403).json({ error: 'Access denied to this booking.' });
    }

    res.json({ booking });
  } catch {
    res.status(500).json({ error: 'Failed to fetch booking details.' });
  }
}

/**
 * PATCH /api/bookings/:id/status
 * Enforces strict immutable workflow transitions, appends statusHistory log,
 * emits live Socket.IO updates, and stores persistent notifications.
 */
export async function updateBookingStatus(req, res) {
  try {
    const bookingId = asPlainString(req.params.id);
    const nextStatus = asPlainString(req.body.status);
    const note = asPlainString(req.body.note);

    const booking = await store.findBookingById(bookingId);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }

    const customerId = String(booking.customer?._id || booking.customer);
    const currentProviderUserId = booking.providerUser
      ? String(booking.providerUser?._id || booking.providerUser)
      : null;

    // Ownership checks
    if (req.user.role === 'Customer') {
      if (customerId !== String(req.user._id)) {
        return res.status(403).json({ error: 'You can only update your own bookings.' });
      }
      if (nextStatus !== 'Cancelled') {
        return res.status(403).json({
          error: 'Customers may only cancel a booking before work starts.',
        });
      }
    }

    let providerProfileUpdate = {};
    if (req.user.role === 'Provider') {
      const myProfile = await store.findProviderByUserId(req.user._id);
      if (!myProfile || !myProfile.verified) {
        return res.status(403).json({
          error: 'Your provider profile must be Verified by Admin before accepting or updating jobs.',
        });
      }

      if (booking.status === 'Requested' && nextStatus === 'Accepted') {
        if (currentProviderUserId && currentProviderUserId !== String(req.user._id)) {
          return res.status(403).json({ error: 'This booking is assigned to another provider.' });
        }
        providerProfileUpdate = {
          providerProfile: myProfile._id,
          providerUser: req.user._id,
        };
      } else if (currentProviderUserId !== String(req.user._id)) {
        return res.status(403).json({
          error: 'You can only update bookings assigned to your provider account.',
        });
      }
    }

    const transition = validateStatusTransition(booking.status, nextStatus, req.user.role);
    if (!transition.valid) {
      return res.status(400).json({ error: transition.reason });
    }

    const statusHistoryEntry = {
      status: nextStatus,
      changedBy: req.user._id,
      changedByName: req.user.name,
      changedByRole: req.user.role,
      note: note || `Status updated to ${nextStatus}`,
      timestamp: new Date(),
    };

    const updated = await store.updateBookingStatusAtomic(booking._id, booking.status, {
      status: nextStatus,
      ...providerProfileUpdate,
      statusHistoryEntry,
    });

    if (!updated) {
      return res.status(409).json({
        error: 'Booking status changed concurrently. Please refresh and retry.',
      });
    }

    const targetProviderUserId = updated.providerUser
      ? String(updated.providerUser?._id || updated.providerUser)
      : null;

    // Notify Customer on every status transition
    if (String(req.user._id) !== customerId) {
      await dispatchNotification({
        recipientId: customerId,
        type: 'booking_status',
        title: `${updated.trackingNumber} is now ${nextStatus}`,
        message: `${updated.serviceTitle} updated by ${req.user.name}: ${statusHistoryEntry.note}`,
        bookingId: updated._id,
        trackingNumber: updated.trackingNumber,
      });
    }

    // Notify Provider if Customer/Admin cancelled
    if (
      targetProviderUserId &&
      String(req.user._id) !== targetProviderUserId
    ) {
      await dispatchNotification({
        recipientId: targetProviderUserId,
        type: 'booking_status',
        title: `${updated.trackingNumber} marked ${nextStatus}`,
        message: `${updated.serviceTitle} was updated to ${nextStatus} by ${req.user.name}.`,
        bookingId: updated._id,
        trackingNumber: updated.trackingNumber,
      });
    }

    const io = getIO();
    if (io) {
      io.to(`user:${customerId}`).emit('booking:status_updated', updated);
      if (targetProviderUserId) {
        io.to(`user:${targetProviderUserId}`).emit('booking:status_updated', updated);
      }
      io.to(`booking:${updated._id}`).emit('booking:status_updated', updated);
      io.to('role:Admin').emit('booking:status_updated', updated);
    }

    res.json({ booking: updated });
  } catch {
    res.status(500).json({ error: 'Failed to update booking status.' });
  }
}

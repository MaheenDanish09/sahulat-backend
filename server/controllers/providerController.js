import {
  getStoredPreviewDocument,
  uploadVerificationDocument,
} from '../config/cloudinary.js';
import { store } from '../db/store.js';
import { asPlainString } from '../middleware/auth.js';
import { dispatchNotification, getIO } from '../socket/index.js';

/**
 * GET /api/providers
 * Public directory of Verified service providers (filterable by category & city).
 */
export async function listPublicProviders(req, res) {
  try {
    const category = asPlainString(req.query.category);
    const city = asPlainString(req.query.city);
    const providers = await store.listProviders({
      verifiedOnly: true,
      category,
      city,
    });
    res.json({ providers });
  } catch {
    res.status(500).json({ error: 'Failed to load verified providers.' });
  }
}

/**
 * GET /api/providers/me
 * Returns the authenticated provider's application profile & verification badge status.
 */
export async function getMyProviderProfile(req, res) {
  try {
    const profile = await store.findProviderByUserId(req.user._id);
    res.json({ profile });
  } catch {
    res.status(500).json({ error: 'Failed to load provider profile.' });
  }
}

/**
 * POST /api/providers/apply
 * Allows a Provider user to submit or update their onboarding application
 * with Multer/Cloudinary verification documents (CNIC, trade certificate).
 */
export async function applyOrUpdateProvider(req, res) {
  try {
    const businessName = asPlainString(req.body.businessName);
    const cnicNumber = asPlainString(req.body.cnicNumber);
    const city = asPlainString(req.body.city, req.user.city || 'Lahore');
    const bio = asPlainString(req.body.bio);
    const experienceYears = Math.max(0, Number(req.body.experienceYears) || 1);
    const hourlyRate = Math.max(300, Number(req.body.hourlyRate) || 1500);

    let categories = req.body.categories;
    if (typeof categories === 'string') {
      try {
        categories = JSON.parse(categories);
      } catch {
        categories = categories
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }
    if (!Array.isArray(categories) || categories.length === 0) {
      return res.status(400).json({ error: 'Select at least one service category.' });
    }
    categories = categories
      .map((c) => (typeof c === 'string' ? c.trim() : ''))
      .filter(Boolean);
    if (categories.length === 0) {
      return res.status(400).json({ error: 'Select at least one valid service category.' });
    }

    let serviceAreas = req.body.serviceAreas;
    if (typeof serviceAreas === 'string') {
      try {
        serviceAreas = JSON.parse(serviceAreas);
      } catch {
        serviceAreas = serviceAreas
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }
    if (!Array.isArray(serviceAreas) || serviceAreas.length === 0) {
      serviceAreas = [req.user.area || 'Gulberg III'];
    } else {
      serviceAreas = serviceAreas
        .map((a) => (typeof a === 'string' ? a.trim() : ''))
        .filter(Boolean);
      if (serviceAreas.length === 0) {
        serviceAreas = [req.user.area || 'Gulberg III'];
      }
    }

    if (!businessName || !cnicNumber) {
      return res.status(400).json({
        error: 'Business name and CNIC number are required.',
      });
    }

    const files = Array.isArray(req.files) ? req.files : [];
    const docTypesRaw = req.body.docTypes;
    let docTypes = [];
    if (typeof docTypesRaw === 'string') {
      try {
        docTypes = JSON.parse(docTypesRaw);
      } catch {
        docTypes = [docTypesRaw];
      }
    } else if (Array.isArray(docTypesRaw)) {
      docTypes = docTypesRaw;
    }

    const uploadedDocs = [];
    for (let i = 0; i < files.length; i += 1) {
      const docType = asPlainString(docTypes[i], i === 0 ? 'CNIC Front' : 'Trade Certificate');
      const uploaded = await uploadVerificationDocument(files[i], docType);
      uploadedDocs.push(uploaded);
    }

    const existing = await store.findProviderByUserId(req.user._id);
    const mergedDocs =
      uploadedDocs.length > 0
        ? [...(existing?.documents || []), ...uploadedDocs]
        : existing?.documents || [];

    if (mergedDocs.length === 0) {
      return res.status(400).json({
        error: 'Please upload at least one CNIC or professional credential document.',
      });
    }

    const profile = await store.upsertProviderProfile(req.user._id, {
      businessName,
      cnicNumber,
      categories,
      serviceAreas,
      city,
      experienceYears,
      hourlyRate,
      bio,
      documents: mergedDocs,
      verificationStatus: 'Pending',
      verified: false,
      rejectionReason: '',
    });

    // Notify admins of new provider application
    const admins = await store.findUsersByRole('Admin');
    for (const admin of admins) {
      await dispatchNotification({
        recipientId: admin._id,
        type: 'provider_verification',
        title: 'New Provider Verification Request',
        message: `${businessName} (${city}) submitted verification documents for review.`,
      });
    }

    const io = getIO();
    if (io) {
      io.to('role:Admin').emit('provider:application_submitted', profile);
    }

    res.status(201).json({ profile });
  } catch (err) {
    res.status(400).json({
      error: err.message || 'Failed to submit provider application.',
    });
  }
}

/**
 * GET /api/providers/documents/:docId
 * Serves preview-mode uploaded documents safely when Cloudinary is not configured.
 */
export async function servePreviewDocument(req, res) {
  const docId = asPlainString(req.params.docId);
  const stored = getStoredPreviewDocument(docId);
  if (!stored) {
    return res.status(404).json({ error: 'Document not found.' });
  }
  res.setHeader('Content-Type', stored.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'inline');
  res.send(stored.buffer);
}

/**
 * GET /api/providers/admin/all
 * Admin list of all provider applications across Pending, Verified, Rejected.
 */
export async function adminListProviders(req, res) {
  try {
    const status = asPlainString(req.query.status);
    const providers = await store.listProviders({ status });
    res.json({ providers });
  } catch {
    res.status(500).json({ error: 'Failed to load provider applications.' });
  }
}

/**
 * PATCH /api/providers/admin/:id/verify
 * Admin action to Verify or Reject a provider application and toggle Verified badge.
 */
export async function adminReviewProvider(req, res) {
  try {
    const providerId = asPlainString(req.params.id);
    const action = asPlainString(req.body.action); // 'verify' | 'reject'
    const rejectionReason = asPlainString(req.body.rejectionReason);

    if (!['verify', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Action must be "verify" or "reject".' });
    }

    if (action === 'reject' && !rejectionReason) {
      return res.status(400).json({
        error: 'Please provide a reason when rejecting a provider application.',
      });
    }

    const updated = await store.updateProviderVerification(providerId, {
      verificationStatus: action === 'verify' ? 'Verified' : 'Rejected',
      verified: action === 'verify',
      rejectionReason: action === 'reject' ? rejectionReason : '',
      reviewedBy: req.user._id,
    });

    if (!updated) {
      return res.status(404).json({ error: 'Provider profile not found.' });
    }

    const providerUserId = updated.user?._id || updated.user;
    await dispatchNotification({
      recipientId: providerUserId,
      type: 'provider_verification',
      title:
        action === 'verify'
          ? 'Sahulat Verified Badge Approved'
          : 'Verification Application Rejected',
      message:
        action === 'verify'
          ? `Congratulations! ${updated.businessName} now carries the Sahulat Verified badge.`
          : `Application rejected: ${rejectionReason}`,
    });

    const io = getIO();
    if (io) {
      io.to(`user:${String(providerUserId)}`).emit(
        'provider:verification_updated',
        updated
      );
      io.to('role:Admin').emit('provider:verification_updated', updated);
    }

    res.json({ profile: updated });
  } catch {
    res.status(500).json({ error: 'Failed to update provider verification.' });
  }
}

import crypto from 'crypto';
import mongoose from 'mongoose';
import { isMongoConnected } from '../config/db.js';
import { Booking } from '../models/Booking.js';
import { Notification } from '../models/Notification.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { SystemConfig } from '../models/SystemConfig.js';
import { User } from '../models/User.js';
import { WalletTransaction } from '../models/WalletTransaction.js';

function genId() {
  return new mongoose.Types.ObjectId().toString();
}

function toPlain(doc) {
  if (!doc) return null;
  if (typeof doc.toObject === 'function') {
    const obj = doc.toObject();
    obj._id = String(obj._id);
    return obj;
  }
  return { ...doc, _id: String(doc._id) };
}

// In-memory fallback store used only when MONGODB_URI is not configured
const mem = {
  users: [],
  providers: [],
  bookings: [],
  notifications: [],
  walletTransactions: [],
  systemConfigs: [],
  bookingSeq: 3,
  seeded: false,
};

function ensureSeededMemory() {
  if (mem.seeded) return;
  mem.seeded = true;

  const cust1Id = genId();
  const cust2Id = genId();
  const provUser1Id = genId();
  const provUser2Id = genId();
  const provUser3Id = genId();

  // Showcase profiles have no login credentials (passwordHash: null blocks password login)
  mem.users.push(
    {
      _id: cust1Id,
      name: 'Ayesha Siddiqui',
      email: 'ayesha.showcase@sahulat.local',
      passwordHash: null,
      phone: '0300-4128891',
      role: 'Customer',
      city: 'Lahore',
      area: 'DHA Phase 5',
      walletBalance: 18500,
      createdAt: new Date(Date.now() - 86400000 * 4),
    },
    {
      _id: cust2Id,
      name: 'Bilal Tariq',
      email: 'bilal.showcase@sahulat.local',
      passwordHash: null,
      phone: '0321-8891204',
      role: 'Customer',
      city: 'Karachi',
      area: 'Clifton Block 4',
      walletBalance: 22000,
      createdAt: new Date(Date.now() - 86400000 * 3),
    },
    {
      _id: provUser1Id,
      name: 'Kamran Raza',
      email: 'kamran.hvac@sahulat.local',
      passwordHash: null,
      phone: '0333-4901122',
      role: 'Provider',
      city: 'Lahore',
      area: 'Gulberg III',
      walletBalance: 0,
      createdAt: new Date(Date.now() - 86400000 * 10),
    },
    {
      _id: provUser2Id,
      name: 'Dr. Sana Malik (RN)',
      email: 'sana.nursing@sahulat.local',
      passwordHash: null,
      phone: '0345-2109934',
      role: 'Provider',
      city: 'Islamabad',
      area: 'F-7 Markaz',
      walletBalance: 0,
      createdAt: new Date(Date.now() - 86400000 * 8),
    },
    {
      _id: provUser3Id,
      name: 'Tariq Mahmood',
      email: 'tariq.electric@sahulat.local',
      passwordHash: null,
      phone: '0312-7740911',
      role: 'Provider',
      city: 'Karachi',
      area: 'DHA Phase 6',
      walletBalance: 0,
      createdAt: new Date(Date.now() - 86400000 * 6),
    }
  );

  const prov1Id = genId();
  const prov2Id = genId();
  const prov3Id = genId();

  mem.providers.push(
    {
      _id: prov1Id,
      user: provUser1Id,
      businessName: 'Raza Climate & Inverter Care',
      cnicNumber: '35202-4418902-1',
      categories: ['AC & HVAC', 'Home Appliances'],
      serviceAreas: ['DHA Phase 5', 'Gulberg III', 'Johar Town', 'Model Town'],
      city: 'Lahore',
      experienceYears: 8,
      hourlyRate: 2200,
      bio: 'Certified split inverter AC servicing, gas refilling, and PCB diagnostics across Lahore.',
      documents: [
        {
          docId: 'showcase_doc_1',
          docType: 'CNIC Front',
          fileName: 'cnic_kamran_verified.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 184200,
          url: '',
          storageMode: 'verified-record',
          uploadedAt: new Date(Date.now() - 86400000 * 9),
        },
      ],
      verificationStatus: 'Verified',
      verified: true,
      rejectionReason: '',
      rating: 4.9,
      completedJobs: 42,
      createdAt: new Date(Date.now() - 86400000 * 9),
    },
    {
      _id: prov2Id,
      user: provUser2Id,
      businessName: 'Shifa Home Nursing & Vitals',
      cnicNumber: '61101-8830194-2',
      categories: ['Home Health & Nursing', 'Lab & Diagnostics'],
      serviceAreas: ['F-7 Markaz', 'F-6', 'E-11', 'Bahria Town'],
      city: 'Islamabad',
      experienceYears: 6,
      hourlyRate: 2800,
      bio: 'PNC-registered nursing care for elderly vitals monitoring, IV drips, and post-operative dressing.',
      documents: [
        {
          docId: 'showcase_doc_2',
          docType: 'PNC Nursing License',
          fileName: 'pnc_license_sana.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 245000,
          url: '',
          storageMode: 'verified-record',
          uploadedAt: new Date(Date.now() - 86400000 * 7),
        },
      ],
      verificationStatus: 'Verified',
      verified: true,
      rejectionReason: '',
      rating: 5.0,
      completedJobs: 31,
      createdAt: new Date(Date.now() - 86400000 * 7),
    },
    {
      _id: prov3Id,
      user: provUser3Id,
      businessName: 'Karachi Solar & UPS Works',
      cnicNumber: '42301-1920443-7',
      categories: ['Electrical & Solar', 'Plumbing & Water'],
      serviceAreas: ['Clifton Block 4', 'DHA Phase 6', 'Gulshan-e-Iqbal'],
      city: 'Karachi',
      experienceYears: 10,
      hourlyRate: 1800,
      bio: 'Hybrid inverter installation, house wiring fault tracing, and automatic water motor pump repair.',
      documents: [],
      verificationStatus: 'Pending',
      verified: false,
      rejectionReason: '',
      rating: 4.7,
      completedJobs: 14,
      createdAt: new Date(Date.now() - 86400000 * 2),
    }
  );

  const b1Id = genId();
  const b2Id = genId();
  const b3Id = genId();
  const now = Date.now();

  mem.bookings.push(
    {
      _id: b1Id,
      trackingNumber: 'SH-2026-0001',
      customer: cust1Id,
      providerProfile: prov1Id,
      providerUser: provUser1Id,
      serviceId: 'ac-inverter-service',
      serviceTitle: 'Split Inverter AC Master Service',
      category: 'AC & HVAC',
      city: 'Lahore',
      area: 'DHA Phase 5',
      address: 'House 42-B, Street 9, Sector K, DHA Phase 5',
      scheduledDate: '2026-12-06',
      scheduledSlot: '11:00 AM - 01:00 PM',
      notes: 'Master bedroom 1.5 ton inverter low cooling.',
      amount: 2500,
      status: 'Completed',
      statusHistory: [
        { status: 'Requested', changedBy: cust1Id, changedByName: 'Ayesha Siddiqui', changedByRole: 'Customer', note: 'Booking submitted', timestamp: new Date(now - 86400000 * 2) },
        { status: 'Accepted', changedBy: provUser1Id, changedByName: 'Kamran Raza', changedByRole: 'Provider', note: 'Provider accepted job', timestamp: new Date(now - 86400000 * 2 + 1200000) },
        { status: 'On the way', changedBy: provUser1Id, changedByName: 'Kamran Raza', changedByRole: 'Provider', note: 'Dispatched from Gulberg', timestamp: new Date(now - 86400000 * 2 + 3600000) },
        { status: 'In Progress', changedBy: provUser1Id, changedByName: 'Kamran Raza', changedByRole: 'Provider', note: 'Coil jet wash & pressure check', timestamp: new Date(now - 86400000 * 2 + 5400000) },
        { status: 'Completed', changedBy: provUser1Id, changedByName: 'Kamran Raza', changedByRole: 'Provider', note: 'Cooling verified at 8C outlet', timestamp: new Date(now - 86400000 * 2 + 9000000) },
      ],
      paymentStatus: 'Paid',
      paymentMethod: 'Sahulat Wallet',
      receiptNumber: 'RCP-SH-2026-0001',
      paidAt: new Date(now - 86400000 * 2 + 9500000),
      createdAt: new Date(now - 86400000 * 2),
      updatedAt: new Date(now - 86400000 * 2 + 9500000),
    },
    {
      _id: b2Id,
      trackingNumber: 'SH-2026-0002',
      customer: cust2Id,
      providerProfile: prov2Id,
      providerUser: provUser2Id,
      serviceId: 'home-nursing-vitals',
      serviceTitle: 'Home Nursing & Elderly Vitals Check',
      category: 'Home Health & Nursing',
      city: 'Islamabad',
      area: 'F-7 Markaz',
      address: 'House 14, Street 22, F-7/2',
      scheduledDate: '2026-12-06',
      scheduledSlot: '02:00 PM - 04:00 PM',
      notes: 'BP, blood sugar check and post-op dressing.',
      amount: 3200,
      status: 'On the way',
      statusHistory: [
        { status: 'Requested', changedBy: cust2Id, changedByName: 'Bilal Tariq', changedByRole: 'Customer', note: 'Booking submitted', timestamp: new Date(now - 7200000) },
        { status: 'Accepted', changedBy: provUser2Id, changedByName: 'Dr. Sana Malik (RN)', changedByRole: 'Provider', note: 'Confirmed visit', timestamp: new Date(now - 5400000) },
        { status: 'On the way', changedBy: provUser2Id, changedByName: 'Dr. Sana Malik (RN)', changedByRole: 'Provider', note: 'En route to F-7/2', timestamp: new Date(now - 1800000) },
      ],
      paymentStatus: 'Paid',
      paymentMethod: 'Sahulat Wallet',
      receiptNumber: 'RCP-SH-2026-0002',
      paidAt: new Date(now - 7000000),
      createdAt: new Date(now - 7200000),
      updatedAt: new Date(now - 1800000),
    },
    {
      _id: b3Id,
      trackingNumber: 'SH-2026-0003',
      customer: cust1Id,
      providerProfile: null,
      providerUser: null,
      serviceId: 'solar-ups-wiring',
      serviceTitle: 'UPS & Distribution Board Inspection',
      category: 'Electrical & Solar',
      city: 'Karachi',
      area: 'Clifton Block 4',
      address: 'Flat 304, Marine View Residency, Clifton Block 4',
      scheduledDate: '2026-12-07',
      scheduledSlot: '10:00 AM - 12:00 PM',
      notes: 'UPS changeover relay tripping intermittently.',
      amount: 1800,
      status: 'Requested',
      statusHistory: [
        { status: 'Requested', changedBy: cust1Id, changedByName: 'Ayesha Siddiqui', changedByRole: 'Customer', note: 'Booking submitted', timestamp: new Date(now - 1800000) },
      ],
      paymentStatus: 'Unpaid',
      paymentMethod: 'Sahulat Wallet',
      receiptNumber: '',
      paidAt: null,
      createdAt: new Date(now - 1800000),
      updatedAt: new Date(now - 1800000),
    }
  );
}

// Helper to hydrate user & provider fields consistently for both MongoDB & memory mode
function hydrateBookingMem(b) {
  if (!b) return null;
  const customerObj = mem.users.find((u) => u._id === String(b.customer));
  const provProfileObj = b.providerProfile
    ? mem.providers.find((p) => p._id === String(b.providerProfile))
    : null;
  const provUserObj = b.providerUser
    ? mem.users.find((u) => u._id === String(b.providerUser))
    : null;

  return {
    ...b,
    _id: String(b._id),
    customer: customerObj
      ? {
          _id: customerObj._id,
          name: customerObj.name,
          phone: customerObj.phone,
          email: customerObj.email,
        }
      : b.customer,
    providerProfile: provProfileObj
      ? {
          _id: provProfileObj._id,
          businessName: provProfileObj.businessName,
          verified: provProfileObj.verified,
          verificationStatus: provProfileObj.verificationStatus,
          rating: provProfileObj.rating,
        }
      : null,
    providerUser: provUserObj
      ? {
          _id: provUserObj._id,
          name: provUserObj.name,
          phone: provUserObj.phone,
        }
      : null,
  };
}

function hydrateProviderMem(p) {
  if (!p) return null;
  const userObj = mem.users.find((u) => u._id === String(p.user));
  return {
    ...p,
    _id: String(p._id),
    user: userObj
      ? {
          _id: userObj._id,
          name: userObj.name,
          email: userObj.email,
          phone: userObj.phone,
          city: userObj.city,
          area: userObj.area,
        }
      : p.user,
  };
}

export const store = {
  // ---------------- SYSTEM CONFIG & ADMIN BOOTSTRAP ----------------
  async hasAnyAdmin() {
    if (isMongoConnected()) {
      const count = await User.countDocuments({ role: 'Admin' });
      return count > 0;
    }
    ensureSeededMemory();
    return mem.users.some((u) => u.role === 'Admin');
  },

  async getSystemConfig(key) {
    if (isMongoConnected()) {
      const doc = await SystemConfig.findOne({ key }).lean();
      return doc || null;
    }
    ensureSeededMemory();
    return mem.systemConfigs.find((c) => c.key === key) || null;
  },

  async setSystemConfig(key, valueHash) {
    if (isMongoConnected()) {
      const doc = await SystemConfig.findOneAndUpdate(
        { key },
        { key, valueHash },
        { upsert: true, new: true }
      ).lean();
      return doc;
    }
    ensureSeededMemory();
    const existing = mem.systemConfigs.find((c) => c.key === key);
    if (existing) {
      existing.valueHash = valueHash;
      return existing;
    }
    const created = { _id: genId(), key, valueHash };
    mem.systemConfigs.push(created);
    return created;
  },

  // ---------------- USERS ----------------
  async findUserByEmail(email, { includePassword = false } = {}) {
    const normalized = String(email || '').toLowerCase().trim();
    if (isMongoConnected()) {
      const q = User.findOne({ email: normalized });
      if (includePassword) q.select('+passwordHash');
      const doc = await q.lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    ensureSeededMemory();
    const user = mem.users.find((u) => u.email === normalized);
    if (!user) return null;
    if (includePassword) return { ...user };
    const { passwordHash: _ph, ...safe } = user;
    return safe;
  },

  async findUserById(id) {
    if (!id) return null;
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await User.findById(id).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    ensureSeededMemory();
    const user = mem.users.find((u) => u._id === String(id));
    if (!user) return null;
    const { passwordHash: _ph, ...safe } = user;
    return safe;
  },

  async findUsersByRole(role) {
    if (isMongoConnected()) {
      const docs = await User.find({ role }).lean();
      return docs.map((d) => ({ ...d, _id: String(d._id) }));
    }
    ensureSeededMemory();
    return mem.users
      .filter((u) => u.role === role)
      .map(({ passwordHash: _ph, ...safe }) => safe);
  },

  async createUser(data) {
    if (isMongoConnected()) {
      const created = await User.create(data);
      const obj = created.toObject();
      delete obj.passwordHash;
      obj._id = String(obj._id);
      return obj;
    }
    ensureSeededMemory();
    const created = {
      _id: genId(),
      name: data.name,
      email: String(data.email).toLowerCase().trim(),
      passwordHash: data.passwordHash,
      phone: data.phone,
      role: data.role || 'Customer',
      city: data.city || 'Lahore',
      area: data.area || 'Gulberg III',
      walletBalance: typeof data.walletBalance === 'number' ? data.walletBalance : 25000,
      createdAt: new Date(),
    };
    mem.users.push(created);
    const { passwordHash: _ph, ...safe } = created;
    return safe;
  },

  async creditWallet(userId, amount) {
    if (isMongoConnected()) {
      const updated = await User.findByIdAndUpdate(
        userId,
        { $inc: { walletBalance: amount } },
        { new: true }
      ).lean();
      return updated ? { ...updated, _id: String(updated._id) } : null;
    }
    ensureSeededMemory();
    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return null;
    user.walletBalance += amount;
    const { passwordHash: _ph, ...safe } = user;
    return safe;
  },

  async debitWalletAtomic(userId, amount) {
    if (isMongoConnected()) {
      const updated = await User.findOneAndUpdate(
        { _id: userId, walletBalance: { $gte: amount } },
        { $inc: { walletBalance: -amount } },
        { new: true }
      ).lean();
      return updated ? { ...updated, _id: String(updated._id) } : null;
    }
    ensureSeededMemory();
    const user = mem.users.find((u) => u._id === String(userId));
    if (!user || user.walletBalance < amount) return null;
    user.walletBalance -= amount;
    const { passwordHash: _ph, ...safe } = user;
    return safe;
  },

  // ---------------- PROVIDER PROFILES ----------------
  async findProviderByUserId(userId) {
    if (!userId) return null;
    if (isMongoConnected()) {
      const doc = await ProviderProfile.findOne({ user: userId })
        .populate('user', 'name email phone city area')
        .lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    ensureSeededMemory();
    const p = mem.providers.find((x) => String(x.user) === String(userId));
    return hydrateProviderMem(p);
  },

  async findProviderById(id) {
    if (!id) return null;
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await ProviderProfile.findById(id)
        .populate('user', 'name email phone city area')
        .lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    ensureSeededMemory();
    const p = mem.providers.find((x) => x._id === String(id));
    return hydrateProviderMem(p);
  },

  async listProviders({ verifiedOnly = false, status = '', category = '', city = '' } = {}) {
    if (isMongoConnected()) {
      const filter = {};
      if (verifiedOnly) filter.verified = true;
      if (status) filter.verificationStatus = status;
      if (category) filter.categories = category;
      if (city) filter.city = city;
      const docs = await ProviderProfile.find(filter)
        .populate('user', 'name email phone city area')
        .sort({ verified: -1, createdAt: -1 })
        .lean();
      return docs.map((d) => ({ ...d, _id: String(d._id) }));
    }
    ensureSeededMemory();
    return mem.providers
      .filter((p) => {
        if (verifiedOnly && !p.verified) return false;
        if (status && p.verificationStatus !== status) return false;
        if (category && !p.categories.includes(category)) return false;
        if (city && p.city !== city) return false;
        return true;
      })
      .sort((a, b) => Number(b.verified) - Number(a.verified) || new Date(b.createdAt) - new Date(a.createdAt))
      .map(hydrateProviderMem);
  },

  async upsertProviderProfile(userId, payload) {
    if (isMongoConnected()) {
      const existing = await ProviderProfile.findOne({ user: userId });
      if (existing) {
        Object.assign(existing, payload);
        await existing.save();
        return toPlain(
          await ProviderProfile.findById(existing._id).populate(
            'user',
            'name email phone city area'
          )
        );
      }
      const created = await ProviderProfile.create({ user: userId, ...payload });
      return toPlain(
        await ProviderProfile.findById(created._id).populate(
          'user',
          'name email phone city area'
        )
      );
    }
    ensureSeededMemory();
    let p = mem.providers.find((x) => String(x.user) === String(userId));
    if (p) {
      Object.assign(p, payload, { updatedAt: new Date() });
    } else {
      p = {
        _id: genId(),
        user: String(userId),
        documents: [],
        verificationStatus: 'Pending',
        verified: false,
        rejectionReason: '',
        rating: 4.9,
        completedJobs: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...payload,
      };
      mem.providers.push(p);
    }
    return hydrateProviderMem(p);
  },

  async updateProviderVerification(providerId, { verificationStatus, verified, rejectionReason, reviewedBy }) {
    if (isMongoConnected()) {
      const updated = await ProviderProfile.findByIdAndUpdate(
        providerId,
        {
          verificationStatus,
          verified,
          rejectionReason: rejectionReason || '',
          reviewedBy,
          reviewedAt: new Date(),
        },
        { new: true }
      )
        .populate('user', 'name email phone city area')
        .lean();
      return updated ? { ...updated, _id: String(updated._id) } : null;
    }
    ensureSeededMemory();
    const p = mem.providers.find((x) => x._id === String(providerId));
    if (!p) return null;
    p.verificationStatus = verificationStatus;
    p.verified = verified;
    p.rejectionReason = rejectionReason || '';
    p.reviewedBy = reviewedBy;
    p.reviewedAt = new Date();
    return hydrateProviderMem(p);
  },

  // ---------------- BOOKINGS ----------------
  async generateTrackingNumber() {
    const year = new Date().getFullYear();
    const prefix = `SH-${year}-`;
    if (isMongoConnected()) {
      const latest = await Booking.findOne({ trackingNumber: { $regex: `^${prefix}` } })
        .sort({ trackingNumber: -1 })
        .select('trackingNumber')
        .lean();
      let seq = 1;
      if (latest && latest.trackingNumber) {
        const parts = latest.trackingNumber.split('-');
        const parsed = parseInt(parts[2], 10);
        if (!Number.isNaN(parsed)) seq = parsed + 1;
      }
      return `${prefix}${String(seq).padStart(4, '0')}`;
    }
    ensureSeededMemory();
    mem.bookingSeq += 1;
    return `${prefix}${String(mem.bookingSeq).padStart(4, '0')}`;
  },

  async createBooking(data) {
    if (isMongoConnected()) {
      const created = await Booking.create(data);
      const populated = await Booking.findById(created._id)
        .populate('customer', 'name phone email')
        .populate('providerProfile', 'businessName verified verificationStatus rating')
        .populate('providerUser', 'name phone')
        .lean();
      return populated ? { ...populated, _id: String(populated._id) } : null;
    }
    ensureSeededMemory();
    const created = {
      _id: genId(),
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mem.bookings.unshift(created);
    return hydrateBookingMem(created);
  },

  async findBookingById(id) {
    if (!id) return null;
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await Booking.findById(id)
        .populate('customer', 'name phone email')
        .populate('providerProfile', 'businessName verified verificationStatus rating')
        .populate('providerUser', 'name phone')
        .lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    ensureSeededMemory();
    const b = mem.bookings.find((x) => x._id === String(id));
    return hydrateBookingMem(b);
  },

  async listBookings(filter = {}) {
    if (isMongoConnected()) {
      const mongoFilter = {};
      if (filter.customer) mongoFilter.customer = filter.customer;
      if (filter.providerUser) mongoFilter.providerUser = filter.providerUser;
      if (filter.status) mongoFilter.status = filter.status;
      if (filter.category) mongoFilter.category = filter.category;
      if (filter.area) mongoFilter.area = filter.area;
      if (filter.city) mongoFilter.city = filter.city;
      if (filter.openForProviders) {
        mongoFilter.$or = [
          { providerUser: filter.providerIdForOr },
          { status: 'Requested', providerUser: null },
        ];
      }
      const docs = await Booking.find(mongoFilter)
        .populate('customer', 'name phone email')
        .populate('providerProfile', 'businessName verified verificationStatus rating')
        .populate('providerUser', 'name phone')
        .sort({ createdAt: -1 })
        .lean();
      return docs.map((d) => ({ ...d, _id: String(d._id) }));
    }
    ensureSeededMemory();
    return mem.bookings
      .filter((b) => {
        if (filter.customer && String(b.customer) !== String(filter.customer)) return false;
        if (filter.providerUser && String(b.providerUser) !== String(filter.providerUser)) return false;
        if (filter.openForProviders) {
          const isMine = String(b.providerUser) === String(filter.providerIdForOr);
          const isOpen = b.status === 'Requested' && !b.providerUser;
          if (!isMine && !isOpen) return false;
        }
        if (filter.status && b.status !== filter.status) return false;
        if (filter.category && b.category !== filter.category) return false;
        if (filter.area && b.area !== filter.area) return false;
        if (filter.city && b.city !== filter.city) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(hydrateBookingMem);
  },

  async updateBookingStatusAtomic(bookingId, expectedCurrentStatus, updates) {
    if (isMongoConnected()) {
      const { statusHistoryEntry, ...rest } = updates;
      const updated = await Booking.findOneAndUpdate(
        { _id: bookingId, status: expectedCurrentStatus },
        {
          $set: rest,
          $push: { statusHistory: statusHistoryEntry },
        },
        { new: true }
      )
        .populate('customer', 'name phone email')
        .populate('providerProfile', 'businessName verified verificationStatus rating')
        .populate('providerUser', 'name phone')
        .lean();
      return updated ? { ...updated, _id: String(updated._id) } : null;
    }
    ensureSeededMemory();
    const b = mem.bookings.find(
      (x) => x._id === String(bookingId) && x.status === expectedCurrentStatus
    );
    if (!b) return null;
    const { statusHistoryEntry, ...rest } = updates;
    Object.assign(b, rest, { updatedAt: new Date() });
    b.statusHistory.push(statusHistoryEntry);
    return hydrateBookingMem(b);
  },

  async markBookingPaid(bookingId, { receiptNumber, paidAt }) {
    if (isMongoConnected()) {
      const updated = await Booking.findByIdAndUpdate(
        bookingId,
        {
          paymentStatus: 'Paid',
          paymentMethod: 'Sahulat Wallet',
          receiptNumber,
          paidAt,
        },
        { new: true }
      )
        .populate('customer', 'name phone email')
        .populate('providerProfile', 'businessName verified verificationStatus rating')
        .populate('providerUser', 'name phone')
        .lean();
      return updated ? { ...updated, _id: String(updated._id) } : null;
    }
    ensureSeededMemory();
    const b = mem.bookings.find((x) => x._id === String(bookingId));
    if (!b) return null;
    b.paymentStatus = 'Paid';
    b.paymentMethod = 'Sahulat Wallet';
    b.receiptNumber = receiptNumber;
    b.paidAt = paidAt;
    b.updatedAt = new Date();
    return hydrateBookingMem(b);
  },

  // ---------------- WALLET TRANSACTIONS (IDEMPOTENT) ----------------
  async findTransactionByIdempotencyKey(idempotencyKey) {
    if (isMongoConnected()) {
      const doc = await WalletTransaction.findOne({ idempotencyKey }).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    ensureSeededMemory();
    return mem.walletTransactions.find((t) => t.idempotencyKey === idempotencyKey) || null;
  },

  async findTransactionByBookingId(bookingId) {
    if (isMongoConnected()) {
      const doc = await WalletTransaction.findOne({
        booking: bookingId,
        type: 'Debit',
      }).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    ensureSeededMemory();
    return (
      mem.walletTransactions.find(
        (t) => String(t.booking) === String(bookingId) && t.type === 'Debit'
      ) || null
    );
  },

  async createWalletTransaction(data) {
    if (isMongoConnected()) {
      const created = await WalletTransaction.create(data);
      const obj = created.toObject();
      obj._id = String(obj._id);
      return obj;
    }
    ensureSeededMemory();
    const dup = mem.walletTransactions.find(
      (t) => t.idempotencyKey === data.idempotencyKey
    );
    if (dup) {
      const err = new Error('Duplicate idempotencyKey');
      err.code = 11000;
      throw err;
    }
    const created = {
      _id: genId(),
      ...data,
      createdAt: new Date(),
    };
    mem.walletTransactions.unshift(created);
    return created;
  },

  async listWalletTransactions(userId) {
    if (isMongoConnected()) {
      const docs = await WalletTransaction.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      return docs.map((d) => ({ ...d, _id: String(d._id) }));
    }
    ensureSeededMemory();
    return mem.walletTransactions
      .filter((t) => String(t.user) === String(userId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  // ---------------- NOTIFICATIONS ----------------
  async createNotification(data) {
    if (isMongoConnected()) {
      const created = await Notification.create(data);
      const obj = created.toObject();
      obj._id = String(obj._id);
      return obj;
    }
    ensureSeededMemory();
    const created = {
      _id: genId(),
      read: false,
      createdAt: new Date(),
      ...data,
    };
    mem.notifications.unshift(created);
    return created;
  },

  async listNotifications(userId) {
    if (isMongoConnected()) {
      const docs = await Notification.find({ recipient: userId })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean();
      const unreadCount = await Notification.countDocuments({
        recipient: userId,
        read: false,
      });
      return {
        notifications: docs.map((d) => ({ ...d, _id: String(d._id) })),
        unreadCount,
      };
    }
    ensureSeededMemory();
    const list = mem.notifications
      .filter((n) => String(n.recipient) === String(userId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 40);
    const unreadCount = list.filter((n) => !n.read).length;
    return { notifications: list, unreadCount };
  },

  async markNotificationRead(notificationId, userId) {
    if (isMongoConnected()) {
      const updated = await Notification.findOneAndUpdate(
        { _id: notificationId, recipient: userId },
        { read: true },
        { new: true }
      ).lean();
      return updated ? { ...updated, _id: String(updated._id) } : null;
    }
    ensureSeededMemory();
    const n = mem.notifications.find(
      (x) => x._id === String(notificationId) && String(x.recipient) === String(userId)
    );
    if (!n) return null;
    n.read = true;
    return n;
  },

  async markAllNotificationsRead(userId) {
    if (isMongoConnected()) {
      await Notification.updateMany({ recipient: userId, read: false }, { read: true });
      return true;
    }
    ensureSeededMemory();
    mem.notifications.forEach((n) => {
      if (String(n.recipient) === String(userId)) n.read = true;
    });
    return true;
  },

  generateReceiptNumber() {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `RCP-${new Date().getFullYear()}-${suffix}`;
  },
};

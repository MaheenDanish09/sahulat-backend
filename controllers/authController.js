import bcrypt from 'bcrypt';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { store } from '../db/store.js';
import { asPlainString } from '../middleware/auth.js';

function signToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      email: user.email,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function timingSafeMatch(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * GET /api/auth/bootstrap-status
 * Tells the client whether a one-time Admin claim is available (when no Admin exists
 * and ADMIN_INVITE_CODE env var is not configured).
 */
export async function getBootstrapStatus(_req, res) {
  try {
    const hasAdmin = await store.hasAnyAdmin();
    const savedInviteConfig = await store.getSystemConfig('admin_invite_hash');
    const envCodeConfigured = Boolean(env.adminInviteCode);

    res.json({
      adminExists: hasAdmin,
      canClaimInitialAdmin: !hasAdmin && !envCodeConfigured && !savedInviteConfig,
      inviteCodeConfigured: envCodeConfigured || Boolean(savedInviteConfig),
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to check bootstrap status.' });
  }
}

/**
 * POST /api/auth/claim-admin
 * One-time atomic route to establish the initial Admin account and Admin invite code
 * when running in preview before ADMIN_INVITE_CODE is configured.
 */
export async function claimInitialAdmin(req, res) {
  try {
    const hasAdmin = await store.hasAnyAdmin();
    const savedInviteConfig = await store.getSystemConfig('admin_invite_hash');

    if (hasAdmin || env.adminInviteCode || savedInviteConfig) {
      return res.status(403).json({
        error: 'Initial admin setup is locked. Use standard Admin sign-up with invite code.',
      });
    }

    const name = asPlainString(req.body.name);
    const email = asPlainString(req.body.email).toLowerCase();
    const password = asPlainString(req.body.password);
    const phone = asPlainString(req.body.phone, '0300-0000000');
    const inviteCode = asPlainString(req.body.inviteCode);

    if (!name || !email || password.length < 8 || inviteCode.length < 6) {
      return res.status(400).json({
        error: 'Name, valid email, password (8+ chars), and new admin invite code (6+ chars) are required.',
      });
    }

    const existing = await store.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const inviteHash = await bcrypt.hash(inviteCode, 10);

    await store.setSystemConfig('admin_invite_hash', inviteHash);
    const adminUser = await store.createUser({
      name,
      email,
      passwordHash,
      phone,
      role: 'Admin',
      city: 'Lahore',
      area: 'Headquarters',
      walletBalance: 50000,
    });

    const token = signToken(adminUser);
    res.status(201).json({ token, user: adminUser });
  } catch (err) {
    res.status(500).json({ error: 'Failed to claim initial admin account.' });
  }
}

/**
 * POST /api/auth/register
 * Registers Customer, Provider, or Admin (Admin requires verified invite code).
 */
export async function register(req, res) {
  try {
    const name = asPlainString(req.body.name);
    const email = asPlainString(req.body.email).toLowerCase();
    const password = asPlainString(req.body.password);
    const phone = asPlainString(req.body.phone);
    const role = asPlainString(req.body.role, 'Customer');
    const city = asPlainString(req.body.city, 'Lahore');
    const area = asPlainString(req.body.area, 'Gulberg III');
    const inviteCode = asPlainString(req.body.inviteCode);

    if (!name || !email || !phone || password.length < 6) {
      return res.status(400).json({
        error: 'Please provide name, email, phone, and a password of at least 6 characters.',
      });
    }

    if (!['Customer', 'Provider', 'Admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid account role selected.' });
    }

    // Enforce Admin Invite Code verification on Admin registration
    if (role === 'Admin') {
      if (!inviteCode) {
        return res.status(403).json({
          error: 'An Admin invite code is required to create an Admin account.',
        });
      }

      if (env.adminInviteCode) {
        if (!timingSafeMatch(inviteCode, env.adminInviteCode)) {
          return res.status(403).json({ error: 'Invalid Admin invite code.' });
        }
      } else {
        const savedInviteConfig = await store.getSystemConfig('admin_invite_hash');
        if (!savedInviteConfig) {
          return res.status(403).json({
            error: 'Admin sign-up is locked until the initial Admin account is claimed.',
          });
        }
        const match = await bcrypt.compare(inviteCode, savedInviteConfig.valueHash);
        if (!match) {
          return res.status(403).json({ error: 'Invalid Admin invite code.' });
        }
      }
    }

    const existing = await store.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'Email address is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await store.createUser({
      name,
      email,
      passwordHash,
      phone,
      role,
      city,
      area,
      walletBalance: role === 'Customer' ? 25000 : 0,
    });

    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
}

/**
 * POST /api/auth/login
 * Authenticates existing user with bcrypt password check and returns JWT.
 */
export async function login(req, res) {
  try {
    const email = asPlainString(req.body.email).toLowerCase();
    const password = asPlainString(req.body.password);

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const userWithHash = await store.findUserByEmail(email, { includePassword: true });
    if (!userWithHash || !userWithHash.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isValid = await bcrypt.compare(password, userWithHash.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const { passwordHash: _removed, ...user } = userWithHash;
    const token = signToken(user);
    let providerProfile = null;
    if (user.role === 'Provider') {
      providerProfile = await store.findProviderByUserId(user._id);
    }

    res.json({ token, user, providerProfile });
  } catch (err) {
    res.status(500).json({ error: 'Authentication failed.' });
  }
}

/**
 * GET /api/auth/me
 * Returns the currently authenticated user profile.
 */
export async function getMe(req, res) {
  try {
    const user = await store.findUserById(req.user._id);
    let providerProfile = null;
    if (user?.role === 'Provider') {
      providerProfile = await store.findProviderByUserId(user._id);
    }
    res.json({ user, providerProfile });
  } catch {
    res.status(500).json({ error: 'Unable to load session profile.' });
  }
}

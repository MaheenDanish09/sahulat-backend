import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { store } from '../db/store.js';

/**
 * Verify JWT Bearer token from Authorization header and attach user to req.user.
 */
export async function authenticateJWT(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: 'Missing authentication token.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await store.findUserById(decoded.sub);
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

/**
 * Role-Based Access Control (RBAC) middleware factory.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Requires role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}

/**
 * Sanitize plain string fields to block NoSQL operator injection (e.g., { $gt: "" }).
 */
export function asPlainString(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  return value.trim();
}

import mongoose from 'mongoose';
import { env } from './env.js';

let usingMemoryFallback = false;

/**
 * Connect to MongoDB via Mongoose when MONGODB_URI is provided.
 * Falls back cleanly to an in-memory store when running in preview environments
 * without a running MongoDB daemon.
 */
export async function connectDatabase() {
  if (!env.mongoUri) {
    usingMemoryFallback = true;
    console.log('[Sahulat DB] MONGODB_URI not set — running with in-memory Mongoose-compatible preview store.');
    return { mode: 'memory' };
  }

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    usingMemoryFallback = false;
    console.log('[Sahulat DB] Connected to MongoDB via Mongoose.');
    return { mode: 'mongodb' };
  } catch (err) {
    usingMemoryFallback = true;
    console.warn('[Sahulat DB] MongoDB connection failed, falling back to in-memory preview store:', err.message);
    return { mode: 'memory' };
  }
}

export function isMongoConnected() {
  return !usingMemoryFallback && mongoose.connection.readyState === 1;
}

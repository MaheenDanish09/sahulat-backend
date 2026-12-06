import mongoose from 'mongoose';
import { env } from './env.js';

let usingMemoryFallback = false;
let connectionPromise = null;

/**
 * Connect to MongoDB via Mongoose when MONGODB_URI is provided.
 * Uses an in-memory store only in development when MongoDB is not configured.
 */
export async function connectDatabase() {
  if (env.nodeEnv === 'production' && !env.jwtSecretConfigured) {
    const error = new Error('JWT_SECRET is required in production.');
    error.code = 'DB_UNAVAILABLE';
    throw error;
  }

  if (!env.mongoUri) {
    if (env.nodeEnv === 'production') {
      const error = new Error('MONGODB_URI is required in production.');
      error.code = 'DB_UNAVAILABLE';
      throw error;
    }
    if (usingMemoryFallback) {
      return { mode: 'memory' };
    }
    usingMemoryFallback = true;
    console.log('[Sahulat DB] MONGODB_URI not set — running with in-memory preview store.');
    return { mode: 'memory' };
  }

  if (mongoose.connection.readyState === 1) {
    usingMemoryFallback = false;
    return { mode: 'mongodb' };
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 })
      .then(() => {
        usingMemoryFallback = false;
        console.log('[Sahulat DB] Connected to MongoDB via Mongoose.');
        return { mode: 'mongodb' };
      })
      .catch((err) => {
        if (env.nodeEnv === 'production') {
          const error = new Error(
            'Unable to connect to MongoDB. Check MONGODB_URI and database network access.'
          );
          error.code = 'DB_UNAVAILABLE';
          throw error;
        }
        usingMemoryFallback = true;
        console.warn(
          '[Sahulat DB] MongoDB connection failed, using in-memory preview store:',
          err.message
        );
        return { mode: 'memory' };
      })
      .finally(() => {
        connectionPromise = null;
      });
  }

  return connectionPromise;
}

export function isMongoConnected() {
  return !usingMemoryFallback && mongoose.connection.readyState === 1;
}

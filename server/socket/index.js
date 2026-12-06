import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.js';
import { store } from '../db/store.js';

let ioInstance = null;

/**
 * Attach JWT-authenticated Socket.IO server to the shared HTTP server.
 */
export function initializeSocketIO(httpServer) {
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: true,
      methods: ['GET', 'POST'],
    },
  });

  // JWT handshake authentication middleware
  io.use(async (socket, next) => {
    try {
      const rawToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');

      if (!rawToken) {
        return next(new Error('Socket authentication token required.'));
      }

      const decoded = jwt.verify(rawToken, env.jwtSecret);
      const user = await store.findUserById(decoded.sub);
      if (!user) {
        return next(new Error('User not found.'));
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid or expired socket token.'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    // Join personal user room and role broadcast room
    socket.join(`user:${user._id}`);
    socket.join(`role:${user.role}`);

    socket.on('booking:subscribe', (bookingId) => {
      if (typeof bookingId === 'string' && bookingId.length < 64) {
        socket.join(`booking:${bookingId}`);
      }
    });

    socket.on('booking:unsubscribe', (bookingId) => {
      if (typeof bookingId === 'string') {
        socket.leave(`booking:${bookingId}`);
      }
    });
  });

  ioInstance = io;
  return io;
}

export function getIO() {
  return ioInstance;
}

/**
 * Create a persistent notification record and emit real-time Socket.IO event.
 */
export async function dispatchNotification({
  recipientId,
  type,
  title,
  message,
  bookingId = null,
  trackingNumber = '',
}) {
  if (!recipientId) return null;
  const saved = await store.createNotification({
    recipient: recipientId,
    type,
    title,
    message,
    bookingId,
    trackingNumber,
  });

  if (ioInstance) {
    ioInstance.to(`user:${String(recipientId)}`).emit('notification:new', saved);
  }
  return saved;
}

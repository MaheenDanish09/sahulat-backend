import mongoose from 'mongoose';
import { store } from './db/store.js';
import { isMongoConnected } from './config/db.js';
import { env } from './config/env.js';
import { RealtimeEvent } from './models/RealtimeEvent.js';

const MAX_EVENTS = 500;
const memoryEvents = [];
let nextEventId = 1;

export async function publishEvent({ event, data, userIds = [], roles = [] }) {
  const recipients = userIds.map(String);
  if (isMongoConnected()) {
    const saved = await RealtimeEvent.create({
      event,
      data,
      userIds: recipients,
      roles,
    });
    return String(saved._id);
  }

  if (env.nodeEnv === 'production') {
    const error = new Error('MongoDB is unavailable for realtime event storage.');
    error.code = 'DB_UNAVAILABLE';
    throw error;
  }

  const entry = {
    id: nextEventId++,
    event,
    data,
    userIds: recipients,
    roles,
  };
  memoryEvents.push(entry);
  if (memoryEvents.length > MAX_EVENTS) memoryEvents.shift();
  return String(entry.id);
}

export async function getEventsForUser(user, after) {
  if (isMongoConnected()) {
    const latest = await RealtimeEvent.findOne()
      .sort({ createdAt: -1, _id: -1 })
      .select('_id createdAt')
      .lean();
    const latestCursor = latest
      ? `${latest.createdAt.getTime()}:${latest._id}`
      : '';
    if (after === undefined) {
      return { cursor: latestCursor, events: [] };
    }

    let cursorFilter = {};
    if (after !== '') {
      if (typeof after !== 'string') return null;
      const match = /^(\d{13}):([a-f\d]{24})$/i.exec(after);
      if (!match) return null;
      const cursorDate = new Date(Number(match[1]));
      const cursorId = new mongoose.Types.ObjectId(match[2]);
      cursorFilter = {
        $or: [
          { createdAt: { $gt: cursorDate } },
          { createdAt: cursorDate, _id: { $gt: cursorId } },
        ],
      };
    }

    const records = await RealtimeEvent.find({
      $and: [
        cursorFilter,
        { $or: [{ userIds: String(user._id) }, { roles: user.role }] },
      ],
    })
      .sort({ createdAt: 1, _id: 1 })
      .limit(MAX_EVENTS)
      .lean();
    const cursor =
      records.length === MAX_EVENTS
        ? `${records[records.length - 1].createdAt.getTime()}:${records[records.length - 1]._id}`
        : latestCursor;

    return {
      cursor,
      events: records.map(({ _id, createdAt, event, data }) => ({
        id: `${createdAt.getTime()}:${_id}`,
        event,
        data,
      })),
    };
  }

  const cursor = after === undefined ? nextEventId - 1 : Number(after);
  if (!Number.isSafeInteger(cursor) || cursor < 0) {
    return null;
  }

  return {
    cursor: String(nextEventId - 1),
    events: after === undefined
      ? []
      : memoryEvents
          .filter(
            (entry) =>
              entry.id > cursor &&
              (entry.userIds.includes(String(user._id)) ||
                entry.roles.includes(user.role))
          )
          .map(({ id, event, data }) => ({
            id: String(id),
            event,
            data,
          })),
  };
}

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

  await publishEvent({
    event: 'notification:new',
    data: saved,
    userIds: [recipientId],
  });
  return saved;
}

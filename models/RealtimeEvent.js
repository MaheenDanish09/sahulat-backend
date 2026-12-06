import mongoose from 'mongoose';

const realtimeEventSchema = new mongoose.Schema(
  {
    event: {
      type: String,
      required: true,
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    userIds: {
      type: [String],
      default: [],
    },
    roles: {
      type: [String],
      default: [],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

realtimeEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 600 });
realtimeEventSchema.index({ userIds: 1, createdAt: 1, _id: 1 });
realtimeEventSchema.index({ roles: 1, createdAt: 1, _id: 1 });

export const RealtimeEvent =
  mongoose.models.RealtimeEvent ||
  mongoose.model('RealtimeEvent', realtimeEventSchema);

import mongoose from 'mongoose';

const systemConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    valueHash: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

export const SystemConfig =
  mongoose.models.SystemConfig ||
  mongoose.model('SystemConfig', systemConfigSchema);

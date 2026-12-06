import mongoose from 'mongoose';

export const USER_ROLES = ['Customer', 'Provider', 'Admin'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'Customer',
      required: true,
    },
    city: {
      type: String,
      default: 'Lahore',
      trim: true,
    },
    area: {
      type: String,
      default: 'Gulberg III',
      trim: true,
    },
    walletBalance: {
      type: Number,
      default: 25000, // Simulated Sahulat Wallet PKR balance
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ role: 1 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);

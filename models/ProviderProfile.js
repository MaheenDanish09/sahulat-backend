import mongoose from 'mongoose';

export const VERIFICATION_STATUSES = ['Pending', 'Verified', 'Rejected'];

const documentSchema = new mongoose.Schema(
  {
    docId: { type: String, required: true },
    docType: { type: String, required: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, default: 0 },
    url: { type: String, required: true },
    publicId: { type: String },
    storageMode: { type: String, default: 'cloudinary' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const providerProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
    },
    cnicNumber: {
      type: String,
      required: true,
      trim: true,
    },
    categories: {
      type: [String],
      required: true,
      default: [],
    },
    serviceAreas: {
      type: [String],
      required: true,
      default: [],
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    experienceYears: {
      type: Number,
      default: 1,
      min: 0,
    },
    hourlyRate: {
      type: Number,
      default: 1500,
      min: 300,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 600,
    },
    documents: {
      type: [documentSchema],
      default: [],
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'Pending',
    },
    verified: {
      type: Boolean,
      default: false,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rating: {
      type: Number,
      default: 4.8,
      min: 0,
      max: 5,
    },
    completedJobs: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

providerProfileSchema.index({ verificationStatus: 1, city: 1 });

export const ProviderProfile =
  mongoose.models.ProviderProfile ||
  mongoose.model('ProviderProfile', providerProfileSchema);

import { v2 as cloudinary } from 'cloudinary';
import crypto from 'crypto';
import multer from 'multer';
import { env, isCloudinaryConfigured } from './env.js';

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });
}

// Allowed document MIME types for provider CNIC and trade certificates
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

// Configure Multer in-memory storage with strict size and file-type validation
export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per file
    files: 4,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WebP, or PDF verification documents are allowed.'));
    }
    cb(null, true);
  },
});

// In-memory store for uploaded preview buffers when Cloudinary env vars are unset
const previewDocumentStore = new Map();

export function getStoredPreviewDocument(docId) {
  return previewDocumentStore.get(docId) || null;
}

/**
 * Upload a Multer file buffer to Cloudinary when configured, or store an
 * authenticated preview artifact in memory with safe metadata.
 */
export async function uploadVerificationDocument(file, docType) {
  const docId = `doc_${crypto.randomUUID()}`;

  if (isCloudinaryConfigured()) {
    const safeType = String(docType || 'doc')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');

    try {
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'sahulat/provider-documents',
            resource_type: file.mimetype === 'application/pdf' ? 'raw' : 'image',
            public_id: `${safeType}_${docId}`,
          },
          (error, uploaded) => {
            if (error) return reject(error);
            resolve(uploaded);
          }
        );
        stream.end(file.buffer);
      });

      return {
        docId,
        docType,
        fileName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        url: result.secure_url,
        publicId: result.public_id,
        storageMode: 'cloudinary',
        uploadedAt: new Date(),
      };
    } catch (err) {
      console.warn(
        '[Sahulat Cloudinary] Upload failed, using local preview buffer fallback:',
        err?.message || err
      );
    }
  }

  // Fallback preview storage when Cloudinary credentials are not set
  previewDocumentStore.set(docId, {
    buffer: file.buffer,
    mimeType: file.mimetype,
    fileName: file.originalname,
  });

  return {
    docId,
    docType,
    fileName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    url: `/api/providers/documents/${docId}`,
    publicId: docId,
    storageMode: 'preview-buffer',
    uploadedAt: new Date(),
  };
}

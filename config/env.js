import crypto from 'crypto';

// Generate an ephemeral 256-bit fallback secret per process when JWT_SECRET is unset
const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');
const configuredJwtSecret = cleanEnv(process.env.JWT_SECRET);

function cleanEnv(val, fallback = '') {
  return (val || fallback).trim().replace(/^["']|["']$/g, '');
}

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: cleanEnv(process.env.NODE_ENV, 'development'),
  mongoUri: cleanEnv(process.env.MONGODB_URI),
  jwtSecret: configuredJwtSecret || ephemeralJwtSecret,
  jwtSecretConfigured: Boolean(configuredJwtSecret),
  jwtExpiresIn: cleanEnv(process.env.JWT_EXPIRES_IN, '7d'),
  adminInviteCode: cleanEnv(process.env.ADMIN_INVITE_CODE),
  cloudinaryCloudName: cleanEnv(process.env.CLOUDINARY_CLOUD_NAME),
  cloudinaryApiKey: cleanEnv(process.env.CLOUDINARY_API_KEY),
  cloudinaryApiSecret: cleanEnv(process.env.CLOUDINARY_API_SECRET),
  appUrl: cleanEnv(process.env.APP_URL),
};

export function isCloudinaryConfigured() {
  return Boolean(
    env.cloudinaryCloudName &&
      env.cloudinaryApiKey &&
      env.cloudinaryApiSecret
  );
}

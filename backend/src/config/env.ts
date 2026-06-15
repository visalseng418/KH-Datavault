import dotenv from 'dotenv';
import path from 'path';

// Load backend/.env (one level up from src/config/)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const REQUIRED_VARS = [
  'NODE_ENV',
  'PORT',
  'CLIENT_URL',
  'DATABASE_URL',
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_DATA_BUCKET',
  'R2_DATA_PUBLIC_URL',
  'R2_ASSETS_BUCKET',
  'R2_ASSETS_PUBLIC_URL',
  'R2_IMAGES_BUCKET',
  'R2_IMAGES_PUBLIC_URL',
  'REDIS_URL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'JWT_SECRET',
] as const;

const missing = REQUIRED_VARS.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error(
    `\n[FATAL] Missing required environment variables:\n  ${missing.join('\n  ')}\n\nCopy .env.example to .env and fill in the values.\n`
  );
  process.exit(1);
}

if (process.env.JWT_SECRET!.length < 32) {
  console.error('\n[FATAL] JWT_SECRET must be at least 32 characters long.\n');
  process.exit(1);
}

export const env = {
  NODE_ENV: process.env.NODE_ENV as string,
  PORT: parseInt(process.env.PORT!, 10),
  CLIENT_URL: process.env.CLIENT_URL as string,
  DATABASE_URL: process.env.DATABASE_URL as string,
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID as string,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID as string,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY as string,
  R2_DATA_BUCKET: process.env.R2_DATA_BUCKET as string,
  R2_DATA_PUBLIC_URL: process.env.R2_DATA_PUBLIC_URL as string,
  R2_ASSETS_BUCKET: process.env.R2_ASSETS_BUCKET as string,
  R2_ASSETS_PUBLIC_URL: process.env.R2_ASSETS_PUBLIC_URL as string,
  R2_IMAGES_BUCKET: process.env.R2_IMAGES_BUCKET as string,
  R2_IMAGES_PUBLIC_URL: process.env.R2_IMAGES_PUBLIC_URL as string,
  REDIS_URL: process.env.REDIS_URL as string,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID as string,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET as string,
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI as string,
  JWT_SECRET: process.env.JWT_SECRET as string,
  isDevelopment: process.env.NODE_ENV === 'development',
  isProduction: process.env.NODE_ENV === 'production',
} as const;

// Single sources of truth for token lifetimes.
// Derive all JWT expiresIn values and cookie maxAge from these — never hardcode elsewhere.
export const ACCESS_TOKEN_LIFETIME_MS = 15 * 60 * 1000;           // 15 minutes
export const REFRESH_TOKEN_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

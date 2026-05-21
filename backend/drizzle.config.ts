import path from 'path';
import dotenv from 'dotenv';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit runs outside the app, so load .env here independently of env.ts.
dotenv.config({ path: path.resolve(__dirname, '.env') });

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set — cannot run drizzle-kit.');
}

export default defineConfig({
  schema: './src/config/database/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
  verbose: true,
  strict: true,
});

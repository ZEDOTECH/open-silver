import { config } from 'dotenv';
import { resolve } from 'node:path';
config({ path: resolve(process.cwd(), '../../.env'), quiet: true });
config({ quiet: true });
export const settings = {
  port: Number(process.env.PORT ?? 4000),
  adminOrigin: process.env.ADMIN_ORIGIN ?? 'http://localhost:5173',
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  docsOrigin:
    process.env.DOCS_ORIGIN ??
    (process.env.NODE_ENV === 'production'
      ? (process.env.ADMIN_ORIGIN ?? 'http://localhost:5173')
      : 'http://localhost:4000'),
  secret: process.env.SESSION_SECRET ?? '',
  uploads: resolve(process.env.UPLOAD_DIR ?? './uploads'),
  secure: process.env.COOKIE_SECURE === 'true',
};
export function validateEnvironment() {
  if (settings.secret.length < 32)
    throw new Error('SESSION_SECRET must contain at least 32 characters');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (process.env.NODE_ENV === 'production' && !settings.secure)
    throw new Error('Production requires COOKIE_SECURE=true and HTTPS');
}

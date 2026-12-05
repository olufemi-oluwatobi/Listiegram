import type { Schema } from './do/schema';

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  SCHEMA: DurableObjectNamespace<Schema>;
  /** resend: sends with RESEND_API_KEY · show: local, the code is returned */
  EMAIL_MODE: 'resend' | 'show';
  EMAIL_FROM: string;
  ADMIN_EMAILS: string;
  /** live: Open Library, iTunes and Photon · fixture: a fixed offline set (tests) */
  CATALOG_MODE: 'live' | 'fixture';
  RESEND_API_KEY?: string;
}

export interface Viewer { id: string; email: string; role: 'user' | 'admin'; handle: string | null; guest: number }
export type AppEnv = { Bindings: Env; Variables: { viewer: Viewer | null } };

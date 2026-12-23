import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const parseList = (raw: string | undefined, fallback: string[]): string[] => {
  if (!raw || !raw.trim()) return fallback;
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
};

const parseOriginList = (rawList: Array<string | undefined>, defaults: string[]): string[] => {
  const merged = new Set<string>();
  const extraEntries = rawList.flatMap((raw) => (raw && raw.trim() ? raw.split(',') : []));
  for (const candidate of [...defaults, ...extraEntries]) {
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        merged.add(parsed.origin.toLowerCase());
      }
    } catch {
      // Ignore malformed origin entries instead of crashing or allowing wildcards
    }
  }
  return Array.from(merged);
};

const isProd = process.env.NODE_ENV === 'production';
const resolvedAppUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
const defaultCorsOrigins = isProd
  ? [resolvedAppUrl, 'https://vexplay.org', 'https://www.vexplay.org']
  : [
      resolvedAppUrl,
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ];

// In-memory ephemeral session signing secret when SESSION_SECRET is unset
const ephemeralSecret = crypto.randomBytes(32).toString('hex');

export const appConfig = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: isProd,
  appUrl: resolvedAppUrl,
  corsAllowedOrigins: parseOriginList(
    [process.env.CORS_ALLOWED_ORIGINS, process.env.EXTRA_ALLOWED_ORIGINS],
    defaultCorsOrigins
  ),

  // Supabase (server-side only — never send service role/secret key to browser)
  // Using getters so runtime-injected env vars are always read fresh; supports both
  // standard SUPABASE_* names and noconfig's PUBLIC_SUPABASE_* / SUPABASE_SECRET_KEY names.
  get supabaseUrl(): string {
    return (process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL || '').trim();
  },
  get supabaseServiceRoleKey(): string {
    return (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SECRET_KEY ||
      ''
    ).trim();
  },
  get supabaseAnonKey(): string {
    return (
      process.env.SUPABASE_ANON_KEY ||
      process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      ''
    ).trim();
  },

  // External noconfig backend URL checked by storage diagnostics
  noconfigBackendUrl: (
    process.env.NOCONFIG_BACKEND_URL ||
    process.env.API_BASE_URL ||
    'https://vexplay.noconfig.online'
  )
    .trim()
    .replace(/\/+$/, ''),

  // Admin auth
  adminPasscode: (process.env.ADMIN_PASSCODE || '').trim(),
  adminEmails: parseList(process.env.ADMIN_EMAILS, []),
  sessionSecret: (process.env.SESSION_SECRET || '').trim() || ephemeralSecret,
  sessionTtlMs: 1000 * 60 * 60 * 8, // 8 hours

  // Providers
  gameArterBaseUrl: (
    process.env.GAMEARTER_API_BASE_URL || 'https://www.gamearter.com/api/v1/catalog'
  ).replace(/\/+$/, ''),
  gameArterApiKey: (process.env.GAMEARTER_API_KEY || '').trim(),
  gamePixFeedUrl: (process.env.GAMEPIX_FEED_URL || 'https://feeds.gamepix.com/v2/json').trim(),
  gamePixSid: (process.env.GAMEPIX_SID || '1').trim(),

  // Authorized embed origin allowlist (includes remote game CDN origin + verified providers + same-origin /play/)
  allowedEmbedOrigins: parseList(process.env.ALLOWED_EMBED_ORIGINS, [
    'https://games.vexplay.org',
    'https://www.gamearter.com',
    'https://gamearter.com',
    'https://cdn.gamearter.com',
    'https://play.gamepix.com',
    'https://vexplay.org',
  ]),

  // Supabase Storage bucket for remote HTML5 games (server-side ONLY — never expose service role key)
  get supabaseGamesBucket(): string {
    return (process.env.SUPABASE_GAMES_BUCKET || 'games').trim();
  },
  // Optional separate game host origin (e.g. https://games.vexplay.org) if configured as a relay
  gamesHostOrigin: (process.env.GAMES_HOST_ORIGIN || '').trim().replace(/\/+$/, ''),

  // ZIP upload & extraction security limits
  uploadMaxZipBytes: Math.max(1, Number(process.env.UPLOAD_MAX_ZIP_MB || 50)) * 1024 * 1024,
  uploadMaxExtractedBytes: Math.max(1, Number(process.env.UPLOAD_MAX_EXTRACTED_MB || 150)) * 1024 * 1024,
  uploadMaxFiles: Math.max(1, Math.min(10000, Number(process.env.UPLOAD_MAX_FILES || 1500))),
  uploadMaxConcurrency: Math.max(1, Math.min(8, Number(process.env.UPLOAD_MAX_CONCURRENCY || 2))),

  // Scheduled imports (off by default until explicitly enabled)
  cronEnabled: process.env.CRON_ENABLED === 'true',
  cronIntervalMinutes: Math.max(15, Number(process.env.CRON_INTERVAL_MINUTES || 360)),

  // Cache TTL for public catalog responses
  catalogCacheTtlMs: 30_000,
};

export const isSupabaseConfigured = (): boolean =>
  Boolean(appConfig.supabaseUrl && appConfig.supabaseServiceRoleKey);

export const getStorageMode = (): 'supabase' | 'local_preview' =>
  isSupabaseConfigured() ? 'supabase' : 'local_preview';

export const isSupabaseStorageConfigured = (): boolean =>
  Boolean(appConfig.supabaseUrl && appConfig.supabaseServiceRoleKey && appConfig.supabaseGamesBucket);



import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { appConfig, isSupabaseStorageConfigured } from '../config.ts';

export class StorageNotConfiguredError extends Error {
  statusCode = 503;
  constructor(
    message = 'Supabase Storage is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_GAMES_BUCKET in your server environment.'
  ) {
    super(message);
    this.name = 'StorageNotConfiguredError';
  }
}

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.atlas': 'text/plain; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.data': 'application/octet-stream',
  '.pck': 'application/octet-stream',
  '.unityweb': 'application/octet-stream',
  '.br': 'application/octet-stream',
  '.gz': 'application/gzip',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

export function getContentTypeForPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

export function normalizeObjectPath(raw: string): string {
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/');
  if (!cleaned || cleaned.includes('\0') || cleaned.split('/').some((seg) => seg === '..')) {
    throw new Error('Invalid storage object path.');
  }
  return cleaned;
}

export function buildVersionStoragePrefix(gameId: string, versionId: string): string {
  const safeGame = gameId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeVersion = versionId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${safeGame}/versions/${safeVersion}`;
}

export function buildGameRootPrefix(gameId: string): string {
  const safeGame = gameId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${safeGame}`;
}

/**
 * Returns the playback URL for a hosted game version.
 * Uses GAMES_HOST_ORIGIN (e.g. https://games.vexplay.org) if configured, otherwise
 * uses the backend's sandboxed `/game-host/:gameId/versions/:versionId/:entryFile` relay.
 */
export function buildGameHostUrl(gameId: string, versionId: string, entryFile: string): string {
  const safeGame = gameId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeVersion = versionId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeEntry = normalizeObjectPath(entryFile || 'index.html');
  const relative = `/game-host/${safeGame}/versions/${safeVersion}/${safeEntry}`;
  if (appConfig.gamesHostOrigin) {
    return `${appConfig.gamesHostOrigin}${relative}`;
  }
  return relative;
}

/**
 * Short-lived HMAC token so admins can preview unpublished games safely in a sandboxed iframe
 * without passing admin session tokens in URLs or making unpublished games public.
 */
export function signPreviewToken(gameId: string, versionId: string, ttlMs = 15 * 60_000): {
  token: string;
  exp: number;
} {
  const exp = Date.now() + ttlMs;
  const payload = `${gameId}:${versionId}:${exp}`;
  const token = crypto
    .createHmac('sha256', appConfig.sessionSecret)
    .update(payload)
    .digest('base64url');
  return { token, exp };
}

export function verifyPreviewToken(gameId: string, versionId: string, token: string, expRaw: string): boolean {
  const exp = Number(expRaw);
  if (!token || !Number.isFinite(exp) || Date.now() > exp) return false;
  const payload = `${gameId}:${versionId}:${exp}`;
  const expected = crypto
    .createHmac('sha256', appConfig.sessionSecret)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

let cachedClient: SupabaseClient | null = null;
let cachedClientKey = '';

function getSupabaseAdminClient(): SupabaseClient {
  if (!isSupabaseStorageConfigured()) {
    throw new StorageNotConfiguredError();
  }
  const key = `${appConfig.supabaseUrl}::${crypto
    .createHash('sha256')
    .update(appConfig.supabaseServiceRoleKey)
    .digest('hex')}`;
  if (!cachedClient || cachedClientKey !== key) {
    cachedClient = createClient(appConfig.supabaseUrl, appConfig.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    cachedClientKey = key;
  }
  return cachedClient;
}

export function assertSupabaseStorageConfigured(): void {
  if (!isSupabaseStorageConfigured()) {
    throw new StorageNotConfiguredError();
  }
}

export async function uploadDirectoryToSupabaseStorage(
  localDir: string,
  storagePrefix: string,
  onProgress?: (uploadedCount: number, totalCount: number) => void
): Promise<{ totalFiles: number; extractedSize: number }> {
  const client = getSupabaseAdminClient();
  const bucket = appConfig.supabaseGamesBucket;
  const cleanPrefix = normalizeObjectPath(storagePrefix).replace(/\/+$/, '');

  const files: Array<{ fullPath: string; relPath: string; size: number }> = [];
  const walk = async (dir: string) => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const rel = path.relative(localDir, fullPath).replace(/\\/g, '/');
        const stat = await fs.promises.stat(fullPath);
        files.push({ fullPath, relPath: rel, size: stat.size });
      }
    }
  };
  await walk(localDir);

  let uploaded = 0;
  let totalBytes = 0;
  let cursor = 0;
  const concurrency = Math.max(1, Math.min(6, 4));

  const worker = async () => {
    while (cursor < files.length) {
      const file = files[cursor++];
      const objectPath = `${cleanPrefix}/${normalizeObjectPath(file.relPath)}`;
      const isHtml = /\.html?$/i.test(file.relPath);
      const data = await fs.promises.readFile(file.fullPath);

      const { error } = await client.storage.from(bucket).upload(objectPath, data, {
        contentType: getContentTypeForPath(file.relPath),
        cacheControl: isHtml ? '300' : '31536000',
        upsert: false, // Immutable version directories — never overwrite published versions
      });

      if (error) {
        throw new Error(`Storage upload failed for "${file.relPath}": ${error.message}`);
      }

      totalBytes += file.size;
      uploaded++;
      onProgress?.(uploaded, files.length);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, files.length)) }, () => worker())
  );

  return { totalFiles: files.length, extractedSize: totalBytes };
}

export async function uploadThumbnailToSupabaseStorage(
  gameId: string,
  buffer: Buffer,
  extension: string,
  contentType: string
): Promise<string> {
  const client = getSupabaseAdminClient();
  const bucket = appConfig.supabaseGamesBucket;
  const safeGame = gameId.replace(/[^a-zA-Z0-9_-]/g, '');
  const objectPath = `thumbnails/${safeGame}/${crypto.randomBytes(6).toString('hex')}${extension}`;

  const { error } = await client.storage.from(bucket).upload(objectPath, buffer, {
    contentType,
    cacheControl: '31536000',
    upsert: false,
  });

  if (error) {
    throw new Error(`Thumbnail upload failed: ${error.message}`);
  }

  const { data } = client.storage.from(bucket).getPublicUrl(objectPath);
  return data.publicUrl;
}

export async function downloadStorageObject(objectPath: string): Promise<{
  buffer: Buffer;
  contentType: string;
} | null> {
  const client = getSupabaseAdminClient();
  const bucket = appConfig.supabaseGamesBucket;
  const safePath = normalizeObjectPath(objectPath);

  const { data, error } = await client.storage.from(bucket).download(safePath);
  if (error || !data) {
    return null;
  }

  const arrayBuffer = await data.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: getContentTypeForPath(safePath),
  };
}

/**
 * Recursively lists and deletes every file under a storage prefix inside the `games` bucket.
 */
export async function deleteStoragePrefix(prefix: string): Promise<number> {
  if (!isSupabaseStorageConfigured()) {
    return 0;
  }
  const client = getSupabaseAdminClient();
  const bucket = appConfig.supabaseGamesBucket;
  const cleanPrefix = normalizeObjectPath(prefix).replace(/\/+$/, '');
  if (!cleanPrefix || cleanPrefix === 'thumbnails') {
    throw new Error('Refusing to delete unsafe or root storage prefix.');
  }

  const collectedPaths: string[] = [];

  const listRecursive = async (dir: string) => {
    let offset = 0;
    const limit = 100;
    while (true) {
      const { data, error } = await client.storage.from(bucket).list(dir, {
        limit,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error || !data || data.length === 0) break;

      for (const item of data) {
        const childPath = dir ? `${dir}/${item.name}` : item.name;
        if (item.id === null) {
          // Folder node in Supabase Storage
          await listRecursive(childPath);
        } else {
          collectedPaths.push(childPath);
        }
      }

      if (data.length < limit) break;
      offset += limit;
    }
  };

  await listRecursive(cleanPrefix);

  let removed = 0;
  for (let i = 0; i < collectedPaths.length; i += 100) {
    const batch = collectedPaths.slice(i, i + 100);
    const { error } = await client.storage.from(bucket).remove(batch);
    if (!error) {
      removed += batch.length;
    }
  }
  return removed;
}

export interface RemoteBackendCheck {
  checkedUrl: string;
  reachable: boolean;
  healthOk: boolean;
  serviceName: string | null;
  statusLabel: string | null;
  browserConnected: boolean | null;
  apiHealthStatus: number | null;
  storageOverviewStatus: number | null;
  storageRoutesDeployed: boolean;
  supabaseStorageConfigured: boolean | null;
  message: string;
}

export interface StorageDiagnosticsResult {
  checkedAt: string;
  supabaseConfigured: boolean;
  bucketName: string;
  databaseConnected: boolean;
  databaseMessage: string;
  bucketAvailable: boolean;
  bucketMessage: string;
  uploadTestPassed: boolean;
  uploadTestMessage: string;
  downloadTestPassed: boolean;
  downloadTestMessage: string;
  gameHostNote: string;
  remoteBackend: RemoteBackendCheck;
  limits: {
    maxZipBytes: number;
    maxExtractedBytes: number;
    maxFiles: number;
    maxConcurrency: number;
  };
  recentErrors: Array<{
    id: string;
    original_filename: string;
    error_message: string;
    created_at: string;
  }>;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower) || /^169\.254\./.test(lower)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(lower)) {
    return true;
  }
  return false;
}

async function safeProbeJson(
  url: string,
  timeoutMs = 5000
): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text().catch(() => '');
  let json: Record<string, unknown> | null = null;
  if (text) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      json = null;
    }
  }
  return { status: res.status, json };
}

/**
 * Probes the configured external noconfig backend (default: https://vexplay.noconfig.online)
 * using read-only GET requests with no credentials forwarded.
 */
export async function checkRemoteNoconfigBackend(): Promise<RemoteBackendCheck> {
  const rawUrl = appConfig.noconfigBackendUrl;
  let origin = '';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || isBlockedHostname(parsed.hostname)) {
      return {
        checkedUrl: rawUrl,
        reachable: false,
        healthOk: false,
        serviceName: null,
        statusLabel: null,
        browserConnected: null,
        apiHealthStatus: null,
        storageOverviewStatus: null,
        storageRoutesDeployed: false,
        supabaseStorageConfigured: null,
        message: 'Configured noconfig backend URL must be a public https:// origin.',
      };
    }
    origin = parsed.origin;
  } catch {
    return {
      checkedUrl: rawUrl,
      reachable: false,
      healthOk: false,
      serviceName: null,
      statusLabel: null,
      browserConnected: null,
      apiHealthStatus: null,
      storageOverviewStatus: null,
      storageRoutesDeployed: false,
      supabaseStorageConfigured: null,
      message: 'Configured noconfig backend URL is invalid.',
    };
  }

  let reachable = false;
  let healthOk = false;
  let serviceName: string | null = null;
  let statusLabel: string | null = null;
  let browserConnected: boolean | null = null;
  let apiHealthStatus: number | null = null;
  let storageOverviewStatus: number | null = null;
  let supabaseStorageConfigured: boolean | null = null;

  try {
    const [healthRes, apiHealthRes, storageRes] = await Promise.all([
      safeProbeJson(`${origin}/health`),
      safeProbeJson(`${origin}/api/health`),
      safeProbeJson(`${origin}/api/admin/storage/overview`),
    ]);

    reachable = true;
    healthOk = healthRes.status >= 200 && healthRes.status < 300;
    if (healthRes.json) {
      serviceName = typeof healthRes.json.service === 'string' ? healthRes.json.service : null;
      statusLabel = typeof healthRes.json.status === 'string' ? healthRes.json.status : null;
      browserConnected =
        typeof healthRes.json.browserConnected === 'boolean'
          ? healthRes.json.browserConnected
          : null;
    }

    apiHealthStatus = apiHealthRes.status;
    storageOverviewStatus = storageRes.status;
    if (apiHealthRes.status === 200 && apiHealthRes.json) {
      if (typeof apiHealthRes.json.supabaseStorageConfigured === 'boolean') {
        supabaseStorageConfigured = apiHealthRes.json.supabaseStorageConfigured;
      }
    }
  } catch (err) {
    return {
      checkedUrl: origin,
      reachable: false,
      healthOk: false,
      serviceName: null,
      statusLabel: null,
      browserConnected: null,
      apiHealthStatus: null,
      storageOverviewStatus: null,
      storageRoutesDeployed: false,
      supabaseStorageConfigured: null,
      message: `Could not reach ${origin}: ${err instanceof Error ? err.message : 'network error'}.`,
    };
  }

  const storageRoutesDeployed =
    storageOverviewStatus !== null && storageOverviewStatus !== 404;

  let message = '';
  if (!storageRoutesDeployed) {
    message = healthOk
      ? `${origin} is online (${serviceName || 'backend'}: ${statusLabel || 'healthy'}), but /api/health (${apiHealthStatus}) and /api/admin/storage/overview (${storageOverviewStatus}) returned 404. This repo's catalog and Supabase Storage routes are not deployed on noconfig yet — so credentials added on noconfig cannot be checked until those routes are deployed there.`
      : `${origin} responded, but the VEXPLAY storage API routes returned ${storageOverviewStatus}.`;
  } else if (supabaseStorageConfigured === true) {
    message = `${origin} is online with Supabase Storage routes deployed and reporting credentials configured.`;
  } else if (supabaseStorageConfigured === false) {
    message = `${origin} is online with storage routes deployed, but reports Supabase Storage credentials are still missing on that server (check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in noconfig and restart it).`;
  } else {
    message = `${origin} is online and storage routes appear deployed (/api/admin/storage/overview returned HTTP ${storageOverviewStatus}).`;
  }

  return {
    checkedUrl: origin,
    reachable,
    healthOk,
    serviceName,
    statusLabel,
    browserConnected,
    apiHealthStatus,
    storageOverviewStatus,
    storageRoutesDeployed,
    supabaseStorageConfigured,
    message,
  };
}

export async function runStorageDiagnostics(
  recentErrors: Array<{
    id: string;
    original_filename: string;
    error_message: string;
    created_at: string;
  }>
): Promise<StorageDiagnosticsResult> {
  const checkedAt = new Date().toISOString();
  const bucket = appConfig.supabaseGamesBucket;
  const limits = {
    maxZipBytes: appConfig.uploadMaxZipBytes,
    maxExtractedBytes: appConfig.uploadMaxExtractedBytes,
    maxFiles: appConfig.uploadMaxFiles,
    maxConcurrency: appConfig.uploadMaxConcurrency,
  };

  const gameHostNote =
    'Supabase Storage serves HTML files from *.supabase.co with sandbox/CSP restrictions for security. VEXPLAY therefore stores extracted assets immutably in Supabase Storage and serves approved games through the isolated /game-host relay (or your separate games.vexplay.org origin pointing to the same relay) with exact MIME types, relative paths, and no allow-same-origin iframe permission.';

  // Always check the live noconfig backend so admins see real remote status
  const remoteBackend = await checkRemoteNoconfigBackend();

  if (!isSupabaseStorageConfigured()) {
    const missing = [
      !appConfig.supabaseUrl ? 'SUPABASE_URL' : null,
      !appConfig.supabaseServiceRoleKey ? 'SUPABASE_SERVICE_ROLE_KEY' : null,
      !bucket ? 'SUPABASE_GAMES_BUCKET' : null,
    ]
      .filter(Boolean)
      .join(', ');

    return {
      checkedAt,
      supabaseConfigured: false,
      bucketName: bucket,
      databaseConnected: false,
      databaseMessage: `Missing on this server: ${missing}. (Separate from ${remoteBackend.checkedUrl} — see Live noconfig Backend check below.)`,
      bucketAvailable: false,
      bucketMessage: 'Cannot check bucket until Supabase credentials are configured on this server.',
      uploadTestPassed: false,
      uploadTestMessage: 'Skipped — credentials missing on this server.',
      downloadTestPassed: false,
      downloadTestMessage: 'Skipped — credentials missing on this server.',
      gameHostNote,
      remoteBackend,
      limits,
      recentErrors,
    };
  }

  const client = getSupabaseAdminClient();
  let databaseConnected = false;
  let databaseMessage = '';
  let bucketAvailable = false;
  let bucketMessage = '';
  let uploadTestPassed = false;
  let uploadTestMessage = '';
  let downloadTestPassed = false;
  let downloadTestMessage = '';

  // 1. Database check
  try {
    const { error } = await client.from('categories').select('id', { count: 'exact', head: true });
    if (error) {
      databaseMessage = `Database query failed: ${error.message}`;
    } else {
      databaseConnected = true;
      databaseMessage = 'Supabase PostgreSQL database responded normally.';
    }
  } catch (err) {
    databaseMessage = err instanceof Error ? err.message : 'Database check failed.';
  }

  // 2. Bucket check
  try {
    const { data: buckets, error } = await client.storage.listBuckets();
    if (error) {
      bucketMessage = `Could not list storage buckets: ${error.message}`;
    } else {
      const found = (buckets || []).find((b) => b.name === bucket || b.id === bucket);
      if (found) {
        bucketAvailable = true;
        bucketMessage = `Bucket "${bucket}" is ready (${found.public ? 'public' : 'private'}).`;
      } else {
        bucketMessage = `Bucket "${bucket}" not found. Create it via Supabase Dashboard or run supabase/migrations/20261222_supabase_storage_games.sql.`;
      }
    }
  } catch (err) {
    bucketMessage = err instanceof Error ? err.message : 'Bucket check failed.';
  }

  // 3. Upload & Download probe (always cleaned up)
  if (bucketAvailable) {
    const probePath = `_diagnostics/probe-${crypto.randomUUID()}.txt`;
    const probeContent = `vexplay-storage-probe:${checkedAt}`;
    try {
      const { error: upErr } = await client.storage
        .from(bucket)
        .upload(probePath, Buffer.from(probeContent, 'utf8'), {
          contentType: 'text/plain; charset=utf-8',
          upsert: true,
        });
      if (upErr) {
        uploadTestMessage = `Upload test failed: ${upErr.message}`;
        downloadTestMessage = 'Skipped — upload probe failed.';
      } else {
        uploadTestPassed = true;
        uploadTestMessage = 'Successfully uploaded test object to Supabase Storage.';

        const { data: dlData, error: dlErr } = await client.storage.from(bucket).download(probePath);
        if (dlErr || !dlData) {
          downloadTestMessage = `Download test failed: ${dlErr?.message || 'Empty response'}`;
        } else {
          const text = await dlData.text();
          if (text === probeContent) {
            downloadTestPassed = true;
            downloadTestMessage = 'Successfully downloaded and verified test object.';
          } else {
            downloadTestMessage = 'Downloaded test object content did not match.';
          }
        }

        // Cleanup diagnostic file
        await client.storage.from(bucket).remove([probePath]).catch(() => {});
      }
    } catch (err) {
      uploadTestMessage = err instanceof Error ? err.message : 'Upload probe failed.';
      downloadTestMessage = 'Skipped due to probe error.';
    }
  } else {
    uploadTestMessage = 'Skipped — bucket unavailable.';
    downloadTestMessage = 'Skipped — bucket unavailable.';
  }

  return {
    checkedAt,
    supabaseConfigured: true,
    bucketName: bucket,
    databaseConnected,
    databaseMessage,
    bucketAvailable,
    bucketMessage,
    uploadTestPassed,
    uploadTestMessage,
    downloadTestPassed,
    downloadTestMessage,
    gameHostNote,
    remoteBackend,
    limits,
    recentErrors,
  };
}

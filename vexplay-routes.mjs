var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/config.ts
import crypto from "crypto";
import dotenv from "dotenv";
var parseList, parseOriginList, isProd, resolvedAppUrl, defaultCorsOrigins, ephemeralSecret, appConfig, isSupabaseConfigured, getStorageMode, isSupabaseStorageConfigured;
var init_config = __esm({
  "server/config.ts"() {
    dotenv.config();
    parseList = (raw, fallback) => {
      if (!raw || !raw.trim()) return fallback;
      return raw.split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
    };
    parseOriginList = (rawList, defaults) => {
      const merged = /* @__PURE__ */ new Set();
      const extraEntries = rawList.flatMap((raw) => raw && raw.trim() ? raw.split(",") : []);
      for (const candidate of [...defaults, ...extraEntries]) {
        const trimmed = candidate.trim();
        if (!trimmed) continue;
        try {
          const parsed = new URL(trimmed);
          if (parsed.protocol === "https:" || parsed.protocol === "http:") {
            merged.add(parsed.origin.toLowerCase());
          }
        } catch {
        }
      }
      return Array.from(merged);
    };
    isProd = process.env.NODE_ENV === "production";
    resolvedAppUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
    defaultCorsOrigins = isProd ? [resolvedAppUrl, "https://vexplay.org", "https://www.vexplay.org"] : [
      resolvedAppUrl,
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:5173",
      "http://127.0.0.1:5173"
    ];
    ephemeralSecret = crypto.randomBytes(32).toString("hex");
    appConfig = {
      port: Number(process.env.PORT || 3e3),
      nodeEnv: process.env.NODE_ENV || "development",
      isProduction: isProd,
      appUrl: resolvedAppUrl,
      corsAllowedOrigins: parseOriginList(
        [process.env.CORS_ALLOWED_ORIGINS, process.env.EXTRA_ALLOWED_ORIGINS],
        defaultCorsOrigins
      ),
      // Supabase (server-side only — never send service role/secret key to browser)
      // Using getters so runtime-injected env vars are always read fresh; supports both
      // standard SUPABASE_* names and noconfig's PUBLIC_SUPABASE_* / SUPABASE_SECRET_KEY names.
      get supabaseUrl() {
        return (process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL || "").trim();
      },
      get supabaseServiceRoleKey() {
        return (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "").trim();
      },
      get supabaseAnonKey() {
        return (process.env.SUPABASE_ANON_KEY || process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim();
      },
      // External noconfig backend URL checked by storage diagnostics
      noconfigBackendUrl: (process.env.NOCONFIG_BACKEND_URL || process.env.API_BASE_URL || "https://vexplay.noconfig.online").trim().replace(/\/+$/, ""),
      // Admin auth
      adminPasscode: (process.env.ADMIN_PASSCODE || "").trim(),
      adminEmails: parseList(process.env.ADMIN_EMAILS, []),
      sessionSecret: (process.env.SESSION_SECRET || "").trim() || ephemeralSecret,
      sessionTtlMs: 1e3 * 60 * 60 * 8,
      // 8 hours
      // Providers
      gameArterBaseUrl: (process.env.GAMEARTER_API_BASE_URL || "https://www.gamearter.com/api/v1/catalog").replace(/\/+$/, ""),
      gameArterApiKey: (process.env.GAMEARTER_API_KEY || "").trim(),
      gamePixFeedUrl: (process.env.GAMEPIX_FEED_URL || "https://feeds.gamepix.com/v2/json").trim(),
      gamePixSid: (process.env.GAMEPIX_SID || "1").trim(),
      // Authorized embed origin allowlist (includes remote game CDN origin + verified providers + same-origin /play/)
      allowedEmbedOrigins: parseList(process.env.ALLOWED_EMBED_ORIGINS, [
        "https://games.vexplay.org",
        "https://www.gamearter.com",
        "https://gamearter.com",
        "https://cdn.gamearter.com",
        "https://play.gamepix.com",
        "https://vexplay.org"
      ]),
      // Supabase Storage bucket for remote HTML5 games (server-side ONLY — never expose service role key)
      get supabaseGamesBucket() {
        return (process.env.SUPABASE_GAMES_BUCKET || "games").trim();
      },
      // Optional separate game host origin (e.g. https://games.vexplay.org) if configured as a relay
      gamesHostOrigin: (process.env.GAMES_HOST_ORIGIN || "").trim().replace(/\/+$/, ""),
      // ZIP upload & extraction security limits
      uploadMaxZipBytes: Math.max(1, Number(process.env.UPLOAD_MAX_ZIP_MB || 50)) * 1024 * 1024,
      uploadMaxExtractedBytes: Math.max(1, Number(process.env.UPLOAD_MAX_EXTRACTED_MB || 150)) * 1024 * 1024,
      uploadMaxFiles: Math.max(1, Math.min(1e4, Number(process.env.UPLOAD_MAX_FILES || 1500))),
      uploadMaxConcurrency: Math.max(1, Math.min(8, Number(process.env.UPLOAD_MAX_CONCURRENCY || 2))),
      // Scheduled imports (off by default until explicitly enabled)
      cronEnabled: process.env.CRON_ENABLED === "true",
      cronIntervalMinutes: Math.max(15, Number(process.env.CRON_INTERVAL_MINUTES || 360)),
      // Cache TTL for public catalog responses
      catalogCacheTtlMs: 3e4
    };
    isSupabaseConfigured = () => Boolean(appConfig.supabaseUrl && appConfig.supabaseServiceRoleKey);
    getStorageMode = () => isSupabaseConfigured() ? "supabase" : "local_preview";
    isSupabaseStorageConfigured = () => Boolean(appConfig.supabaseUrl && appConfig.supabaseServiceRoleKey && appConfig.supabaseGamesBucket);
  }
});

// server/services/supabase-storage.ts
var supabase_storage_exports = {};
__export(supabase_storage_exports, {
  StorageNotConfiguredError: () => StorageNotConfiguredError,
  assertSupabaseStorageConfigured: () => assertSupabaseStorageConfigured,
  buildGameHostUrl: () => buildGameHostUrl,
  buildGameRootPrefix: () => buildGameRootPrefix,
  buildVersionStoragePrefix: () => buildVersionStoragePrefix,
  checkRemoteNoconfigBackend: () => checkRemoteNoconfigBackend,
  deleteStoragePrefix: () => deleteStoragePrefix,
  downloadStorageObject: () => downloadStorageObject,
  getContentTypeForPath: () => getContentTypeForPath,
  normalizeObjectPath: () => normalizeObjectPath,
  runStorageDiagnostics: () => runStorageDiagnostics,
  signPreviewToken: () => signPreviewToken,
  uploadDirectoryToSupabaseStorage: () => uploadDirectoryToSupabaseStorage,
  uploadThumbnailToSupabaseStorage: () => uploadThumbnailToSupabaseStorage,
  verifyPreviewToken: () => verifyPreviewToken
});
import crypto2 from "crypto";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
function getContentTypeForPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] || "application/octet-stream";
}
function normalizeObjectPath(raw) {
  const cleaned = raw.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+/g, "/");
  if (!cleaned || cleaned.includes("\0") || cleaned.split("/").some((seg) => seg === "..")) {
    throw new Error("Invalid storage object path.");
  }
  return cleaned;
}
function buildVersionStoragePrefix(gameId, versionId) {
  const safeGame = gameId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeVersion = versionId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `${safeGame}/versions/${safeVersion}`;
}
function buildGameRootPrefix(gameId) {
  const safeGame = gameId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `${safeGame}`;
}
function buildGameHostUrl(gameId, versionId, entryFile) {
  const safeGame = gameId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeVersion = versionId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeEntry = normalizeObjectPath(entryFile || "index.html");
  const relative = `/game-host/${safeGame}/versions/${safeVersion}/${safeEntry}`;
  if (appConfig.gamesHostOrigin) {
    return `${appConfig.gamesHostOrigin}${relative}`;
  }
  return relative;
}
function signPreviewToken(gameId, versionId, ttlMs = 15 * 6e4) {
  const exp = Date.now() + ttlMs;
  const payload = `${gameId}:${versionId}:${exp}`;
  const token = crypto2.createHmac("sha256", appConfig.sessionSecret).update(payload).digest("base64url");
  return { token, exp };
}
function verifyPreviewToken(gameId, versionId, token, expRaw) {
  const exp = Number(expRaw);
  if (!token || !Number.isFinite(exp) || Date.now() > exp) return false;
  const payload = `${gameId}:${versionId}:${exp}`;
  const expected = crypto2.createHmac("sha256", appConfig.sessionSecret).update(payload).digest("base64url");
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto2.timingSafeEqual(a, b);
}
function getSupabaseAdminClient() {
  if (!isSupabaseStorageConfigured()) {
    throw new StorageNotConfiguredError();
  }
  const key = `${appConfig.supabaseUrl}::${crypto2.createHash("sha256").update(appConfig.supabaseServiceRoleKey).digest("hex")}`;
  if (!cachedClient || cachedClientKey !== key) {
    cachedClient = createClient(appConfig.supabaseUrl, appConfig.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    cachedClientKey = key;
  }
  return cachedClient;
}
function assertSupabaseStorageConfigured() {
  if (!isSupabaseStorageConfigured()) {
    throw new StorageNotConfiguredError();
  }
}
async function uploadDirectoryToSupabaseStorage(localDir, storagePrefix, onProgress) {
  const client = getSupabaseAdminClient();
  const bucket = appConfig.supabaseGamesBucket;
  const cleanPrefix = normalizeObjectPath(storagePrefix).replace(/\/+$/, "");
  const files = [];
  const walk = async (dir) => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const rel = path.relative(localDir, fullPath).replace(/\\/g, "/");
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
        cacheControl: isHtml ? "300" : "31536000",
        upsert: false
        // Immutable version directories — never overwrite published versions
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
async function uploadThumbnailToSupabaseStorage(gameId, buffer, extension, contentType) {
  const client = getSupabaseAdminClient();
  const bucket = appConfig.supabaseGamesBucket;
  const safeGame = gameId.replace(/[^a-zA-Z0-9_-]/g, "");
  const objectPath = `thumbnails/${safeGame}/${crypto2.randomBytes(6).toString("hex")}${extension}`;
  const { error } = await client.storage.from(bucket).upload(objectPath, buffer, {
    contentType,
    cacheControl: "31536000",
    upsert: false
  });
  if (error) {
    throw new Error(`Thumbnail upload failed: ${error.message}`);
  }
  const { data } = client.storage.from(bucket).getPublicUrl(objectPath);
  return data.publicUrl;
}
async function downloadStorageObject(objectPath) {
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
    contentType: getContentTypeForPath(safePath)
  };
}
async function deleteStoragePrefix(prefix) {
  if (!isSupabaseStorageConfigured()) {
    return 0;
  }
  const client = getSupabaseAdminClient();
  const bucket = appConfig.supabaseGamesBucket;
  const cleanPrefix = normalizeObjectPath(prefix).replace(/\/+$/, "");
  if (!cleanPrefix || cleanPrefix === "thumbnails") {
    throw new Error("Refusing to delete unsafe or root storage prefix.");
  }
  const collectedPaths = [];
  const listRecursive = async (dir) => {
    let offset = 0;
    const limit = 100;
    while (true) {
      const { data, error } = await client.storage.from(bucket).list(dir, {
        limit,
        offset,
        sortBy: { column: "name", order: "asc" }
      });
      if (error || !data || data.length === 0) break;
      for (const item of data) {
        const childPath = dir ? `${dir}/${item.name}` : item.name;
        if (item.id === null) {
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
function isBlockedHostname(hostname) {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower === "127.0.0.1" || lower === "::1" || lower === "0.0.0.0" || lower.endsWith(".local") || lower.endsWith(".internal")) {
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
async function safeProbeJson(url, timeoutMs = 5e3) {
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await res.text().catch(() => "");
  let json = null;
  if (text) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object") {
        json = parsed;
      }
    } catch {
      json = null;
    }
  }
  return { status: res.status, json };
}
async function checkRemoteNoconfigBackend() {
  const rawUrl = appConfig.noconfigBackendUrl;
  let origin = "";
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" || isBlockedHostname(parsed.hostname)) {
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
        message: "Configured noconfig backend URL must be a public https:// origin."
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
      message: "Configured noconfig backend URL is invalid."
    };
  }
  let reachable = false;
  let healthOk = false;
  let serviceName = null;
  let statusLabel = null;
  let browserConnected = null;
  let apiHealthStatus = null;
  let storageOverviewStatus = null;
  let supabaseStorageConfigured = null;
  try {
    const [healthRes, apiHealthRes, storageRes] = await Promise.all([
      safeProbeJson(`${origin}/health`),
      safeProbeJson(`${origin}/api/health`),
      safeProbeJson(`${origin}/api/admin/storage/overview`)
    ]);
    reachable = true;
    healthOk = healthRes.status >= 200 && healthRes.status < 300;
    if (healthRes.json) {
      serviceName = typeof healthRes.json.service === "string" ? healthRes.json.service : null;
      statusLabel = typeof healthRes.json.status === "string" ? healthRes.json.status : null;
      browserConnected = typeof healthRes.json.browserConnected === "boolean" ? healthRes.json.browserConnected : null;
    }
    apiHealthStatus = apiHealthRes.status;
    storageOverviewStatus = storageRes.status;
    if (apiHealthRes.status === 200 && apiHealthRes.json) {
      if (typeof apiHealthRes.json.supabaseStorageConfigured === "boolean") {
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
      message: `Could not reach ${origin}: ${err instanceof Error ? err.message : "network error"}.`
    };
  }
  const storageRoutesDeployed = storageOverviewStatus !== null && storageOverviewStatus !== 404;
  let message = "";
  if (!storageRoutesDeployed) {
    message = healthOk ? `${origin} is online (${serviceName || "backend"}: ${statusLabel || "healthy"}), but /api/health (${apiHealthStatus}) and /api/admin/storage/overview (${storageOverviewStatus}) returned 404. This repo's catalog and Supabase Storage routes are not deployed on noconfig yet \u2014 so credentials added on noconfig cannot be checked until those routes are deployed there.` : `${origin} responded, but the VEXPLAY storage API routes returned ${storageOverviewStatus}.`;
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
    message
  };
}
async function runStorageDiagnostics(recentErrors) {
  const checkedAt = (/* @__PURE__ */ new Date()).toISOString();
  const bucket = appConfig.supabaseGamesBucket;
  const limits = {
    maxZipBytes: appConfig.uploadMaxZipBytes,
    maxExtractedBytes: appConfig.uploadMaxExtractedBytes,
    maxFiles: appConfig.uploadMaxFiles,
    maxConcurrency: appConfig.uploadMaxConcurrency
  };
  const gameHostNote = "Supabase Storage serves HTML files from *.supabase.co with sandbox/CSP restrictions for security. VEXPLAY therefore stores extracted assets immutably in Supabase Storage and serves approved games through the isolated /game-host relay (or your separate games.vexplay.org origin pointing to the same relay) with exact MIME types, relative paths, and no allow-same-origin iframe permission.";
  const remoteBackend = await checkRemoteNoconfigBackend();
  if (!isSupabaseStorageConfigured()) {
    const missing = [
      !appConfig.supabaseUrl ? "SUPABASE_URL" : null,
      !appConfig.supabaseServiceRoleKey ? "SUPABASE_SERVICE_ROLE_KEY" : null,
      !bucket ? "SUPABASE_GAMES_BUCKET" : null
    ].filter(Boolean).join(", ");
    return {
      checkedAt,
      supabaseConfigured: false,
      bucketName: bucket,
      databaseConnected: false,
      databaseMessage: `Missing on this server: ${missing}. (Separate from ${remoteBackend.checkedUrl} \u2014 see Live noconfig Backend check below.)`,
      bucketAvailable: false,
      bucketMessage: "Cannot check bucket until Supabase credentials are configured on this server.",
      uploadTestPassed: false,
      uploadTestMessage: "Skipped \u2014 credentials missing on this server.",
      downloadTestPassed: false,
      downloadTestMessage: "Skipped \u2014 credentials missing on this server.",
      gameHostNote,
      remoteBackend,
      limits,
      recentErrors
    };
  }
  const client = getSupabaseAdminClient();
  let databaseConnected = false;
  let databaseMessage = "";
  let bucketAvailable = false;
  let bucketMessage = "";
  let uploadTestPassed = false;
  let uploadTestMessage = "";
  let downloadTestPassed = false;
  let downloadTestMessage = "";
  try {
    const { error } = await client.from("categories").select("id", { count: "exact", head: true });
    if (error) {
      databaseMessage = `Database query failed: ${error.message}`;
    } else {
      databaseConnected = true;
      databaseMessage = "Supabase PostgreSQL database responded normally.";
    }
  } catch (err) {
    databaseMessage = err instanceof Error ? err.message : "Database check failed.";
  }
  try {
    const { data: buckets, error } = await client.storage.listBuckets();
    if (error) {
      bucketMessage = `Could not list storage buckets: ${error.message}`;
    } else {
      const found = (buckets || []).find((b) => b.name === bucket || b.id === bucket);
      if (found) {
        bucketAvailable = true;
        bucketMessage = `Bucket "${bucket}" is ready (${found.public ? "public" : "private"}).`;
      } else {
        bucketMessage = `Bucket "${bucket}" not found. Create it via Supabase Dashboard or run supabase/migrations/20261222_supabase_storage_games.sql.`;
      }
    }
  } catch (err) {
    bucketMessage = err instanceof Error ? err.message : "Bucket check failed.";
  }
  if (bucketAvailable) {
    const probePath = `_diagnostics/probe-${crypto2.randomUUID()}.txt`;
    const probeContent = `vexplay-storage-probe:${checkedAt}`;
    try {
      const { error: upErr } = await client.storage.from(bucket).upload(probePath, Buffer.from(probeContent, "utf8"), {
        contentType: "text/plain; charset=utf-8",
        upsert: true
      });
      if (upErr) {
        uploadTestMessage = `Upload test failed: ${upErr.message}`;
        downloadTestMessage = "Skipped \u2014 upload probe failed.";
      } else {
        uploadTestPassed = true;
        uploadTestMessage = "Successfully uploaded test object to Supabase Storage.";
        const { data: dlData, error: dlErr } = await client.storage.from(bucket).download(probePath);
        if (dlErr || !dlData) {
          downloadTestMessage = `Download test failed: ${dlErr?.message || "Empty response"}`;
        } else {
          const text = await dlData.text();
          if (text === probeContent) {
            downloadTestPassed = true;
            downloadTestMessage = "Successfully downloaded and verified test object.";
          } else {
            downloadTestMessage = "Downloaded test object content did not match.";
          }
        }
        await client.storage.from(bucket).remove([probePath]).catch(() => {
        });
      }
    } catch (err) {
      uploadTestMessage = err instanceof Error ? err.message : "Upload probe failed.";
      downloadTestMessage = "Skipped due to probe error.";
    }
  } else {
    uploadTestMessage = "Skipped \u2014 bucket unavailable.";
    downloadTestMessage = "Skipped \u2014 bucket unavailable.";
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
    recentErrors
  };
}
var StorageNotConfiguredError, MIME_BY_EXT, cachedClient, cachedClientKey;
var init_supabase_storage = __esm({
  "server/services/supabase-storage.ts"() {
    init_config();
    StorageNotConfiguredError = class extends Error {
      constructor(message = "Supabase Storage is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_GAMES_BUCKET in your server environment.") {
        super(message);
        this.statusCode = 503;
        this.name = "StorageNotConfiguredError";
      }
    };
    MIME_BY_EXT = {
      ".html": "text/html; charset=utf-8",
      ".htm": "text/html; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".mjs": "application/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".wasm": "application/wasm",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".webp": "image/webp",
      ".svg": "image/svg+xml",
      ".ico": "image/x-icon",
      ".mp3": "audio/mpeg",
      ".ogg": "audio/ogg",
      ".wav": "audio/wav",
      ".m4a": "audio/mp4",
      ".mp4": "video/mp4",
      ".webm": "video/webm",
      ".woff": "font/woff",
      ".woff2": "font/woff2",
      ".ttf": "font/ttf",
      ".otf": "font/otf",
      ".xml": "application/xml; charset=utf-8",
      ".txt": "text/plain; charset=utf-8",
      ".atlas": "text/plain; charset=utf-8",
      ".bin": "application/octet-stream",
      ".data": "application/octet-stream",
      ".pck": "application/octet-stream",
      ".unityweb": "application/octet-stream",
      ".br": "application/octet-stream",
      ".gz": "application/gzip",
      ".glb": "model/gltf-binary",
      ".gltf": "model/gltf+json"
    };
    cachedClient = null;
    cachedClientKey = "";
  }
});

// server/mount-vexplay.ts
init_config();
import express from "express";

// server/db/store.ts
init_config();
import crypto3 from "crypto";
import { createClient as createClient2 } from "@supabase/supabase-js";

// server/db/seed-data.ts
var nowIso = () => (/* @__PURE__ */ new Date()).toISOString();
var daysAgoIso = (days) => new Date(Date.now() - days * 864e5).toISOString();
var SEED_CATEGORIES = [
  {
    id: "cat-action",
    name: "Action",
    slug: "action",
    description: "Fast-paced reflexes, rooftop chases, and tactical combat.",
    icon: "Zap",
    sort_order: 1,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-adventure",
    name: "Adventure",
    slug: "adventure",
    description: "Atmospheric exploration, lost temples, and storied journeys.",
    icon: "Compass",
    sort_order: 2,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-arcade",
    name: "Arcade",
    slug: "arcade",
    description: "Instant-play score chasers and refined cabinet classics.",
    icon: "Gamepad2",
    sort_order: 3,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-puzzle",
    name: "Puzzle",
    slug: "puzzle",
    description: "Optical beams, spatial grids, and crisp logic challenges.",
    icon: "Puzzle",
    sort_order: 4,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-racing",
    name: "Racing",
    slug: "racing",
    description: "High-speed drift circuits, canyon rings, and time trials.",
    icon: "Gauge",
    sort_order: 5,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-sports",
    name: "Sports",
    slug: "sports",
    description: "Competitive court rallies, target precision, and leagues.",
    icon: "Trophy",
    sort_order: 6,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-strategy",
    name: "Strategy",
    slug: "strategy",
    description: "Coastal citadels, resource planning, and turn-based tactics.",
    icon: "Castle",
    sort_order: 7,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-simulation",
    name: "Simulation",
    slug: "simulation",
    description: "Physics sandboxes, transit systems, and crafting loops.",
    icon: "Sliders",
    sort_order: 8,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-platformer",
    name: "Platformer",
    slug: "platformer",
    description: "Precision jumps, momentum runs, and handcrafted stages.",
    icon: "Layers",
    sort_order: 9,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-multiplayer",
    name: "Multiplayer",
    slug: "multiplayer",
    description: "Shared arenas and head-to-head browser matches.",
    icon: "Users",
    sort_order: 10,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-casual",
    name: "Casual",
    slug: "casual",
    description: "Relaxing sessions built for quick five-minute breaks.",
    icon: "Coffee",
    sort_order: 11,
    is_active: true,
    created_at: daysAgoIso(30)
  },
  {
    id: "cat-educational",
    name: "Educational",
    slug: "educational",
    description: "Interactive puzzles focused on logic, numbers, and science.",
    icon: "BookOpen",
    sort_order: 12,
    is_active: true,
    created_at: daysAgoIso(30)
  }
];
var SEED_PROVIDERS = [
  {
    provider: "gamearter",
    display_name: "GameArter Catalog API",
    is_enabled: true,
    auto_approve: false,
    sync_interval_minutes: 360,
    last_synced_at: null,
    last_status: "idle",
    last_error: null,
    config: {
      baseUrl: "https://www.gamearter.com/api/v1/catalog",
      pageSize: 20
    },
    updated_at: nowIso(),
    endpoint_summary: "GET https://www.gamearter.com/api/v1/catalog/games",
    permission_basis: "Open publisher distribution API (iframe embed)"
  },
  {
    provider: "gamepix",
    display_name: "GamePix Catalog Feed",
    is_enabled: true,
    auto_approve: false,
    sync_interval_minutes: 360,
    last_synced_at: null,
    last_status: "idle",
    last_error: null,
    config: {
      feedUrl: "https://feeds.gamepix.com/v2/json",
      pageSize: 24
    },
    updated_at: nowIso(),
    endpoint_summary: "GET https://feeds.gamepix.com/v2/json",
    permission_basis: "Official publisher JSON feed (iframe embed)"
  },
  {
    provider: "developer_submission",
    display_name: "Independent Developers",
    is_enabled: true,
    auto_approve: false,
    sync_interval_minutes: 0,
    last_synced_at: null,
    last_status: "active",
    last_error: null,
    config: {
      requiresReview: true
    },
    updated_at: nowIso(),
    endpoint_summary: "Public submission portal (/submit)",
    permission_basis: "Explicit developer rights confirmation + admin review"
  }
];
var SEED_GAMES = [
  {
    id: "gm-solaris-drift",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-solaris-drift",
    title: "Solaris Drift",
    slug: "solaris-drift",
    description: "Pilot an anti-gravity canyon racer through weathered concrete ring gates. Weave cleanly between thermal barriers, thread amber boost gates, and chase a spotless distance record.",
    controls: "Arrow Left / Right or A / D to steer. Tap left or right side on touch screens. Press Space to restart.",
    thumbnail_url: "/src/assets/images/hero_showcase_arena_1797994273127.jpg",
    embed_url: "/play/solaris-drift",
    category_id: "cat-racing",
    tags: ["racing", "endless", "canyon", "reflex", "keyboard"],
    provider: "vexplay_originals",
    developer_name: "VEXPLAY Lab",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: true,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(2),
    updated_at: daysAgoIso(1),
    last_checked_at: nowIso()
  },
  {
    id: "gm-prism-forge",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-prism-forge",
    title: "Prism Forge",
    slug: "prism-forge",
    description: "Rotate brushed brass optical mirrors mounted across matte obsidian tiles to guide a single amber light beam into every carved receiver. Crafted for calm, deliberate problem solving.",
    controls: "Click or tap any brass mirror tile to rotate it 45 degrees and redirect the beam toward the target.",
    thumbnail_url: "/src/assets/images/game_puzzle_prism_1797994274991.jpg",
    embed_url: "/play/prism-forge",
    category_id: "cat-puzzle",
    tags: ["puzzle", "logic", "optics", "minimalist", "relaxing"],
    provider: "vexplay_originals",
    developer_name: "Monolith Works",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: true,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(4),
    updated_at: daysAgoIso(2),
    last_checked_at: nowIso()
  },
  {
    id: "gm-rooftop-relay",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-rooftop-relay",
    title: "Rooftop Relay",
    slug: "rooftop-relay",
    description: "Dash across rain-slicked brutalist rooftops at twilight, clearing sodium-lit gaps and signal relays while keeping your courier sprint unbroken. Precision jumps reward clean rhythm.",
    controls: "Space, Arrow Up, W, or click/tap to jump. Hold briefly for extra airtime. Double-tap for quick recovery.",
    thumbnail_url: "/src/assets/images/game_action_rooftop_1797994272846.jpg",
    embed_url: "/play/rooftop-relay",
    category_id: "cat-action",
    tags: ["action", "runner", "parkour", "twilight", "reflex"],
    provider: "vexplay_originals",
    developer_name: "Kestrel Interactive",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: true,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(5),
    updated_at: daysAgoIso(3),
    last_checked_at: nowIso()
  },
  {
    id: "gm-lantern-aqueduct",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-lantern-aqueduct",
    title: "Lantern Aqueduct",
    slug: "lantern-aqueduct",
    description: "Guide a lone explorer across mist-wrapped stone aqueducts above flooded temple ruins. Gather ancient brass shards before the morning mist recedes across the sunken valley.",
    controls: "Arrow keys or WASD to move along the stone path. Avoid crumbling voids and collect every amber relic.",
    thumbnail_url: "/src/assets/images/game_adventure_ruins_1797994274890.jpg",
    embed_url: "/play/lantern-aqueduct",
    category_id: "cat-adventure",
    tags: ["adventure", "exploration", "ruins", "atmospheric"],
    provider: "vexplay_originals",
    developer_name: "Northline Studio",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: true,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(6),
    updated_at: daysAgoIso(3),
    last_checked_at: nowIso()
  },
  {
    id: "gm-iron-fjord",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-iron-fjord",
    title: "Iron Fjord",
    slug: "iron-fjord",
    description: "Defend a miniature northern harbor overlooking dark slate cliffs. Place watchtowers and timber docks along coastal tiles to intercept approaching raider waves.",
    controls: "Click coastal hex tiles to deploy watchtowers using earned timber. Start the next fleet wave when ready.",
    thumbnail_url: "/src/assets/images/game_strategy_fjord_1797994274875.jpg",
    embed_url: "/play/iron-fjord",
    category_id: "cat-strategy",
    tags: ["strategy", "defense", "tactics", "diorama"],
    provider: "vexplay_originals",
    developer_name: "Skagerrak Games",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: false,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(7),
    updated_at: daysAgoIso(4),
    last_checked_at: nowIso()
  },
  {
    id: "gm-orbital-pong",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-orbital-pong",
    title: "Orbital Deflect",
    slug: "orbital-pong",
    description: "Keep a kinetic amber orb ricocheting inside a brushed charcoal circular ring. Rotate your ivory deflector smoothly around the rim as each rebound accelerates the pace.",
    controls: "Move mouse or touch to rotate the curved shield around the circular arena. Arrow Left / Right also work.",
    thumbnail_url: "/src/assets/images/game_arcade_orbital_1797994275878.jpg",
    embed_url: "/play/orbital-pong",
    category_id: "cat-arcade",
    tags: ["arcade", "minimalist", "reflex", "score-chaser"],
    provider: "vexplay_originals",
    developer_name: "VEXPLAY Lab",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: true,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(1),
    updated_at: daysAgoIso(1),
    last_checked_at: nowIso()
  },
  // Additional rich catalog entries using custom geometric SVG covers on the client (zero broken images!)
  {
    id: "gm-harbor-dash",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-harbor-dash",
    title: "Harbor Match",
    slug: "harbor-dash",
    description: "Clear color-coded shipping containers in a crisp dockyard grid. Chain adjacent matching stacks to score dock multipliers before the tide timer concludes.",
    controls: "Click or tap matching pairs of adjacent cells to clear lanes and build streak multipliers.",
    thumbnail_url: "",
    embed_url: "/play/harbor-dash",
    category_id: "cat-casual",
    tags: ["casual", "grid", "quick-play", "relaxing"],
    provider: "vexplay_originals",
    developer_name: "Pier Seven",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: false,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(3),
    updated_at: daysAgoIso(2),
    last_checked_at: nowIso()
  },
  {
    id: "gm-skyline-hop",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-skyline-hop",
    title: "Skyline Ascent",
    slug: "skyline-ascent",
    description: "Scale vertical steel ledges above the clouds with spring-loaded platforms and wind drafts. Keep moving upward as the camera climbs past the city haze.",
    controls: "Arrow Left / Right or A / D to steer horizontally. Move mouse or touch sides on mobile.",
    thumbnail_url: "",
    embed_url: "/play/skyline-ascent",
    category_id: "cat-platformer",
    tags: ["platformer", "vertical", "arcade", "precision"],
    provider: "vexplay_originals",
    developer_name: "Draftline Co.",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: false,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(2),
    updated_at: daysAgoIso(1),
    last_checked_at: nowIso()
  },
  {
    id: "gm-vector-court",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-vector-court",
    title: "Vector Court",
    slug: "vector-court",
    description: "Duel an adaptive AI opponent in a clean architectural rally court. Angle every volley sharply off the top and bottom walls to break the defender line.",
    controls: "Move mouse up/down or use W/S and Arrow Up/Down keys to position your racket.",
    thumbnail_url: "",
    embed_url: "/play/vector-court",
    category_id: "cat-sports",
    tags: ["sports", "rally", "duel", "classic"],
    provider: "vexplay_originals",
    developer_name: "Courtline Games",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: false,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(8),
    updated_at: daysAgoIso(5),
    last_checked_at: nowIso()
  },
  {
    id: "gm-signal-switch",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-signal-switch",
    title: "Signal Switch",
    slug: "signal-switch",
    description: "Balance live rail junctions across a busy regional terminal simulator. Route express and freight trains smoothly before yard congestion stops the line.",
    controls: "Click highlighted switch tracks to flip direction and keep matching trains moving into open bays.",
    thumbnail_url: "",
    embed_url: "/play/signal-switch",
    category_id: "cat-simulation",
    tags: ["simulation", "trains", "routing", "management"],
    provider: "vexplay_originals",
    developer_name: "Ironworks Lab",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: false,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(9),
    updated_at: daysAgoIso(6),
    last_checked_at: nowIso()
  },
  {
    id: "gm-cipher-sum",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-cipher-sum",
    title: "Cipher Sum",
    slug: "cipher-sum",
    description: "Sharpen mental arithmetic inside a focused 60-second sprint. Select number combinations that equal the target cipher to build streak multipliers.",
    controls: "Click or tap tiles so their sum matches the displayed target number.",
    thumbnail_url: "",
    embed_url: "/play/cipher-sum",
    category_id: "cat-educational",
    tags: ["educational", "math", "logic", "brain-training"],
    provider: "vexplay_originals",
    developer_name: "Chalk & Slate",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: false,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(10),
    updated_at: daysAgoIso(7),
    last_checked_at: nowIso()
  },
  {
    id: "gm-duel-hex",
    provider_id: "vexplay_originals",
    provider_game_id: "vp-duel-hex",
    title: "Duel Hex",
    slug: "duel-hex",
    description: "Take turns capturing territories across a compact local-versus arena grid. Outflank rival beacons in hot-seat play or practice against the tactical bot.",
    controls: "Click adjacent cells to claim territory. Alternate turns in local two-player mode or play solo.",
    thumbnail_url: "",
    embed_url: "/play/duel-hex",
    category_id: "cat-multiplayer",
    tags: ["multiplayer", "turn-based", "local-coop", "board"],
    provider: "vexplay_originals",
    developer_name: "Tabletop Six",
    distribution_permission: "internal_preview",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts",
    is_approved: true,
    is_active: true,
    is_featured: false,
    is_available: true,
    source_url: null,
    page_views: 0,
    play_clicks: 0,
    game_launches: 0,
    created_at: daysAgoIso(11),
    updated_at: daysAgoIso(8),
    last_checked_at: nowIso()
  }
];

// server/db/store.ts
init_supabase_storage();
var todayKey = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
var LocalPreviewStore = class {
  constructor() {
    this.mode = "local_preview";
    this.categories = SEED_CATEGORIES.map((c) => ({ ...c }));
    this.games = SEED_GAMES.map((g) => ({ ...g, tags: [...g.tags], platforms: { ...g.platforms } }));
    this.submissions = [];
    this.importLogs = [];
    this.providers = SEED_PROVIDERS.map((p) => ({ ...p, config: { ...p.config } }));
    this.analyticsDaily = /* @__PURE__ */ new Map();
    this.auditLogs = [];
    this.settings = /* @__PURE__ */ new Map();
    this.gameVersions = [];
    this.uploadJobs = [];
  }
  enrichGame(g) {
    const category = this.categories.find((c) => c.id === g.category_id) || null;
    return { ...g, category, tags: [...g.tags], platforms: { ...g.platforms } };
  }
  getCategoryCounts() {
    const counts = /* @__PURE__ */ new Map();
    for (const g of this.games) {
      if (g.is_approved && g.is_active && g.is_available && g.category_id) {
        counts.set(g.category_id, (counts.get(g.category_id) || 0) + 1);
      }
    }
    return counts;
  }
  async listCategories(includeCounts = true) {
    const counts = includeCounts ? this.getCategoryCounts() : /* @__PURE__ */ new Map();
    return this.categories.filter((c) => c.is_active).sort((a, b) => a.sort_order - b.sort_order).map((c) => ({ ...c, game_count: counts.get(c.id) || 0 }));
  }
  async getCategoryBySlug(slug) {
    const found = this.categories.find((c) => c.slug === slug);
    return found ? { ...found } : null;
  }
  async getCategoryById(id) {
    const found = this.categories.find((c) => c.id === id);
    return found ? { ...found } : null;
  }
  async queryGames(options) {
    const page = Math.max(1, Number(options.page || 1));
    const limit = Math.min(48, Math.max(1, Number(options.limit || 12)));
    const q = (options.q || "").trim().toLowerCase();
    const categorySlug = (options.category || "").trim().toLowerCase();
    const tag = (options.tag || "").trim().toLowerCase();
    const provider = (options.provider || "").trim().toLowerCase();
    let list = this.games.map((g) => this.enrichGame(g));
    if (!options.includeUnapproved) {
      list = list.filter((g) => g.is_approved && g.is_active && g.is_available);
    } else if (options.statusFilter && options.statusFilter !== "all") {
      if (options.statusFilter === "approved") list = list.filter((g) => g.is_approved && g.is_active);
      if (options.statusFilter === "pending") list = list.filter((g) => !g.is_approved);
      if (options.statusFilter === "disabled") list = list.filter((g) => !g.is_active || !g.is_available);
      if (options.statusFilter === "featured") list = list.filter((g) => g.is_featured);
    }
    if (options.featured) {
      list = list.filter((g) => g.is_featured);
    }
    if (categorySlug && categorySlug !== "all") {
      list = list.filter((g) => g.category?.slug === categorySlug);
    }
    if (tag) {
      list = list.filter((g) => g.tags.some((t) => t.toLowerCase() === tag));
    }
    if (provider && provider !== "all") {
      list = list.filter((g) => g.provider.toLowerCase() === provider);
    }
    if (q) {
      list = list.filter(
        (g) => g.title.toLowerCase().includes(q) || g.description.toLowerCase().includes(q) || g.developer_name.toLowerCase().includes(q) || g.category?.name.toLowerCase().includes(q) || g.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    const sort = options.sort || "recent";
    list.sort((a, b) => {
      if (sort === "alpha") return a.title.localeCompare(b.title);
      if (sort === "popular") {
        const scoreA = a.game_launches * 3 + a.play_clicks * 2 + a.page_views;
        const scoreB = b.game_launches * 3 + b.play_clicks * 2 + b.page_views;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return b.created_at.localeCompare(a.created_at);
      }
      if (sort === "featured") {
        if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
        return b.created_at.localeCompare(a.created_at);
      }
      return b.created_at.localeCompare(a.created_at);
    });
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    return {
      items: list.slice(start, start + limit),
      total,
      page: safePage,
      limit,
      totalPages
    };
  }
  async getGameBySlug(slug, includeUnapproved = false) {
    const found = this.games.find((g) => g.slug === slug);
    if (!found) return null;
    if (!includeUnapproved && (!found.is_approved || !found.is_active || !found.is_available)) return null;
    return this.enrichGame(found);
  }
  async getGameById(id) {
    const found = this.games.find((g) => g.id === id);
    return found ? this.enrichGame(found) : null;
  }
  async getRelatedGames(game, limit = 4) {
    const candidates = this.games.filter((g) => g.id !== game.id && g.is_approved && g.is_active && g.is_available).map((g) => {
      let score = 0;
      if (g.category_id && g.category_id === game.category_id) score += 5;
      for (const tag of g.tags) {
        if (game.tags.includes(tag)) score += 2;
      }
      return { game: g, score };
    }).sort((a, b) => b.score - a.score || b.game.created_at.localeCompare(a.game.created_at));
    return candidates.slice(0, limit).map((c) => this.enrichGame(c.game));
  }
  async upsertGameByProvider(payload) {
    const existingIdx = this.games.findIndex(
      (g) => g.provider === payload.provider && g.provider_game_id === payload.provider_game_id
    );
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (existingIdx >= 0) {
      const existing = this.games[existingIdx];
      const changed = existing.title !== payload.title || existing.description !== payload.description || existing.thumbnail_url !== payload.thumbnail_url || existing.embed_url !== payload.embed_url || existing.category_id !== payload.category_id || existing.developer_name !== payload.developer_name || existing.is_available !== payload.is_available;
      const updated = {
        ...existing,
        title: payload.title,
        description: payload.description,
        controls: payload.controls || existing.controls,
        thumbnail_url: payload.thumbnail_url || existing.thumbnail_url,
        embed_url: payload.embed_url,
        category_id: payload.category_id ?? existing.category_id,
        tags: payload.tags.length > 0 ? payload.tags : existing.tags,
        developer_name: payload.developer_name,
        distribution_permission: payload.distribution_permission,
        platforms: payload.platforms,
        source_url: payload.source_url ?? existing.source_url,
        is_available: payload.is_available,
        last_checked_at: now,
        updated_at: changed ? now : existing.updated_at
      };
      this.games[existingIdx] = updated;
      return { game: this.enrichGame(updated), action: changed ? "updated" : "unchanged" };
    }
    let slug = payload.slug;
    let suffix = 2;
    while (this.games.some((g) => g.slug === slug)) {
      slug = `${payload.slug}-${suffix++}`;
    }
    const created = {
      ...payload,
      slug,
      id: `gm-${crypto3.randomUUID().slice(0, 8)}`,
      page_views: 0,
      play_clicks: 0,
      game_launches: 0,
      created_at: now,
      updated_at: now,
      last_checked_at: now
    };
    this.games.unshift(created);
    return { game: this.enrichGame(created), action: "added" };
  }
  async updateGame(id, patch) {
    const idx = this.games.findIndex((g) => g.id === id);
    if (idx < 0) return null;
    const current = this.games[idx];
    const updated = {
      ...current,
      ...patch,
      id: current.id,
      provider: current.provider,
      provider_game_id: current.provider_game_id,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.games[idx] = updated;
    return this.enrichGame(updated);
  }
  async deleteGame(id) {
    const before = this.games.length;
    this.games = this.games.filter((g) => g.id !== id);
    return this.games.length < before;
  }
  async markMissingProviderGamesUnavailable(provider, seenProviderGameIds) {
    let count = 0;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    for (const g of this.games) {
      if (g.provider === provider && !seenProviderGameIds.has(g.provider_game_id) && g.is_available) {
        g.is_available = false;
        g.last_checked_at = now;
        g.updated_at = now;
        count++;
      }
    }
    return count;
  }
  async createSubmission(sub) {
    const code = `VP-${crypto3.randomBytes(4).toString("hex").toUpperCase()}`;
    const cat = this.categories.find((c) => c.id === sub.category_id);
    const created = {
      ...sub,
      id: `sub-${crypto3.randomUUID().slice(0, 8)}`,
      tracking_code: code,
      category_name: cat?.name,
      status: "pending",
      review_notes: null,
      published_game_id: null,
      submitted_at: (/* @__PURE__ */ new Date()).toISOString(),
      reviewed_at: null
    };
    this.submissions.unshift(created);
    return { ...created };
  }
  async listSubmissions(status) {
    const list = status && status !== "all" ? this.submissions.filter((s) => s.status === status) : this.submissions;
    return list.map((s) => ({ ...s }));
  }
  async getSubmissionById(id) {
    const found = this.submissions.find((s) => s.id === id);
    return found ? { ...found } : null;
  }
  async getSubmissionByTrackingCode(code) {
    const normalized = code.trim().toUpperCase();
    const found = this.submissions.find((s) => s.tracking_code.toUpperCase() === normalized);
    return found ? { ...found } : null;
  }
  async updateSubmission(id, patch) {
    const idx = this.submissions.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    this.submissions[idx] = { ...this.submissions[idx], ...patch, id };
    return { ...this.submissions[idx] };
  }
  async listProviders() {
    return this.providers.map((p) => {
      const game_count = this.games.filter((g) => g.provider === p.provider).length;
      return {
        ...p,
        config: { ...p.config },
        game_count,
        credentials_configured: true
      };
    });
  }
  async getProvider(provider) {
    const found = this.providers.find((p) => p.provider === provider);
    if (!found) return null;
    return {
      ...found,
      config: { ...found.config },
      game_count: this.games.filter((g) => g.provider === provider).length
    };
  }
  async updateProvider(provider, patch) {
    const idx = this.providers.findIndex((p) => p.provider === provider);
    if (idx < 0) return null;
    this.providers[idx] = {
      ...this.providers[idx],
      ...patch,
      provider,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    return { ...this.providers[idx] };
  }
  async createImportLog(log) {
    const created = {
      ...log,
      id: `imp-${crypto3.randomUUID().slice(0, 8)}`
    };
    this.importLogs.unshift(created);
    return { ...created };
  }
  async updateImportLog(id, patch) {
    const idx = this.importLogs.findIndex((l) => l.id === id);
    if (idx < 0) return null;
    this.importLogs[idx] = { ...this.importLogs[idx], ...patch, id };
    return { ...this.importLogs[idx] };
  }
  async listImportLogs(limit = 30) {
    return this.importLogs.slice(0, limit).map((l) => ({ ...l, errors: [...l.errors] }));
  }
  async recordAnalyticsEvent(gameId, categoryId, eventType) {
    const game = this.games.find((g) => g.id === gameId);
    if (!game) return;
    if (eventType === "page_view") game.page_views++;
    if (eventType === "play_click") game.play_clicks++;
    if (eventType === "game_launch") game.game_launches++;
    const key = `${gameId}:${todayKey()}`;
    const existing = this.analyticsDaily.get(key) || {
      game_id: gameId,
      category_id: categoryId,
      event_date: todayKey(),
      page_views: 0,
      play_clicks: 0,
      game_launches: 0
    };
    if (eventType === "page_view") existing.page_views++;
    if (eventType === "play_click") existing.play_clicks++;
    if (eventType === "game_launch") existing.game_launches++;
    this.analyticsDaily.set(key, existing);
  }
  async getAnalyticsSummary() {
    let totalViews = 0;
    let totalPlayClicks = 0;
    let totalLaunches = 0;
    const catStats = /* @__PURE__ */ new Map();
    for (const c of this.categories) {
      catStats.set(c.id, { views: 0, clicks: 0, launches: 0, count: 0 });
    }
    for (const g of this.games) {
      totalViews += g.page_views;
      totalPlayClicks += g.play_clicks;
      totalLaunches += g.game_launches;
      if (g.category_id && catStats.has(g.category_id)) {
        const entry = catStats.get(g.category_id);
        entry.views += g.page_views;
        entry.clicks += g.play_clicks;
        entry.launches += g.game_launches;
        if (g.is_approved && g.is_active && g.is_available) entry.count++;
      }
    }
    const topGames = [...this.games].sort(
      (a, b) => b.game_launches * 3 + b.play_clicks * 2 + b.page_views - (a.game_launches * 3 + a.play_clicks * 2 + a.page_views)
    ).slice(0, 8).map((g) => ({
      id: g.id,
      title: g.title,
      slug: g.slug,
      categoryName: this.categories.find((c) => c.id === g.category_id)?.name || "Uncategorized",
      page_views: g.page_views,
      play_clicks: g.play_clicks,
      game_launches: g.game_launches
    }));
    const topCategories = this.categories.map((c) => {
      const stats = catStats.get(c.id) || { views: 0, clicks: 0, launches: 0, count: 0 };
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        page_views: stats.views,
        play_clicks: stats.clicks,
        game_launches: stats.launches,
        game_count: stats.count
      };
    }).sort((a, b) => b.page_views + b.game_launches - (a.page_views + a.game_launches) || b.game_count - a.game_count);
    const byDate = /* @__PURE__ */ new Map();
    for (const row of this.analyticsDaily.values()) {
      const current = byDate.get(row.event_date) || { page_views: 0, play_clicks: 0, game_launches: 0 };
      current.page_views += row.page_views;
      current.play_clicks += row.play_clicks;
      current.game_launches += row.game_launches;
      byDate.set(row.event_date, current);
    }
    const dailySeries = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, stats]) => ({ date, ...stats }));
    return {
      totalViews,
      totalPlayClicks,
      totalLaunches,
      topGames,
      topCategories,
      dailySeries
    };
  }
  async addAuditLog(entry) {
    this.auditLogs.unshift({
      ...entry,
      id: `aud-${crypto3.randomUUID().slice(0, 8)}`,
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    if (this.auditLogs.length > 200) {
      this.auditLogs.length = 200;
    }
  }
  async listAuditLogs(limit = 50) {
    return this.auditLogs.slice(0, limit).map((a) => ({ ...a, details: { ...a.details } }));
  }
  async getSetting(key) {
    return this.settings.has(key) ? this.settings.get(key) : null;
  }
  async setSetting(key, value) {
    this.settings.set(key, value);
  }
  async getOverviewCounts() {
    return {
      totalGames: this.games.length,
      approvedGames: this.games.filter((g) => g.is_approved && g.is_active && g.is_available).length,
      pendingGames: this.games.filter((g) => !g.is_approved).length,
      disabledGames: this.games.filter((g) => !g.is_active || !g.is_available).length,
      featuredGames: this.games.filter((g) => g.is_featured && g.is_approved && g.is_active).length,
      pendingSubmissions: this.submissions.filter((s) => s.status === "pending").length,
      activeProviders: this.providers.filter((p) => p.is_enabled).length,
      recentImportFailures: this.importLogs.filter((l) => l.status === "failed").length
    };
  }
  async listGameVersions(gameId) {
    return this.gameVersions.filter((v) => v.game_id === gameId).sort((a, b) => b.version_number - a.version_number).map((v) => ({
      ...v,
      playback_url: buildGameHostUrl(v.game_id, v.id, v.entry_file)
    }));
  }
  async getGameVersionById(versionId) {
    const found = this.gameVersions.find((v) => v.id === versionId);
    return found ? { ...found, playback_url: buildGameHostUrl(found.game_id, found.id, found.entry_file) } : null;
  }
  async createGameVersion(version) {
    const created = {
      ...version,
      id: version.id || crypto3.randomUUID(),
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.gameVersions.unshift(created);
    return {
      ...created,
      playback_url: buildGameHostUrl(created.game_id, created.id, created.entry_file)
    };
  }
  async deleteGameVersion(gameId, versionId) {
    const before = this.gameVersions.length;
    this.gameVersions = this.gameVersions.filter(
      (v) => !(v.game_id === gameId && v.id === versionId)
    );
    return this.gameVersions.length < before;
  }
  async createUploadJob(job) {
    const game = job.game_id ? this.games.find((g) => g.id === job.game_id) : null;
    const created = {
      ...job,
      id: `job-${crypto3.randomUUID().slice(0, 8)}`,
      game_title: game?.title,
      created_at: (/* @__PURE__ */ new Date()).toISOString(),
      completed_at: null
    };
    this.uploadJobs.unshift(created);
    return { ...created };
  }
  async updateUploadJob(id, patch) {
    const idx = this.uploadJobs.findIndex((j) => j.id === id);
    if (idx < 0) return null;
    this.uploadJobs[idx] = { ...this.uploadJobs[idx], ...patch, id };
    const game = this.uploadJobs[idx].game_id ? this.games.find((g) => g.id === this.uploadJobs[idx].game_id) : null;
    return { ...this.uploadJobs[idx], game_title: game?.title || this.uploadJobs[idx].game_title };
  }
  async getUploadJob(id) {
    const found = this.uploadJobs.find((j) => j.id === id);
    if (!found) return null;
    const game = found.game_id ? this.games.find((g) => g.id === found.game_id) : null;
    return { ...found, game_title: game?.title || found.game_title };
  }
  async listUploadJobs(limit = 40) {
    return this.uploadJobs.slice(0, limit).map((j) => {
      const game = j.game_id ? this.games.find((g) => g.id === j.game_id) : null;
      return { ...j, game_title: game?.title || j.game_title };
    });
  }
  async getStorageOverview() {
    const hostedGames = this.games.filter((g) => Boolean(g.storage_prefix) || g.provider === "supabase_hosted");
    const totalStoredFiles = this.gameVersions.reduce((acc, v) => acc + v.total_files, 0);
    const totalStorageBytes = this.gameVersions.reduce((acc, v) => acc + v.extracted_size, 0);
    return {
      supabaseConfigured: isSupabaseStorageConfigured(),
      bucketName: appConfig.supabaseGamesBucket,
      gamesHostOrigin: appConfig.gamesHostOrigin || "/game-host",
      totalHostedGames: hostedGames.length,
      totalStoredFiles,
      totalStorageBytes,
      totalVersions: this.gameVersions.length,
      failedUploads: this.uploadJobs.filter((j) => j.status === "failed").length,
      activeJobs: this.uploadJobs.filter(
        (j) => ["queued", "validating", "extracting", "uploading"].includes(j.status)
      ).length,
      limits: {
        maxZipBytes: appConfig.uploadMaxZipBytes,
        maxExtractedBytes: appConfig.uploadMaxExtractedBytes,
        maxFiles: appConfig.uploadMaxFiles,
        maxConcurrency: appConfig.uploadMaxConcurrency
      }
    };
  }
};
var SupabaseStore = class {
  constructor(url, serviceRoleKey) {
    this.mode = "supabase";
    this.client = createClient2(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
  }
  async getAnalyticsTotalsMap(gameIds) {
    const map = /* @__PURE__ */ new Map();
    if (gameIds.length === 0) return map;
    const { data } = await this.client.from("game_analytics_daily").select("game_id, page_views, play_clicks, game_launches").in("game_id", gameIds);
    for (const row of data || []) {
      const cur = map.get(row.game_id) || { views: 0, clicks: 0, launches: 0 };
      cur.views += Number(row.page_views || 0);
      cur.clicks += Number(row.play_clicks || 0);
      cur.launches += Number(row.game_launches || 0);
      map.set(row.game_id, cur);
    }
    return map;
  }
  async hydrateGames(rows) {
    if (rows.length === 0) return [];
    const gameIds = rows.map((r) => String(r.id));
    const [{ data: tagRows }, totalsMap] = await Promise.all([
      this.client.from("game_tags").select("game_id, tag").in("game_id", gameIds),
      this.getAnalyticsTotalsMap(gameIds)
    ]);
    const tagsByGame = /* @__PURE__ */ new Map();
    for (const t of tagRows || []) {
      const arr = tagsByGame.get(t.game_id) || [];
      arr.push(t.tag);
      tagsByGame.set(t.game_id, arr);
    }
    return rows.map((r) => {
      const id = String(r.id);
      const totals = totalsMap.get(id) || { views: 0, clicks: 0, launches: 0 };
      return {
        id,
        provider_id: String(r.provider_id || r.provider),
        provider_game_id: String(r.provider_game_id),
        title: String(r.title),
        slug: String(r.slug),
        description: String(r.description || ""),
        controls: String(r.controls || ""),
        thumbnail_url: String(r.thumbnail_url || ""),
        embed_url: String(r.embed_url),
        category_id: r.category_id || null,
        category: r.category || null,
        tags: tagsByGame.get(id) || [],
        provider: String(r.provider),
        developer_name: String(r.developer_name || "Independent Studio"),
        distribution_permission: r.distribution_permission,
        platforms: r.platforms || { desktop: true, mobile: true },
        allow_fullscreen: Boolean(r.allow_fullscreen ?? true),
        sandbox_policy: String(r.sandbox_policy || "allow-scripts"),
        is_approved: Boolean(r.is_approved),
        is_active: Boolean(r.is_active),
        is_featured: Boolean(r.is_featured),
        is_available: Boolean(r.is_available ?? true),
        status: r.status || (r.is_approved ? "approved" : "pending"),
        storage_prefix: r.storage_prefix || null,
        entry_file: r.entry_file || "index.html",
        current_version_id: r.current_version_id || null,
        current_version: Number(r.current_version || 0),
        source_url: r.source_url || null,
        page_views: totals.views,
        play_clicks: totals.clicks,
        game_launches: totals.launches,
        created_at: String(r.created_at),
        updated_at: String(r.updated_at),
        last_checked_at: String(r.last_checked_at || r.updated_at)
      };
    });
  }
  async listCategories(includeCounts = true) {
    const { data, error } = await this.client.from("categories").select("*").eq("is_active", true).order("sort_order", { ascending: true });
    if (error) throw new Error("Failed to load categories", { cause: error });
    const cats = data || [];
    if (!includeCounts) return cats;
    const { data: gameRows } = await this.client.from("games").select("category_id").eq("is_approved", true).eq("is_active", true).eq("is_available", true);
    const counts = /* @__PURE__ */ new Map();
    for (const g of gameRows || []) {
      if (g.category_id) counts.set(g.category_id, (counts.get(g.category_id) || 0) + 1);
    }
    return cats.map((c) => ({ ...c, game_count: counts.get(c.id) || 0 }));
  }
  async getCategoryBySlug(slug) {
    const { data } = await this.client.from("categories").select("*").eq("slug", slug).maybeSingle();
    return data || null;
  }
  async getCategoryById(id) {
    const { data } = await this.client.from("categories").select("*").eq("id", id).maybeSingle();
    return data || null;
  }
  async queryGames(options) {
    const page = Math.max(1, Number(options.page || 1));
    const limit = Math.min(48, Math.max(1, Number(options.limit || 12)));
    const from = (page - 1) * limit;
    const to = from + limit - 1;
    let query = this.client.from("games").select("*, category:categories(*)", { count: "exact" });
    if (!options.includeUnapproved) {
      query = query.eq("is_approved", true).eq("is_active", true).eq("is_available", true);
    } else if (options.statusFilter && options.statusFilter !== "all") {
      if (options.statusFilter === "approved") query = query.eq("is_approved", true).eq("is_active", true);
      if (options.statusFilter === "pending") query = query.eq("is_approved", false);
      if (options.statusFilter === "disabled") query = query.or("is_active.eq.false,is_available.eq.false");
      if (options.statusFilter === "featured") query = query.eq("is_featured", true);
    }
    if (options.featured) query = query.eq("is_featured", true);
    if (options.provider && options.provider !== "all") query = query.eq("provider", options.provider);
    if (options.category && options.category !== "all") {
      const cat = await this.getCategoryBySlug(options.category);
      if (!cat) return { items: [], total: 0, page, limit, totalPages: 1 };
      query = query.eq("category_id", cat.id);
    }
    if (options.tag) {
      const { data: tagged } = await this.client.from("game_tags").select("game_id").ilike("tag", options.tag.trim());
      const ids = (tagged || []).map((t) => t.game_id);
      if (ids.length === 0) return { items: [], total: 0, page, limit, totalPages: 1 };
      query = query.in("id", ids);
    }
    if (options.q && options.q.trim()) {
      const safeQ = options.q.trim().replace(/[,()]/g, " ").slice(0, 80);
      query = query.or(`title.ilike.%${safeQ}%,description.ilike.%${safeQ}%,developer_name.ilike.%${safeQ}%`);
    }
    const sort = options.sort || "recent";
    if (sort === "alpha") {
      query = query.order("title", { ascending: true });
    } else if (sort === "featured") {
      query = query.order("is_featured", { ascending: false }).order("created_at", { ascending: false });
    } else {
      query = query.order("created_at", { ascending: false });
    }
    const { data, count, error } = await query.range(from, to);
    if (error) throw new Error("Failed to query games", { cause: error });
    let items = await this.hydrateGames(data || []);
    if (sort === "popular") {
      items = items.sort(
        (a, b) => b.game_launches * 3 + b.play_clicks * 2 + b.page_views - (a.game_launches * 3 + a.play_clicks * 2 + a.page_views)
      );
    }
    const total = count || 0;
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }
  async getGameBySlug(slug, includeUnapproved = false) {
    let query = this.client.from("games").select("*, category:categories(*)").eq("slug", slug);
    if (!includeUnapproved) {
      query = query.eq("is_approved", true).eq("is_active", true).eq("is_available", true);
    }
    const { data, error } = await query.maybeSingle();
    if (error) throw new Error("Failed to load game", { cause: error });
    if (!data) return null;
    const hydrated = await this.hydrateGames([data]);
    return hydrated[0] || null;
  }
  async getGameById(id) {
    const { data } = await this.client.from("games").select("*, category:categories(*)").eq("id", id).maybeSingle();
    if (!data) return null;
    const hydrated = await this.hydrateGames([data]);
    return hydrated[0] || null;
  }
  async getRelatedGames(game, limit = 4) {
    let query = this.client.from("games").select("*, category:categories(*)").eq("is_approved", true).eq("is_active", true).eq("is_available", true).neq("id", game.id);
    if (game.category_id) query = query.eq("category_id", game.category_id);
    const { data } = await query.order("created_at", { ascending: false }).limit(limit);
    return this.hydrateGames(data || []);
  }
  async upsertGameByProvider(payload) {
    const { data: existing } = await this.client.from("games").select("id, slug, title, description, thumbnail_url, embed_url, category_id, developer_name, is_available").eq("provider", payload.provider).eq("provider_game_id", payload.provider_game_id).maybeSingle();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (existing) {
      const changed = existing.title !== payload.title || existing.description !== payload.description || existing.thumbnail_url !== payload.thumbnail_url || existing.embed_url !== payload.embed_url || existing.category_id !== payload.category_id || existing.developer_name !== payload.developer_name || existing.is_available !== payload.is_available;
      const { data: updated, error: error2 } = await this.client.from("games").update({
        title: payload.title,
        description: payload.description,
        controls: payload.controls,
        thumbnail_url: payload.thumbnail_url || existing.thumbnail_url,
        embed_url: payload.embed_url,
        category_id: payload.category_id ?? existing.category_id,
        developer_name: payload.developer_name,
        distribution_permission: payload.distribution_permission,
        platforms: payload.platforms,
        source_url: payload.source_url,
        is_available: payload.is_available,
        last_checked_at: now
      }).eq("id", existing.id).select("*, category:categories(*)").single();
      if (error2) throw new Error(`Failed to update game record: ${error2.message}`, { cause: error2 });
      await this.syncTags(existing.id, payload.tags);
      const [hydrated2] = await this.hydrateGames([updated]);
      return { game: hydrated2, action: changed ? "updated" : "unchanged" };
    }
    let slug = payload.slug;
    const { data: slugConflict } = await this.client.from("games").select("id").eq("slug", slug).maybeSingle();
    if (slugConflict) slug = `${payload.slug}-${crypto3.randomBytes(2).toString("hex")}`;
    const baseRow = {
      provider_id: payload.provider_id,
      provider_game_id: payload.provider_game_id,
      title: payload.title,
      slug,
      description: payload.description,
      controls: payload.controls,
      thumbnail_url: payload.thumbnail_url,
      embed_url: payload.embed_url,
      category_id: payload.category_id,
      provider: payload.provider,
      developer_name: payload.developer_name,
      distribution_permission: payload.distribution_permission,
      platforms: payload.platforms,
      allow_fullscreen: payload.allow_fullscreen,
      sandbox_policy: payload.sandbox_policy,
      is_approved: payload.is_approved,
      is_active: payload.is_active,
      is_featured: payload.is_featured,
      is_available: payload.is_available,
      source_url: payload.source_url,
      last_checked_at: now
    };
    let { data: inserted, error } = await this.client.from("games").insert({
      ...baseRow,
      status: payload.status || (payload.is_approved ? "approved" : "pending"),
      storage_prefix: payload.storage_prefix ?? null,
      entry_file: payload.entry_file || "index.html",
      current_version_id: payload.current_version_id ?? null
    }).select("*, category:categories(*)").single();
    if (error && (error.code === "PGRST204" || /status|storage_prefix|entry_file|current_version_id/i.test(error.message))) {
      const retry = await this.client.from("games").insert(baseRow).select("*, category:categories(*)").single();
      inserted = retry.data;
      error = retry.error;
    }
    if (error || !inserted) {
      throw new Error(`Failed to insert game record: ${error?.message || "Unknown database error"}`, {
        cause: error
      });
    }
    await this.syncTags(inserted.id, payload.tags);
    const [hydrated] = await this.hydrateGames([inserted]);
    return { game: hydrated, action: "added" };
  }
  async syncTags(gameId, tags) {
    if (!tags || tags.length === 0) return;
    await this.client.from("game_tags").delete().eq("game_id", gameId);
    await this.client.from("game_tags").insert(tags.map((tag) => ({ game_id: gameId, tag })));
  }
  async updateGame(id, patch) {
    const dbPatch = {};
    const fields = [
      "title",
      "description",
      "controls",
      "thumbnail_url",
      "embed_url",
      "category_id",
      "developer_name",
      "distribution_permission",
      "allow_fullscreen",
      "sandbox_policy",
      "is_approved",
      "is_active",
      "is_featured",
      "is_available",
      "status",
      "storage_prefix",
      "entry_file",
      "current_version_id"
    ];
    for (const f of fields) {
      if (f in patch) dbPatch[f] = patch[f];
    }
    const { data, error } = await this.client.from("games").update(dbPatch).eq("id", id).select("*, category:categories(*)").maybeSingle();
    if (error) throw new Error("Failed to update game", { cause: error });
    if (!data) return null;
    if (patch.tags) await this.syncTags(id, patch.tags);
    const [hydrated] = await this.hydrateGames([data]);
    return hydrated;
  }
  async deleteGame(id) {
    const { error } = await this.client.from("games").delete().eq("id", id);
    return !error;
  }
  async markMissingProviderGamesUnavailable(provider, seenProviderGameIds) {
    const { data: rows } = await this.client.from("games").select("id, provider_game_id").eq("provider", provider).eq("is_available", true);
    const missingIds = (rows || []).filter((r) => !seenProviderGameIds.has(r.provider_game_id)).map((r) => r.id);
    if (missingIds.length === 0) return 0;
    await this.client.from("games").update({ is_available: false, last_checked_at: (/* @__PURE__ */ new Date()).toISOString() }).in("id", missingIds);
    return missingIds.length;
  }
  async createSubmission(sub) {
    const { data, error } = await this.client.from("game_submissions").insert(sub).select("*").single();
    if (error) throw new Error("Failed to create submission", { cause: error });
    return data;
  }
  async listSubmissions(status) {
    let query = this.client.from("game_submissions").select("*").order("submitted_at", { ascending: false });
    if (status && status !== "all") query = query.eq("status", status);
    const { data } = await query;
    return data || [];
  }
  async getSubmissionById(id) {
    const { data } = await this.client.from("game_submissions").select("*").eq("id", id).maybeSingle();
    return data || null;
  }
  async getSubmissionByTrackingCode(code) {
    const { data } = await this.client.from("game_submissions").select("*").eq("tracking_code", code.trim().toUpperCase()).maybeSingle();
    return data || null;
  }
  async updateSubmission(id, patch) {
    const { data } = await this.client.from("game_submissions").update(patch).eq("id", id).select("*").maybeSingle();
    return data || null;
  }
  async listProviders() {
    const { data } = await this.client.from("provider_configs").select("*").order("provider");
    let providers = data || [];
    if (!providers.some((p) => p.provider === "gamepix")) {
      const gamePixRow = {
        provider: "gamepix",
        display_name: "GamePix Catalog Feed",
        is_enabled: true,
        auto_approve: false,
        sync_interval_minutes: 360,
        config: {
          feedUrl: appConfig.gamePixFeedUrl,
          pageSize: 24
        },
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      const { data: inserted } = await this.client.from("provider_configs").upsert(gamePixRow, { onConflict: "provider", ignoreDuplicates: true }).select("*");
      if (inserted && inserted.length > 0) {
        providers = [...providers, inserted[0]];
      } else {
        providers = [
          ...providers,
          {
            ...gamePixRow,
            last_synced_at: null,
            last_status: "idle",
            last_error: null
          }
        ];
      }
    }
    const { data: countsData } = await this.client.from("games").select("provider");
    const counts = /* @__PURE__ */ new Map();
    for (const row of countsData || []) {
      counts.set(row.provider, (counts.get(row.provider) || 0) + 1);
    }
    return providers.filter((p) => p.provider !== "playkovo" && p.provider !== "famobi").map((p) => ({
      ...p,
      game_count: counts.get(p.provider) || 0,
      credentials_configured: true,
      endpoint_summary: p.endpoint_summary || (p.provider === "gamepix" ? `GET ${appConfig.gamePixFeedUrl}` : p.provider === "gamearter" ? `GET ${appConfig.gameArterBaseUrl}/games` : "Public submission portal (/submit)"),
      permission_basis: p.permission_basis || (p.provider === "gamepix" ? "Official publisher JSON feed (iframe embed)" : p.provider === "gamearter" ? "Open publisher distribution API (iframe embed)" : "Verified developer permission grant")
    }));
  }
  async getProvider(provider) {
    const { data } = await this.client.from("provider_configs").select("*").eq("provider", provider).maybeSingle();
    return data || null;
  }
  async updateProvider(provider, patch) {
    const { data } = await this.client.from("provider_configs").update({ ...patch, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("provider", provider).select("*").maybeSingle();
    return data || null;
  }
  async createImportLog(log) {
    const { data, error } = await this.client.from("game_import_logs").insert(log).select("*").single();
    if (error) throw new Error("Failed to create import log", { cause: error });
    return data;
  }
  async updateImportLog(id, patch) {
    const { data } = await this.client.from("game_import_logs").update(patch).eq("id", id).select("*").maybeSingle();
    return data || null;
  }
  async listImportLogs(limit = 30) {
    const { data } = await this.client.from("game_import_logs").select("*").order("started_at", { ascending: false }).limit(limit);
    return data || [];
  }
  async recordAnalyticsEvent(gameId, categoryId, eventType) {
    await this.client.rpc("increment_game_analytics", {
      p_game_id: gameId,
      p_category_id: categoryId,
      p_event_type: eventType
    });
  }
  async getAnalyticsSummary() {
    const [{ data: daily }, categories] = await Promise.all([
      this.client.from("game_analytics_daily").select("*"),
      this.listCategories(true)
    ]);
    let totalViews = 0;
    let totalPlayClicks = 0;
    let totalLaunches = 0;
    const byGame = /* @__PURE__ */ new Map();
    const byCat = /* @__PURE__ */ new Map();
    const byDate = /* @__PURE__ */ new Map();
    for (const r of daily || []) {
      const v = Number(r.page_views || 0);
      const c = Number(r.play_clicks || 0);
      const l = Number(r.game_launches || 0);
      totalViews += v;
      totalPlayClicks += c;
      totalLaunches += l;
      const gm = byGame.get(r.game_id) || { views: 0, clicks: 0, launches: 0 };
      gm.views += v;
      gm.clicks += c;
      gm.launches += l;
      byGame.set(r.game_id, gm);
      if (r.category_id) {
        const cm = byCat.get(r.category_id) || { views: 0, clicks: 0, launches: 0 };
        cm.views += v;
        cm.clicks += c;
        cm.launches += l;
        byCat.set(r.category_id, cm);
      }
      const dm = byDate.get(r.event_date) || { page_views: 0, play_clicks: 0, game_launches: 0 };
      dm.page_views += v;
      dm.play_clicks += c;
      dm.game_launches += l;
      byDate.set(r.event_date, dm);
    }
    const topIds = Array.from(byGame.entries()).sort((a, b) => b[1].launches * 3 + b[1].clicks * 2 + b[1].views - (a[1].launches * 3 + a[1].clicks * 2 + a[1].views)).slice(0, 8).map(([id]) => id);
    const { data: topRows } = topIds.length > 0 ? await this.client.from("games").select("id, title, slug, category:categories(name)").in("id", topIds) : { data: [] };
    const topGames = (topRows || []).map((g) => {
      const st = byGame.get(String(g.id)) || { views: 0, clicks: 0, launches: 0 };
      return {
        id: String(g.id),
        title: String(g.title),
        slug: String(g.slug),
        categoryName: g.category?.name || "Uncategorized",
        page_views: st.views,
        play_clicks: st.clicks,
        game_launches: st.launches
      };
    });
    const topCategories = categories.map((c) => {
      const st = byCat.get(c.id) || { views: 0, clicks: 0, launches: 0 };
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        page_views: st.views,
        play_clicks: st.clicks,
        game_launches: st.launches,
        game_count: c.game_count || 0
      };
    });
    const dailySeries = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, st]) => ({ date, ...st }));
    return { totalViews, totalPlayClicks, totalLaunches, topGames, topCategories, dailySeries };
  }
  async addAuditLog(entry) {
    await this.client.from("admin_audit_logs").insert(entry);
  }
  async listAuditLogs(limit = 50) {
    const { data } = await this.client.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(limit);
    return data || [];
  }
  async getSetting(key) {
    const { data } = await this.client.from("admin_settings").select("value").eq("key", key).maybeSingle();
    return data ? data.value : null;
  }
  async setSetting(key, value) {
    await this.client.from("admin_settings").upsert({ key, value, updated_at: (/* @__PURE__ */ new Date()).toISOString() }, { onConflict: "key" });
  }
  async getOverviewCounts() {
    const [
      totalRes,
      approvedRes,
      pendingRes,
      disabledRes,
      featuredRes,
      subsRes,
      providersRes,
      failedRes
    ] = await Promise.all([
      this.client.from("games").select("*", { count: "exact", head: true }),
      this.client.from("games").select("*", { count: "exact", head: true }).eq("is_approved", true).eq("is_active", true).eq("is_available", true),
      this.client.from("games").select("*", { count: "exact", head: true }).eq("is_approved", false),
      this.client.from("games").select("*", { count: "exact", head: true }).or("is_active.eq.false,is_available.eq.false"),
      this.client.from("games").select("*", { count: "exact", head: true }).eq("is_featured", true).eq("is_approved", true),
      this.client.from("game_submissions").select("*", { count: "exact", head: true }).eq("status", "pending"),
      this.client.from("provider_configs").select("*", { count: "exact", head: true }).eq("is_enabled", true),
      this.client.from("game_import_logs").select("*", { count: "exact", head: true }).eq("status", "failed")
    ]);
    return {
      totalGames: totalRes.count || 0,
      approvedGames: approvedRes.count || 0,
      pendingGames: pendingRes.count || 0,
      disabledGames: disabledRes.count || 0,
      featuredGames: featuredRes.count || 0,
      pendingSubmissions: subsRes.count || 0,
      activeProviders: providersRes.count || 0,
      recentImportFailures: failedRes.count || 0
    };
  }
  async listGameVersions(gameId) {
    const { data, error } = await this.client.from("game_versions").select("*").eq("game_id", gameId).order("version_number", { ascending: false });
    if (error) throw new Error("Failed to load game versions", { cause: error });
    return (data || []).map((v) => ({
      ...v,
      playback_url: buildGameHostUrl(String(v.game_id), String(v.id), String(v.entry_file || "index.html"))
    }));
  }
  async getGameVersionById(versionId) {
    const { data } = await this.client.from("game_versions").select("*").eq("id", versionId).maybeSingle();
    if (!data) return null;
    const v = data;
    return { ...v, playback_url: buildGameHostUrl(v.game_id, v.id, v.entry_file || "index.html") };
  }
  async createGameVersion(version) {
    const { data, error } = await this.client.from("game_versions").insert(version).select("*").single();
    if (error) throw new Error("Failed to create game version", { cause: error });
    const v = data;
    return { ...v, playback_url: buildGameHostUrl(v.game_id, v.id, v.entry_file || "index.html") };
  }
  async deleteGameVersion(gameId, versionId) {
    const { error } = await this.client.from("game_versions").delete().eq("game_id", gameId).eq("id", versionId);
    return !error;
  }
  async createUploadJob(job) {
    const { data, error } = await this.client.from("game_uploads").insert(job).select("*").single();
    if (error) throw new Error("Failed to create game upload record", { cause: error });
    return data;
  }
  async updateUploadJob(id, patch) {
    const { game_title: _ignored, ...dbPatch } = patch;
    const { data } = await this.client.from("game_uploads").update(dbPatch).eq("id", id).select("*").maybeSingle();
    return data || null;
  }
  async getUploadJob(id) {
    const { data } = await this.client.from("game_uploads").select("*, games(title)").eq("id", id).maybeSingle();
    if (!data) return null;
    const row = data;
    return {
      ...row,
      game_title: row.games?.title
    };
  }
  async listUploadJobs(limit = 40) {
    const { data } = await this.client.from("game_uploads").select("*, games(title)").order("created_at", { ascending: false }).limit(limit);
    return (data || []).map((r) => ({
      ...r,
      game_title: r.games?.title
    }));
  }
  async getStorageOverview() {
    const [hostedRes, versionsRes, failedRes, activeRes] = await Promise.all([
      this.client.from("games").select("id", { count: "exact", head: true }).not("storage_prefix", "is", null),
      this.client.from("game_versions").select("total_files, extracted_size"),
      this.client.from("game_uploads").select("id", { count: "exact", head: true }).eq("status", "failed"),
      this.client.from("game_uploads").select("id", { count: "exact", head: true }).in("status", ["queued", "validating", "extracting", "uploading"])
    ]);
    const versions = versionsRes.data || [];
    const totalStoredFiles = versions.reduce((acc, v) => acc + Number(v.total_files || 0), 0);
    const totalStorageBytes = versions.reduce((acc, v) => acc + Number(v.extracted_size || 0), 0);
    return {
      supabaseConfigured: isSupabaseStorageConfigured(),
      bucketName: appConfig.supabaseGamesBucket,
      gamesHostOrigin: appConfig.gamesHostOrigin || "/game-host",
      totalHostedGames: hostedRes.count || 0,
      totalStoredFiles,
      totalStorageBytes,
      totalVersions: versions.length,
      failedUploads: failedRes.count || 0,
      activeJobs: activeRes.count || 0,
      limits: {
        maxZipBytes: appConfig.uploadMaxZipBytes,
        maxExtractedBytes: appConfig.uploadMaxExtractedBytes,
        maxFiles: appConfig.uploadMaxFiles,
        maxConcurrency: appConfig.uploadMaxConcurrency
      }
    };
  }
};
var singletonStore = null;
function getStore() {
  if (!singletonStore) {
    if (isSupabaseConfigured()) {
      singletonStore = new SupabaseStore(appConfig.supabaseUrl, appConfig.supabaseServiceRoleKey);
    } else {
      singletonStore = new LocalPreviewStore();
    }
  }
  return singletonStore;
}

// server/middleware/cors.ts
init_config();
var ALLOWED_METHODS = "GET, POST, PATCH, PUT, DELETE, OPTIONS";
var ALLOWED_HEADERS = "Content-Type, Authorization, Accept, X-Requested-With";
function normalizeOrigin(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}
function isOriginAllowed(originHeader) {
  if (!originHeader) return false;
  const normalized = normalizeOrigin(originHeader);
  if (!normalized) return false;
  return appConfig.corsAllowedOrigins.includes(normalized);
}
function apiCorsMiddleware(req, res, next) {
  const originHeader = req.headers.origin;
  res.append("Vary", "Origin");
  if (originHeader && isOriginAllowed(originHeader)) {
    res.setHeader("Access-Control-Allow-Origin", originHeader);
    res.setHeader("Access-Control-Allow-Methods", ALLOWED_METHODS);
    res.setHeader("Access-Control-Allow-Headers", ALLOWED_HEADERS);
    res.setHeader("Access-Control-Max-Age", "600");
  }
  if (req.method === "OPTIONS") {
    if (originHeader && !isOriginAllowed(originHeader)) {
      res.status(403).json({ error: "Origin is not allowed by CORS policy." });
      return;
    }
    res.status(204).end();
    return;
  }
  next();
}

// server/middleware/rate-limit.ts
import rateLimit from "express-rate-limit";
var publicApiLimiter = rateLimit({
  windowMs: 6e4,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down and try again." }
});
var analyticsLimiter = rateLimit({
  windowMs: 6e4,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Analytics rate limit reached." }
});
var submissionLimiter = rateLimit({
  windowMs: 15 * 6e4,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Submission limit reached. Please wait before submitting again." }
});
var authLimiter = rateLimit({
  windowMs: 15 * 6e4,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please wait and try again." }
});
var adminActionLimiter = rateLimit({
  windowMs: 6e4,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Admin action rate limit reached." }
});
var uploadLimiter = rateLimit({
  windowMs: 15 * 6e4,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Upload rate limit reached. Please wait before uploading another archive." }
});

// server/playable-games.ts
var GAMES = {
  "solaris-drift": { title: "Solaris Drift", accent: "#FF5E1A", mode: "racer" },
  "prism-forge": { title: "Prism Forge", accent: "#F59E0B", mode: "puzzle" },
  "rooftop-relay": { title: "Rooftop Relay", accent: "#FF6B2C", mode: "runner" },
  "lantern-aqueduct": { title: "Lantern Aqueduct", accent: "#D4A359", mode: "collector" },
  "iron-fjord": { title: "Iron Fjord", accent: "#64A2C9", mode: "grid" },
  "orbital-pong": { title: "Orbital Deflect", accent: "#FF5E1A", mode: "pong" },
  "harbor-dash": { title: "Harbor Match", accent: "#E07A5F", mode: "grid" },
  "skyline-ascent": { title: "Skyline Ascent", accent: "#FF7338", mode: "runner" },
  "vector-court": { title: "Vector Court", accent: "#F4F6F9", mode: "pong" },
  "signal-switch": { title: "Signal Switch", accent: "#EAB308", mode: "puzzle" },
  "cipher-sum": { title: "Cipher Sum", accent: "#38BDF8", mode: "grid" },
  "duel-hex": { title: "Duel Hex", accent: "#F97316", mode: "grid" }
};
function renderPlayableGameHtml(slug) {
  const meta = GAMES[slug];
  if (!meta) return null;
  const safeTitle = meta.title.replace(/[<>&"']/g, "");
  const safeAccent = meta.accent;
  const safeMode = meta.mode;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<title>${safeTitle}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    background: #0B0D10; color: #F5F7FA;
    font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
    user-select: none; -webkit-user-select: none;
  }
  canvas { display: block; width: 100%; height: 100%; cursor: pointer; }
  .hud {
    position: fixed; top: 16px; left: 20px; right: 20px;
    display: flex; justify-content: space-between; align-items: center;
    pointer-events: none; font-variant-numeric: tabular-nums;
  }
  .label { font-size: 13px; color: #949BA8; letter-spacing: 0.02em; }
  .score { font-size: 20px; font-weight: 700; color: #F5F7FA; }
  .overlay {
    position: fixed; inset: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 14px;
    background: rgba(11,13,16,0.72); backdrop-filter: blur(4px);
    transition: opacity 0.2s ease;
  }
  .overlay.hidden { opacity: 0; pointer-events: none; }
  .title { font-size: 28px; font-weight: 700; letter-spacing: -0.02em; }
  .hint { font-size: 14px; color: #A6ADBB; max-width: 340px; text-align: center; line-height: 1.5; }
  .btn {
    padding: 10px 26px; border: 0; border-radius: 6px;
    background: ${safeAccent}; color: #0B0D10; font-size: 14px; font-weight: 700;
    cursor: pointer; transition: transform 0.12s ease, opacity 0.12s ease;
  }
  .btn:hover { transform: translateY(-1px); opacity: 0.94; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="hud">
  <span class="label">${safeTitle}</span>
  <span class="score" id="score">0</span>
</div>
<div class="overlay" id="overlay">
  <div class="title" id="otitle">${safeTitle}</div>
  <div class="hint" id="ohint"></div>
  <button class="btn" id="startBtn">Play Now</button>
</div>
<script>
(() => {
  const mode = ${JSON.stringify(safeMode)};
  const accent = ${JSON.stringify(safeAccent)};
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const overlay = document.getElementById('overlay');
  const otitle = document.getElementById('otitle');
  const ohint = document.getElementById('ohint');
  const startBtn = document.getElementById('startBtn');

  let W = 800, H = 500, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const keys = {};
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code)) e.preventDefault();
    if (!running && e.code === 'Space') start();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  let pointerX = W / 2, pointerY = H / 2, pointerDown = false;
  canvas.addEventListener('pointermove', e => { pointerX = e.clientX; pointerY = e.clientY; });
  canvas.addEventListener('pointerdown', e => { pointerX = e.clientX; pointerY = e.clientY; pointerDown = true; handleTap(e.clientX, e.clientY); });
  canvas.addEventListener('pointerup', () => { pointerDown = false; });

  let running = false, score = 0, raf = 0, lastT = 0;

  function setScore(v) { score = Math.max(0, Math.floor(v)); scoreEl.textContent = String(score); }
  function endGame(msg) {
    running = false;
    otitle.textContent = msg || 'Session Complete';
    ohint.textContent = 'Final score: ' + score + '. Press Play Again or Space for another run.';
    startBtn.textContent = 'Play Again';
    overlay.classList.remove('hidden');
  }

  // ---- Mode States ----
  let state = {};
  const hints = {
    racer: 'Use Arrow Left/Right, A/D, or hold left/right side to weave past canyon barriers.',
    pong: 'Move mouse/touch or Arrow keys to deflect the kinetic orb and build your streak.',
    runner: 'Press Space, Up, W, or click/tap to leap across brutalist rooftop gaps.',
    collector: 'Use Arrow keys or WASD (or tap toward a direction) to gather golden lantern shards.',
    puzzle: 'Click or tap tiles to toggle amber nodes and light up every cell on the board.',
    grid: 'Click or tap highlighted cells before the pulse fades to chain combos.',
  };
  ohint.textContent = hints[mode] || hints.racer;

  function initMode() {
    setScore(0);
    if (mode === 'racer') {
      state = { x: W / 2, vx: 0, speed: 280, gates: [], timer: 0, spawn: 0 };
    } else if (mode === 'pong') {
      state = { angle: Math.PI / 2, bx: W / 2, by: H / 2 - 40, bvx: 220, bvy: 190, trail: [] };
    } else if (mode === 'runner') {
      state = { py: H * 0.65, vy: 0, onGround: true, obstacles: [], spawn: 0.7, speed: 320, dist: 0 };
    } else if (mode === 'collector') {
      state = {
        x: W / 2, y: H / 2,
        shards: Array.from({ length: 5 }, () => spawnShard()),
        hazards: [{ x: W * 0.2, y: H * 0.3, vx: 110, vy: 95 }, { x: W * 0.8, y: H * 0.7, vx: -100, vy: 120 }],
      };
    } else if (mode === 'puzzle') {
      const size = 4;
      const grid = Array.from({ length: size }, () => Array(size).fill(false));
      // Solvable scramble
      for (let i = 0; i < 6; i++) toggleLight(grid, size, Math.floor(Math.random() * size), Math.floor(Math.random() * size));
      state = { size, grid, moves: 0 };
    } else {
      state = { activeIdx: Math.floor(Math.random() * 16), timer: 1.5, streak: 0, lives: 3 };
    }
  }

  function spawnShard() {
    return { x: 40 + Math.random() * (W - 80), y: 70 + Math.random() * (H - 120), r: 8 };
  }
  function toggleLight(grid, size, r, c) {
    [[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) grid[nr][nc] = !grid[nr][nc];
    });
  }

  function handleTap(x, y) {
    if (!running) return;
    if (mode === 'runner' && state.onGround) {
      state.vy = -520; state.onGround = false;
    } else if (mode === 'puzzle') {
      const cell = Math.min(82, Math.floor(Math.min(W, H - 100) / state.size) - 10);
      const total = cell * state.size + (state.size - 1) * 10;
      const ox = (W - total) / 2, oy = (H - total) / 2 + 10;
      const c = Math.floor((x - ox) / (cell + 10));
      const r = Math.floor((y - oy) / (cell + 10));
      if (r >= 0 && r < state.size && c >= 0 && c < state.size) {
        toggleLight(state.grid, state.size, r, c);
        state.moves++;
        setScore(state.moves);
        if (state.grid.every(row => row.every(Boolean))) {
          endGame('Board Solved in ' + state.moves + ' moves');
        }
      }
    } else if (mode === 'grid') {
      const size = 4;
      const cell = Math.min(84, Math.floor(Math.min(W, H - 110) / size) - 10);
      const total = cell * size + (size - 1) * 10;
      const ox = (W - total) / 2, oy = (H - total) / 2 + 12;
      const c = Math.floor((x - ox) / (cell + 10));
      const r = Math.floor((y - oy) / (cell + 10));
      if (r >= 0 && r < size && c >= 0 && c < size) {
        if (r * size + c === state.activeIdx) {
          state.streak++;
          setScore(score + 10 + state.streak * 2);
          state.timer = Math.max(0.55, 1.45 - state.streak * 0.04);
          let next = Math.floor(Math.random() * 16);
          if (next === state.activeIdx) next = (next + 1) % 16;
          state.activeIdx = next;
        } else {
          state.streak = 0; state.lives--;
          if (state.lives <= 0) endGame('Game Over');
        }
      }
    }
  }

  function start() {
    initMode();
    running = true;
    overlay.classList.add('hidden');
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  startBtn.addEventListener('click', start);

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0B0D10';
    ctx.fillRect(0, 0, W, H);

    // Subtle background grid
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 48) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (let gy = 0; gy < H; gy += 48) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    if (mode === 'racer') updateRacer(dt);
    else if (mode === 'pong') updatePong(dt);
    else if (mode === 'runner') updateRunner(dt);
    else if (mode === 'collector') updateCollector(dt);
    else if (mode === 'puzzle') drawPuzzle();
    else updateGrid(dt);

    if (running) raf = requestAnimationFrame(loop);
  }

  function updateRacer(dt) {
    const moveL = keys.ArrowLeft || keys.KeyA || (pointerDown && pointerX < W / 2);
    const moveR = keys.ArrowRight || keys.KeyD || (pointerDown && pointerX >= W / 2);
    const ax = (moveR ? 1 : 0) - (moveL ? 1 : 0);
    state.vx = state.vx * 0.84 + ax * 460 * dt * 8;
    state.x = Math.max(40, Math.min(W - 40, state.x + state.vx * dt));
    state.speed = Math.min(540, state.speed + dt * 10);
    state.timer += dt;
    state.spawn -= dt;
    setScore(state.timer * 15);

    if (state.spawn <= 0) {
      const gapW = Math.max(120, Math.min(200, W * 0.25));
      const gapX = gapW / 2 + 40 + Math.random() * (W - gapW - 80);
      state.gates.push({ y: -24, gapX, gapW });
      state.spawn = Math.max(0.75, 1.35 - state.timer * 0.015);
    }

    const shipY = H - 72;
    ctx.fillStyle = '#1E2430';
    state.gates.forEach(g => {
      g.y += state.speed * dt;
      ctx.fillStyle = '#232A38';
      ctx.fillRect(0, g.y, g.gapX - g.gapW / 2, 18);
      ctx.fillRect(g.gapX + g.gapW / 2, g.y, W - (g.gapX + g.gapW / 2), 18);
      ctx.fillStyle = accent;
      ctx.fillRect(g.gapX - g.gapW / 2 - 4, g.y, 4, 18);
      ctx.fillRect(g.gapX + g.gapW / 2, g.y, 4, 18);

      if (g.y + 18 > shipY - 12 && g.y < shipY + 14) {
        if (Math.abs(state.x - g.gapX) > g.gapW / 2 - 10) {
          endGame('Gate Impact');
        }
      }
    });
    state.gates = state.gates.filter(g => g.y < H + 30);

    // Racer craft
    ctx.save();
    ctx.translate(state.x, shipY);
    ctx.rotate(state.vx * 0.0005);
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(-7, 16); ctx.lineTo(0, 32 + Math.random() * 8); ctx.lineTo(7, 16); ctx.fill();
    ctx.fillStyle = '#F5F7FA';
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(14, 14); ctx.lineTo(0, 8); ctx.lineTo(-14, 14); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function updatePong(dt) {
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.37;
    if (keys.ArrowLeft || keys.KeyA) state.angle -= 2.8 * dt;
    else if (keys.ArrowRight || keys.KeyD) state.angle += 2.8 * dt;
    else state.angle = Math.atan2(pointerY - cy, pointerX - cx);

    state.bx += state.bvx * dt;
    state.by += state.bvy * dt;
    state.trail.push({ x: state.bx, y: state.by });
    if (state.trail.length > 16) state.trail.shift();

    const dx = state.bx - cx, dy = state.by - cy;
    const dist = Math.hypot(dx, dy);
    if (dist + 9 >= R) {
      const bAngle = Math.atan2(dy, dx);
      let diff = Math.abs(bAngle - state.angle);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff <= 0.42) {
        const nx = dx / dist, ny = dy / dist;
        const dot = state.bvx * nx + state.bvy * ny;
        state.bvx = (state.bvx - 2 * dot * nx) * 1.045;
        state.bvy = (state.bvy - 2 * dot * ny) * 1.045;
        state.bx = cx + nx * (R - 12);
        state.by = cy + ny * (R - 12);
        setScore(score + 1);
      } else {
        endGame('Orb Escaped');
      }
    }

    // Ring
    ctx.strokeStyle = '#2A3140'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

    // Paddle arc
    ctx.strokeStyle = '#F5F7FA'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R, state.angle - 0.36, state.angle + 0.36); ctx.stroke();

    // Trail & Orb
    state.trail.forEach((p, i) => {
      ctx.fillStyle = accent;
      ctx.globalAlpha = (i + 1) / state.trail.length * 0.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4 + i * 0.3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(state.bx, state.by, 9, 0, Math.PI * 2); ctx.fill();
  }

  function updateRunner(dt) {
    const floor = H * 0.72;
    if ((keys.Space || keys.ArrowUp || keys.KeyW) && state.onGround) {
      state.vy = -520; state.onGround = false;
    }
    state.vy += 1350 * dt;
    state.py += state.vy * dt;
    if (state.py >= floor) { state.py = floor; state.vy = 0; state.onGround = true; }

    state.speed = Math.min(580, state.speed + dt * 12);
    state.dist += state.speed * dt;
    setScore(state.dist / 25);

    state.spawn -= dt;
    if (state.spawn <= 0) {
      const h = 28 + Math.random() * 40;
      state.obstacles.push({ x: W + 30, w: 24 + Math.random() * 20, h });
      state.spawn = Math.max(0.65, 1.45 - state.dist * 0.00004) + Math.random() * 0.35;
    }

    // Rooftop line
    ctx.fillStyle = '#181D26'; ctx.fillRect(0, floor, W, H - floor);
    ctx.fillStyle = '#2A3140'; ctx.fillRect(0, floor, W, 2);

    const px = 110;
    state.obstacles.forEach(o => {
      o.x -= state.speed * dt;
      ctx.fillStyle = accent;
      ctx.fillRect(o.x, floor - o.h, o.w, o.h);
      if (px + 18 > o.x && px < o.x + o.w && state.py > floor - o.h + 4) {
        endGame('Missed Relay');
      }
    });
    state.obstacles = state.obstacles.filter(o => o.x + o.w > -20);

    // Runner block
    ctx.fillStyle = '#F5F7FA';
    ctx.fillRect(px, state.py - 34, 24, 34);
  }

  function updateCollector(dt) {
    let dx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    let dy = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
    if (dx === 0 && dy === 0 && pointerDown) {
      const tx = pointerX - state.x, ty = pointerY - state.y;
      const d = Math.hypot(tx, ty);
      if (d > 8) { dx = tx / d; dy = ty / d; }
    }
    const len = Math.hypot(dx, dy) || 1;
    state.x = Math.max(20, Math.min(W - 20, state.x + (dx / len) * 260 * dt));
    state.y = Math.max(54, Math.min(H - 20, state.y + (dy / len) * 260 * dt));

    state.shards.forEach((s, idx) => {
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      if (Math.hypot(state.x - s.x, state.y - s.y) < 22) {
        setScore(score + 10);
        state.shards[idx] = spawnShard();
      }
    });

    state.hazards.forEach(hz => {
      hz.x += hz.vx * dt; hz.y += hz.vy * dt;
      if (hz.x < 18 || hz.x > W - 18) hz.vx *= -1;
      if (hz.y < 52 || hz.y > H - 18) hz.vy *= -1;
      ctx.fillStyle = '#EF4444';
      ctx.beginPath(); ctx.arc(hz.x, hz.y, 12, 0, Math.PI * 2); ctx.fill();
      if (Math.hypot(state.x - hz.x, state.y - hz.y) < 24) endGame('Lantern Extinguished');
    });

    ctx.fillStyle = '#F5F7FA';
    ctx.beginPath(); ctx.arc(state.x, state.y, 12, 0, Math.PI * 2); ctx.fill();
  }

  function drawPuzzle() {
    const cell = Math.min(82, Math.floor(Math.min(W, H - 100) / state.size) - 10);
    const total = cell * state.size + (state.size - 1) * 10;
    const ox = (W - total) / 2, oy = (H - total) / 2 + 10;
    for (let r = 0; r < state.size; r++) {
      for (let c = 0; c < state.size; c++) {
        ctx.fillStyle = state.grid[r][c] ? accent : '#1A202C';
        ctx.fillRect(ox + c * (cell + 10), oy + r * (cell + 10), cell, cell);
      }
    }
  }

  function updateGrid(dt) {
    state.timer -= dt;
    if (state.timer <= 0) {
      state.lives--;
      state.streak = 0;
      if (state.lives <= 0) { endGame('Round Complete'); return; }
      state.timer = 1.25;
      state.activeIdx = Math.floor(Math.random() * 16);
    }
    const size = 4;
    const cell = Math.min(84, Math.floor(Math.min(W, H - 110) / size) - 10);
    const total = cell * size + (size - 1) * 10;
    const ox = (W - total) / 2, oy = (H - total) / 2 + 12;
    for (let i = 0; i < 16; i++) {
      const r = Math.floor(i / size), c = i % size;
      ctx.fillStyle = i === state.activeIdx ? accent : '#191E28';
      ctx.fillRect(ox + c * (cell + 10), oy + r * (cell + 10), cell, cell);
    }
    ctx.fillStyle = '#949BA8';
    ctx.font = '600 13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('Lives: ' + state.lives + '   Streak: ' + state.streak, ox, oy - 16);
  }
})();
</script>
</body>
</html>`;
}

// server/routes/admin-games.ts
init_config();
import { Router } from "express";
import { z } from "zod";

// server/middleware/admin-auth.ts
init_config();
import crypto4 from "crypto";
import { createClient as createClient3 } from "@supabase/supabase-js";
var ADMIN_CREDENTIAL_KEY = "admin_credential_hash";
function hashPassword(password, saltHex) {
  const salt = saltHex || crypto4.randomBytes(16).toString("hex");
  const derived = crypto4.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}
function verifyHash(password, salt, expectedHash) {
  const derived = crypto4.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto4.timingSafeEqual(derived, expected);
}
function constantTimeStringEqual(a, b) {
  const hashA = crypto4.createHash("sha256").update(a).digest();
  const hashB = crypto4.createHash("sha256").update(b).digest();
  return crypto4.timingSafeEqual(hashA, hashB);
}
function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto4.createHmac("sha256", appConfig.sessionSecret).update(body).digest("base64url");
  return `${body}.${sig}`;
}
function verifySignedToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto4.createHmac("sha256", appConfig.sessionSecret).update(body).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto4.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (parsed.role !== "admin" || !parsed.actor || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
async function getAuthStatus() {
  const envPasscodeConfigured = Boolean(appConfig.adminPasscode);
  const stored = await getStore().getSetting(ADMIN_CREDENTIAL_KEY);
  const requiresSetup = !envPasscodeConfigured && !stored;
  return {
    requiresSetup,
    envPasscodeConfigured,
    supabaseAuthEnabled: Boolean(appConfig.supabaseUrl && appConfig.supabaseAnonKey && appConfig.adminEmails.length > 0),
    storageMode: getStore().mode
  };
}
async function claimInitialAdmin(password, email) {
  if (appConfig.adminPasscode) {
    throw new Error("Admin access is already configured via environment passcode.");
  }
  const store = getStore();
  const existing = await store.getSetting(ADMIN_CREDENTIAL_KEY);
  if (existing) {
    throw new Error("Admin account has already been claimed. Please sign in.");
  }
  const { salt, hash } = hashPassword(password);
  const actor = email.trim().toLowerCase() || "admin@vexplay.org";
  const record = {
    salt,
    hash,
    email: actor,
    claimedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  await store.setSetting(ADMIN_CREDENTIAL_KEY, record);
  await store.addAuditLog({
    actor,
    action: "admin_initial_setup_claimed",
    target_type: "auth",
    target_id: actor,
    details: { method: "scrypt_hash" }
  });
  const token = signToken({ actor, role: "admin", exp: Date.now() + appConfig.sessionTtlMs });
  return { token, actor };
}
async function loginAdmin(password) {
  if (appConfig.adminPasscode) {
    if (!constantTimeStringEqual(password, appConfig.adminPasscode)) {
      return null;
    }
    const actor = appConfig.adminEmails[0] || "env-admin@vexplay.org";
    return {
      token: signToken({ actor, role: "admin", exp: Date.now() + appConfig.sessionTtlMs }),
      actor
    };
  }
  const stored = await getStore().getSetting(ADMIN_CREDENTIAL_KEY);
  if (!stored) return null;
  if (!verifyHash(password, stored.salt, stored.hash)) return null;
  return {
    token: signToken({
      actor: stored.email || "admin@vexplay.org",
      role: "admin",
      exp: Date.now() + appConfig.sessionTtlMs
    }),
    actor: stored.email || "admin@vexplay.org"
  };
}
async function verifyBearerToken(token) {
  const localPayload = verifySignedToken(token);
  if (localPayload) return localPayload.actor;
  if (isSupabaseConfigured() && appConfig.adminEmails.length > 0) {
    try {
      const sb = createClient3(appConfig.supabaseUrl, appConfig.supabaseServiceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false }
      });
      const { data, error } = await sb.auth.getUser(token);
      if (!error && data.user?.email) {
        const email = data.user.email.toLowerCase();
        if (appConfig.adminEmails.includes(email)) {
          return email;
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}
async function requireAdmin(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Administrator authentication required." });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: "Missing bearer token." });
    return;
  }
  const actor = await verifyBearerToken(token);
  if (!actor) {
    res.status(401).json({ error: "Invalid or expired administrator session." });
    return;
  }
  req.adminActor = actor;
  next();
}

// server/services/game-catalog.ts
init_config();
var cache = /* @__PURE__ */ new Map();
function readCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}
function writeCache(key, value, ttlMs = appConfig.catalogCacheTtlMs) {
  if (cache.size > 250) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}
function invalidateCatalogCache() {
  cache.clear();
}
async function getCachedCategories() {
  const key = "categories:public";
  const hit = readCache(key);
  if (hit) return hit;
  const fresh = await getStore().listCategories(true);
  writeCache(key, fresh);
  return fresh;
}
async function getCachedHomeShowcase() {
  const key = "home:showcase";
  const hit = readCache(key);
  if (hit) return hit;
  const store = getStore();
  const [featuredRes, trendingRes, recentRes, categories] = await Promise.all([
    store.queryGames({ featured: true, sort: "featured", limit: 6, page: 1 }),
    store.queryGames({ sort: "popular", limit: 8, page: 1 }),
    store.queryGames({ sort: "recent", limit: 8, page: 1 }),
    store.listCategories(true)
  ]);
  const data = {
    featured: featuredRes.items,
    trending: trendingRes.items,
    recent: recentRes.items,
    categories,
    totalApproved: recentRes.total
  };
  writeCache(key, data, 15e3);
  return data;
}
async function getCachedPublicGames(options) {
  const safeKey = `games:${JSON.stringify({
    q: options.q || "",
    c: options.category || "",
    t: options.tag || "",
    f: Boolean(options.featured),
    s: options.sort || "recent",
    p: options.page || 1,
    l: options.limit || 12
  })}`;
  const hit = readCache(safeKey);
  if (hit) return hit;
  const fresh = await getStore().queryGames({ ...options, includeUnapproved: false });
  writeCache(safeKey, fresh, 15e3);
  return fresh;
}

// server/services/game-validation.ts
init_config();
import net from "net";
var BLOCKED_HOSTNAMES = /* @__PURE__ */ new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "metadata.google.internal",
  "169.254.169.254"
]);
function sanitizePlainText(input, maxLength = 500) {
  if (typeof input !== "string") return "";
  return input.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "").replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "").replace(/<[^>]+>/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, maxLength);
}
function sanitizeMultilineText(input, maxLength = 3e3) {
  if (typeof input !== "string") return "";
  return input.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "").replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "").replace(/<[^>]+>/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLength);
}
function slugify(input) {
  const cleaned = sanitizePlainText(input, 120).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return cleaned || "untitled-game";
}
function isPrivateOrReservedIp(hostname) {
  const bare = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (BLOCKED_HOSTNAMES.has(bare)) return true;
  const ipVersion = net.isIP(bare);
  if (ipVersion === 4) {
    const parts = bare.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (ipVersion === 6) {
    if (bare === "::1" || bare === "::") return true;
    if (bare.startsWith("fe80:") || bare.startsWith("fc") || bare.startsWith("fd")) return true;
    if (bare.startsWith("::ffff:")) {
      return isPrivateOrReservedIp(bare.slice(7));
    }
  }
  return false;
}
function validateThumbnailUrl(raw) {
  if (typeof raw !== "string") return { valid: false, reason: "Thumbnail URL must be a string." };
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, normalized: "" };
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    if (/^\/[a-zA-Z0-9/_\-.]+$/.test(trimmed)) {
      return { valid: true, normalized: trimmed, origin: "same-origin" };
    }
    return { valid: false, reason: "Invalid relative asset path." };
  }
  return validatePublicHttpUrl(trimmed, "Thumbnail URL");
}
function validatePublicHttpUrl(raw, label = "URL") {
  if (typeof raw !== "string" || !raw.trim()) {
    return { valid: false, reason: `${label} is required.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 2048) {
    return { valid: false, reason: `${label} exceeds maximum length.` };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: `${label} is not a valid URL.` };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, reason: `${label} must use https:// or http://.` };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: `${label} must not contain embedded credentials.` };
  }
  if (isPrivateOrReservedIp(parsed.hostname)) {
    return { valid: false, reason: `${label} cannot point to a private or loopback host.` };
  }
  return { valid: true, normalized: parsed.toString(), origin: parsed.origin.toLowerCase() };
}
function validateEmbedUrl(raw, options) {
  if (typeof raw !== "string" || !raw.trim()) {
    return { valid: false, reason: "Embed URL is required." };
  }
  const trimmed = raw.trim();
  if (/^\/play\/[a-z0-9-]+$/.test(trimmed)) {
    return { valid: true, normalized: trimmed, origin: "same-origin", isAllowlisted: true };
  }
  if (/^\/game-host\/[a-zA-Z0-9_-]+\/versions\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9/_\-.]+$/.test(trimmed) && !trimmed.includes("..")) {
    return { valid: true, normalized: trimmed, origin: "same-origin", isAllowlisted: true };
  }
  const baseCheck = validatePublicHttpUrl(trimmed, "Embed URL");
  if (!baseCheck.valid || !baseCheck.origin || !baseCheck.normalized) {
    return baseCheck;
  }
  const parsed = new URL(baseCheck.normalized);
  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "External game embed URLs must use HTTPS." };
  }
  const allowed = [...appConfig.allowedEmbedOrigins];
  if (appConfig.gamesHostOrigin) {
    allowed.push(appConfig.gamesHostOrigin);
  }
  const isAllowlisted = allowed.some((allowedOrigin) => {
    try {
      const target = new URL(allowedOrigin);
      return baseCheck.origin === target.origin.toLowerCase();
    } catch {
      return false;
    }
  });
  if (!isAllowlisted && !options?.allowUnlistedForPendingSubmission) {
    return {
      valid: false,
      isAllowlisted: false,
      reason: `Embed origin "${baseCheck.origin}" is not in the authorized allowlist.`
    };
  }
  return {
    valid: true,
    normalized: baseCheck.normalized,
    origin: baseCheck.origin,
    isAllowlisted
  };
}
function deriveSandboxPolicy(embedUrl, requested) {
  if (embedUrl.startsWith("/play/") || embedUrl.startsWith("/game-host/")) {
    return "allow-scripts allow-pointer-lock";
  }
  const allowedTokens = /* @__PURE__ */ new Set([
    "allow-scripts",
    "allow-same-origin",
    "allow-pointer-lock",
    "allow-forms",
    "allow-popups",
    "allow-popups-to-escape-sandbox"
  ]);
  if (requested && requested.trim()) {
    const tokens = requested.split(/\s+/).map((t) => t.trim().toLowerCase()).filter((t) => allowedTokens.has(t));
    if (tokens.length > 0) {
      return Array.from(new Set(tokens)).join(" ");
    }
  }
  return "allow-scripts allow-same-origin allow-pointer-lock";
}
function sanitizeTags(raw) {
  if (!Array.isArray(raw)) {
    if (typeof raw === "string") {
      return sanitizeTags(raw.split(","));
    }
    return [];
  }
  const unique = /* @__PURE__ */ new Set();
  for (const item of raw) {
    const cleaned = sanitizePlainText(item, 32).toLowerCase();
    if (cleaned && /^[a-z0-9][a-z0-9 -]*$/.test(cleaned)) {
      unique.add(cleaned);
    }
    if (unique.size >= 8) break;
  }
  return Array.from(unique);
}
function mapCategoryAlias(raw) {
  const s = raw.toLowerCase().trim();
  const map = {
    action: "action",
    shooter: "action",
    fighting: "action",
    battle: "action",
    airplane: "action",
    tanks: "action",
    zombie: "action",
    fps: "action",
    adventure: "adventure",
    rpg: "adventure",
    exploration: "adventure",
    arcade: "arcade",
    retro: "arcade",
    classic: "arcade",
    puzzle: "puzzle",
    logic: "puzzle",
    match3: "puzzle",
    "match-3": "puzzle",
    mahjong: "puzzle",
    memory: "puzzle",
    "2048": "puzzle",
    "bubble-shooter": "arcade",
    breakout: "arcade",
    skill: "arcade",
    racing: "racing",
    driving: "racing",
    cars: "racing",
    sports: "sports",
    football: "sports",
    soccer: "sports",
    basketball: "sports",
    strategy: "strategy",
    "time-management-and-strategy": "strategy",
    tower: "strategy",
    "tower-defense": "strategy",
    board: "strategy",
    card: "strategy",
    cards: "strategy",
    simulation: "simulation",
    sim: "simulation",
    management: "simulation",
    farming: "simulation",
    building: "simulation",
    idle: "simulation",
    tamagotchi: "simulation",
    cooking: "simulation",
    platformer: "platformer",
    "jump-and-run": "platformer",
    jump: "platformer",
    runner: "platformer",
    multiplayer: "multiplayer",
    io: "multiplayer",
    ".io": "multiplayer",
    casual: "casual",
    hypercasual: "casual",
    "hyper-casual": "casual",
    cats: "casual",
    girls: "casual",
    "make-up": "casual",
    "dress-up": "casual",
    educational: "educational",
    quiz: "educational",
    trivia: "educational",
    math: "educational",
    word: "educational"
  };
  return map[s] || "arcade";
}

// server/routes/admin-games.ts
var router = Router();
router.use(requireAdmin);
router.use(adminActionLimiter);
router.get("/overview", async (_req, res) => {
  try {
    const store = getStore();
    const [counts, recentGames, importLogs, analytics, auditLogs] = await Promise.all([
      store.getOverviewCounts(),
      store.queryGames({ includeUnapproved: true, sort: "recent", limit: 6, page: 1 }),
      store.listImportLogs(10),
      store.getAnalyticsSummary(),
      store.listAuditLogs(20)
    ]);
    res.json({
      counts,
      recentGames: recentGames.items,
      importLogs,
      analytics,
      auditLogs,
      environment: {
        storageMode: store.mode,
        cronEnabled: appConfig.cronEnabled,
        allowedEmbedOrigins: appConfig.allowedEmbedOrigins
      }
    });
  } catch (err) {
    console.error("[GET /api/admin/overview]", err);
    res.status(500).json({ error: "Failed to load admin overview." });
  }
});
router.get("/games", async (req, res) => {
  try {
    const q = sanitizePlainText(req.query.q, 80);
    const category = sanitizePlainText(req.query.category, 50).toLowerCase();
    const provider = sanitizePlainText(req.query.provider, 50).toLowerCase();
    const rawStatus = String(req.query.status || "all");
    const statusFilter = ["all", "approved", "pending", "disabled", "featured"].includes(rawStatus) ? rawStatus : "all";
    const rawSort = String(req.query.sort || "recent");
    const sort = ["recent", "popular", "alpha", "featured"].includes(rawSort) ? rawSort : "recent";
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 15) || 15));
    const result = await getStore().queryGames({
      q,
      category,
      provider,
      statusFilter,
      sort,
      page,
      limit,
      includeUnapproved: true
    });
    res.json(result);
  } catch (err) {
    console.error("[GET /api/admin/games]", err);
    res.status(500).json({ error: "Failed to list games." });
  }
});
var patchGameSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(5).max(2e3).optional(),
  controls: z.string().trim().max(400).optional(),
  developer_name: z.string().trim().min(1).max(100).optional(),
  category_id: z.string().trim().min(1).max(100).nullable().optional(),
  thumbnail_url: z.string().trim().max(1e3).optional(),
  embed_url: z.string().trim().max(1e3).optional(),
  tags: z.union([z.array(z.string()), z.string()]).optional(),
  is_approved: z.boolean().optional(),
  is_active: z.boolean().optional(),
  is_featured: z.boolean().optional(),
  is_available: z.boolean().optional(),
  allow_fullscreen: z.boolean().optional()
});
router.patch("/games/:id", async (req, res) => {
  const parsed = patchGameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid game update payload." });
    return;
  }
  const store = getStore();
  const patch = {};
  if (parsed.data.title !== void 0) patch.title = sanitizePlainText(parsed.data.title, 120);
  if (parsed.data.description !== void 0) patch.description = sanitizeMultilineText(parsed.data.description, 2e3);
  if (parsed.data.controls !== void 0) patch.controls = sanitizePlainText(parsed.data.controls, 400);
  if (parsed.data.developer_name !== void 0) patch.developer_name = sanitizePlainText(parsed.data.developer_name, 100);
  if (parsed.data.category_id !== void 0) patch.category_id = parsed.data.category_id;
  if (parsed.data.tags !== void 0) patch.tags = sanitizeTags(parsed.data.tags);
  if (parsed.data.is_approved !== void 0) patch.is_approved = parsed.data.is_approved;
  if (parsed.data.is_active !== void 0) patch.is_active = parsed.data.is_active;
  if (parsed.data.is_featured !== void 0) patch.is_featured = parsed.data.is_featured;
  if (parsed.data.is_available !== void 0) patch.is_available = parsed.data.is_available;
  if (parsed.data.allow_fullscreen !== void 0) patch.allow_fullscreen = parsed.data.allow_fullscreen;
  if (parsed.data.thumbnail_url !== void 0) {
    const tCheck = validateThumbnailUrl(parsed.data.thumbnail_url);
    if (!tCheck.valid) {
      res.status(400).json({ error: tCheck.reason || "Invalid thumbnail URL." });
      return;
    }
    patch.thumbnail_url = tCheck.normalized || "";
  }
  if (parsed.data.embed_url !== void 0) {
    const eCheck = validateEmbedUrl(parsed.data.embed_url);
    if (!eCheck.valid || !eCheck.normalized) {
      res.status(400).json({ error: eCheck.reason || "Embed URL is not in the authorized origin allowlist." });
      return;
    }
    patch.embed_url = eCheck.normalized;
    patch.sandbox_policy = deriveSandboxPolicy(eCheck.normalized);
  }
  try {
    const updated = await store.updateGame(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: "Game not found." });
      return;
    }
    await store.addAuditLog({
      actor: req.adminActor || "admin",
      action: "game_updated",
      target_type: "game",
      target_id: updated.id,
      details: { title: updated.title, fields: Object.keys(patch) }
    });
    invalidateCatalogCache();
    res.json({ game: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/games/:id]", err);
    res.status(500).json({ error: "Failed to update game." });
  }
});
router.delete("/games/:id", async (req, res) => {
  try {
    const store = getStore();
    const existing = await store.getGameById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "Game not found." });
      return;
    }
    await store.deleteGame(req.params.id);
    if (existing.storage_prefix || existing.provider === "supabase_hosted") {
      const { buildGameRootPrefix: buildGameRootPrefix2, deleteStoragePrefix: deleteStoragePrefix2 } = await Promise.resolve().then(() => (init_supabase_storage(), supabase_storage_exports));
      await deleteStoragePrefix2(buildGameRootPrefix2(existing.id)).catch(
        (e) => console.warn("[DELETE /api/admin/games/:id] storage cleanup warning:", e)
      );
    }
    await store.addAuditLog({
      actor: req.adminActor || "admin",
      action: "game_deleted",
      target_type: "game",
      target_id: req.params.id,
      details: { title: existing.title, provider: existing.provider }
    });
    invalidateCatalogCache();
    res.json({ deleted: true });
  } catch (err) {
    console.error("[DELETE /api/admin/games/:id]", err);
    res.status(500).json({ error: "Failed to delete game." });
  }
});
router.get("/submissions", async (req, res) => {
  try {
    const status = sanitizePlainText(req.query.status, 30).toLowerCase() || "all";
    const items = await getStore().listSubmissions(status);
    res.json({ items });
  } catch (err) {
    console.error("[GET /api/admin/submissions]", err);
    res.status(500).json({ error: "Failed to load submissions." });
  }
});
var reviewSchema = z.object({
  decision: z.enum(["approved", "rejected", "needs_changes"]),
  review_notes: z.string().trim().max(500).optional().default(""),
  override_allowlist: z.boolean().optional().default(false)
});
router.post("/submissions/:id/review", async (req, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid review request." });
    return;
  }
  try {
    const store = getStore();
    const submission = await store.getSubmissionById(req.params.id);
    if (!submission) {
      res.status(404).json({ error: "Submission not found." });
      return;
    }
    let publishedGameId = submission.published_game_id;
    if (parsed.data.decision === "approved") {
      if (!submission.permission_confirmation) {
        res.status(400).json({ error: "Cannot approve a submission without confirmed distribution rights." });
        return;
      }
      const embedCheck = validateEmbedUrl(submission.embed_url, {
        allowUnlistedForPendingSubmission: parsed.data.override_allowlist
      });
      if (!embedCheck.valid || !embedCheck.normalized) {
        res.status(400).json({
          error: embedCheck.reason || "Embed origin is not in ALLOWED_EMBED_ORIGINS. Add the origin or confirm explicit override before publishing."
        });
        return;
      }
      const upserted = await store.upsertGameByProvider({
        provider_id: "developer_submission",
        provider_game_id: submission.tracking_code,
        title: submission.game_title,
        slug: slugify(submission.game_title),
        description: submission.game_description,
        controls: "",
        thumbnail_url: submission.thumbnail_url,
        embed_url: embedCheck.normalized,
        category_id: submission.category_id,
        tags: submission.tags,
        provider: "developer_submission",
        developer_name: submission.developer_name,
        distribution_permission: "developer_granted",
        platforms: { desktop: true, mobile: true },
        allow_fullscreen: true,
        sandbox_policy: deriveSandboxPolicy(embedCheck.normalized),
        is_approved: true,
        is_active: true,
        is_featured: false,
        is_available: true,
        source_url: null,
        last_checked_at: (/* @__PURE__ */ new Date()).toISOString()
      });
      publishedGameId = upserted.game.id;
    }
    const updated = await store.updateSubmission(submission.id, {
      status: parsed.data.decision,
      review_notes: sanitizePlainText(parsed.data.review_notes, 500) || null,
      published_game_id: publishedGameId,
      reviewed_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    await store.addAuditLog({
      actor: req.adminActor || "admin",
      action: `submission_${parsed.data.decision}`,
      target_type: "submission",
      target_id: submission.id,
      details: { trackingCode: submission.tracking_code, title: submission.game_title, publishedGameId }
    });
    invalidateCatalogCache();
    res.json({ submission: updated, publishedGameId });
  } catch (err) {
    console.error("[POST /api/admin/submissions/:id/review]", err);
    res.status(500).json({ error: "Failed to process submission review." });
  }
});
router.get("/analytics", async (_req, res) => {
  try {
    const summary = await getStore().getAnalyticsSummary();
    res.json(summary);
  } catch (err) {
    console.error("[GET /api/admin/analytics]", err);
    res.status(500).json({ error: "Failed to load analytics." });
  }
});
router.get("/audit-logs", async (_req, res) => {
  try {
    const items = await getStore().listAuditLogs(60);
    res.json({ items });
  } catch (err) {
    console.error("[GET /api/admin/audit-logs]", err);
    res.status(500).json({ error: "Failed to load audit logs." });
  }
});
var admin_games_default = router;

// server/routes/admin-storage.ts
init_config();
import crypto6 from "crypto";
import fs3 from "fs";
import os2 from "os";
import path3 from "path";
import { Router as Router2 } from "express";
import multer from "multer";
import { z as z2 } from "zod";
init_supabase_storage();

// server/services/zip-processor.ts
init_config();
import crypto5 from "crypto";
import fs2 from "fs";
import os from "os";
import path2 from "path";
import yauzl from "yauzl";
init_supabase_storage();
var BLOCKED_EXTENSIONS = /* @__PURE__ */ new Set([
  ".php",
  ".php3",
  ".php4",
  ".php5",
  ".phtml",
  ".phar",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".bin-exec",
  ".sh",
  ".bash",
  ".zsh",
  ".bat",
  ".cmd",
  ".ps1",
  ".psm1",
  ".vbs",
  ".msi",
  ".py",
  ".pyc",
  ".rb",
  ".pl",
  ".cgi",
  ".jsp",
  ".jspx",
  ".asp",
  ".aspx",
  ".cfm",
  ".jar",
  ".war",
  ".htaccess",
  ".htpasswd"
]);
var ALLOWED_EXTENSIONS = /* @__PURE__ */ new Set([
  ".html",
  ".htm",
  ".js",
  ".mjs",
  ".css",
  ".json",
  ".wasm",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".mp3",
  ".ogg",
  ".wav",
  ".m4a",
  ".mp4",
  ".webm",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".xml",
  ".txt",
  ".atlas",
  ".bin",
  ".data",
  ".pck",
  ".unityweb",
  ".br",
  ".gz",
  ".mem",
  ".symbols",
  ".map",
  ".glsl",
  ".vert",
  ".frag",
  ".obj",
  ".mtl",
  ".glb",
  ".gltf"
]);
var IGNORED_BASENAMES = /* @__PURE__ */ new Set([".ds_store", "thumbs.db", "desktop.ini"]);
function isZipMagicBytes(filePath) {
  const fd = fs2.openSync(filePath, "r");
  try {
    const header = Buffer.alloc(4);
    const bytesRead = fs2.readSync(fd, header, 0, 4, 0);
    if (bytesRead < 4) return false;
    return header[0] === 80 && header[1] === 75 && (header[2] === 3 || header[2] === 5 || header[2] === 7) && (header[3] === 4 || header[3] === 6 || header[3] === 8);
  } finally {
    fs2.closeSync(fd);
  }
}
function sanitizeArchiveEntryPath(rawName) {
  if (!rawName || rawName.includes("\0")) return null;
  const normalized = rawName.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) return null;
  if (normalized.startsWith("__MACOSX/")) return null;
  const segments = normalized.split("/").filter((s) => s.length > 0);
  if (segments.length === 0) return null;
  for (const seg of segments) {
    if (seg === "." || seg === ".." || seg.includes("\0")) return null;
  }
  const base = segments[segments.length - 1].toLowerCase();
  if (IGNORED_BASENAMES.has(base)) return null;
  return segments.join("/");
}
function isSymlinkEntry(externalFileAttributes) {
  const unixMode = externalFileAttributes >>> 16 & 61440;
  return unixMode === 40960;
}
async function computeSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto5.createHash("sha256");
    const rs = fs2.createReadStream(filePath);
    rs.on("error", reject);
    rs.on("data", (chunk) => hash.update(chunk));
    rs.on("end", () => resolve(hash.digest("hex")));
  });
}
function isDisallowedFile(safeRelPath) {
  const base = path2.posix.basename(safeRelPath).toLowerCase();
  if (base === ".env" || base.startsWith(".env.") || base === ".htaccess") {
    return `Forbidden configuration file "${base}".`;
  }
  const ext = path2.posix.extname(safeRelPath).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return `Blocked executable or server-side file type "${ext}" (${safeRelPath}).`;
  }
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
    return `Unsupported file extension "${ext}" (${safeRelPath}).`;
  }
  return null;
}
function detectEntryPointAndRoot(extractDir, extractedFiles) {
  const lowerMatch = (rel) => rel.toLowerCase();
  if (extractedFiles.some((f) => lowerMatch(f) === "index.html")) {
    const exact = extractedFiles.find((f) => lowerMatch(f) === "index.html");
    return { contentDir: extractDir, entryPoint: exact };
  }
  const topSegments = new Set(extractedFiles.map((f) => f.split("/")[0]));
  if (topSegments.size === 1) {
    const wrapper = Array.from(topSegments)[0];
    const wrapperDir = path2.resolve(extractDir, wrapper);
    if (wrapperDir.startsWith(extractDir + path2.sep) && fs2.existsSync(wrapperDir) && fs2.statSync(wrapperDir).isDirectory()) {
      const innerFiles = extractedFiles.filter((f) => f.startsWith(`${wrapper}/`)).map((f) => f.slice(wrapper.length + 1));
      const innerIndex = innerFiles.find((f) => lowerMatch(f) === "index.html");
      if (innerIndex) {
        return { contentDir: wrapperDir, entryPoint: innerIndex };
      }
    }
  }
  const htmlFiles = extractedFiles.filter((f) => /\.html?$/i.test(f)).sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  if (htmlFiles.length > 0) {
    return { contentDir: extractDir, entryPoint: htmlFiles[0] };
  }
  throw new Error("Archive does not contain an HTML5 entry point (index.html).");
}
async function extractAndValidateZip(zipFilePath, extractDir, onExtractProgress) {
  if (!isZipMagicBytes(zipFilePath)) {
    throw new Error("Uploaded file is not a valid ZIP archive.");
  }
  const stat = await fs2.promises.stat(zipFilePath);
  if (stat.size > appConfig.uploadMaxZipBytes) {
    throw new Error(
      `ZIP archive exceeds maximum allowed size (${Math.round(appConfig.uploadMaxZipBytes / (1024 * 1024))} MB).`
    );
  }
  await fs2.promises.mkdir(extractDir, { recursive: true });
  return new Promise((resolve, reject) => {
    yauzl.open(zipFilePath, { lazyEntries: true, autoClose: true, validateEntrySizes: true }, (openErr, zipfile) => {
      if (openErr || !zipfile) {
        reject(new Error("Malformed or unreadable ZIP archive."));
        return;
      }
      let failed = false;
      let fileCount = 0;
      let totalExtractedBytes = 0;
      const extractedFiles = [];
      const fail = (err) => {
        if (failed) return;
        failed = true;
        try {
          zipfile.close();
        } catch {
        }
        reject(err);
      };
      zipfile.on("error", () => fail(new Error("ZIP archive appears corrupted.")));
      zipfile.on("entry", (entry) => {
        if (failed) return;
        if (isSymlinkEntry(entry.externalFileAttributes)) {
          fail(new Error(`Rejected symbolic link inside archive: "${entry.fileName}".`));
          return;
        }
        if (entry.fileName.endsWith("/")) {
          zipfile.readEntry();
          return;
        }
        const safeRel = sanitizeArchiveEntryPath(entry.fileName);
        if (!safeRel) {
          if (entry.fileName.includes("..") || entry.fileName.startsWith("/") || /^[a-zA-Z]:/.test(entry.fileName)) {
            fail(new Error(`Rejected unsafe path traversal entry: "${entry.fileName}".`));
            return;
          }
          zipfile.readEntry();
          return;
        }
        const blockedReason = isDisallowedFile(safeRel);
        if (blockedReason) {
          fail(new Error(blockedReason));
          return;
        }
        fileCount++;
        if (fileCount > appConfig.uploadMaxFiles) {
          fail(new Error(`Archive exceeds maximum file count limit (${appConfig.uploadMaxFiles} files).`));
          return;
        }
        const declaredSize = Number(entry.uncompressedSize || 0);
        if (totalExtractedBytes + declaredSize > appConfig.uploadMaxExtractedBytes) {
          fail(
            new Error(
              `Extracted archive exceeds maximum allowed size (${Math.round(appConfig.uploadMaxExtractedBytes / (1024 * 1024))} MB).`
            )
          );
          return;
        }
        const targetPath = path2.resolve(extractDir, safeRel);
        if (!targetPath.startsWith(extractDir + path2.sep)) {
          fail(new Error(`Rejected path escaping extraction directory: "${entry.fileName}".`));
          return;
        }
        fs2.promises.mkdir(path2.dirname(targetPath), { recursive: true }).then(() => {
          zipfile.openReadStream(entry, (streamErr, readStream) => {
            if (failed) return;
            if (streamErr || !readStream) {
              fail(new Error(`Failed to extract entry "${safeRel}".`));
              return;
            }
            const writeStream = fs2.createWriteStream(targetPath, { flags: "w" });
            let entryBytes = 0;
            readStream.on("data", (chunk) => {
              if (failed) return;
              entryBytes += chunk.length;
              totalExtractedBytes += chunk.length;
              if (totalExtractedBytes > appConfig.uploadMaxExtractedBytes) {
                readStream.destroy();
                writeStream.destroy();
                fail(
                  new Error(
                    `ZIP bomb protection triggered: extracted data exceeded ${Math.round(appConfig.uploadMaxExtractedBytes / (1024 * 1024))} MB.`
                  )
                );
              }
            });
            readStream.on("error", () => fail(new Error(`Error reading archive entry "${safeRel}".`)));
            writeStream.on("error", () => fail(new Error(`Error writing archive entry "${safeRel}".`)));
            writeStream.on("finish", () => {
              if (failed) return;
              extractedFiles.push(safeRel);
              const approxPct = Math.min(
                100,
                Math.round(fileCount / Math.max(1, zipfile.entryCount || fileCount) * 100)
              );
              onExtractProgress?.(approxPct, fileCount, totalExtractedBytes);
              zipfile.readEntry();
            });
            readStream.pipe(writeStream);
          });
        }).catch(() => fail(new Error("Failed to create isolated extraction directory.")));
      });
      zipfile.on("end", () => {
        if (failed) return;
        if (extractedFiles.length === 0) {
          reject(new Error("Archive contains no valid game files."));
          return;
        }
        try {
          const { contentDir, entryPoint } = detectEntryPointAndRoot(extractDir, extractedFiles);
          resolve({
            contentDir,
            entryPoint,
            fileCount: extractedFiles.length,
            totalSize: totalExtractedBytes
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error("Failed to detect game entry point."));
        }
      });
      zipfile.readEntry();
    });
  });
}
var runningWorkers = 0;
var jobQueue = [];
function enqueueUploadTask(task) {
  jobQueue.push(task);
  drainQueue();
}
function drainQueue() {
  while (runningWorkers < appConfig.uploadMaxConcurrency && jobQueue.length > 0) {
    const task = jobQueue.shift();
    runningWorkers++;
    task().catch((err) => console.error("[UploadWorker]", err)).finally(() => {
      runningWorkers--;
      drainQueue();
    });
  }
}
function scheduleGameZipProcessing(input) {
  enqueueUploadTask(async () => {
    const store = getStore();
    const tempExtractDir = path2.resolve(os.tmpdir(), `vexplay-extract-${input.jobId}`);
    const versionId = crypto5.randomUUID();
    const storagePrefix = buildVersionStoragePrefix(input.gameId, versionId);
    let uploadStarted = false;
    try {
      await store.updateUploadJob(input.jobId, {
        status: "validating",
        progress: 10
      });
      const checksumSha256 = await computeSha256(input.zipFilePath);
      await store.updateUploadJob(input.jobId, {
        status: "extracting",
        progress: 25
      });
      const extracted = await extractAndValidateZip(input.zipFilePath, tempExtractDir, (pct, files, bytes) => {
        const mapped = 25 + Math.round(pct * 0.3);
        void store.updateUploadJob(input.jobId, {
          progress: Math.min(55, mapped),
          total_files: files,
          extracted_size: bytes
        });
      });
      await store.updateUploadJob(input.jobId, {
        status: "uploading",
        progress: 60,
        total_files: extracted.fileCount,
        extracted_size: extracted.totalSize
      });
      uploadStarted = true;
      await uploadDirectoryToSupabaseStorage(extracted.contentDir, storagePrefix, (uploaded, total) => {
        const mapped = 60 + Math.round(uploaded / Math.max(1, total) * 35);
        if (uploaded === total || uploaded % 5 === 0) {
          void store.updateUploadJob(input.jobId, {
            progress: Math.min(95, mapped)
          });
        }
      });
      const version = await store.createGameVersion({
        id: versionId,
        game_id: input.gameId,
        version_number: input.versionNumber,
        storage_prefix: storagePrefix,
        entry_file: extracted.entryPoint,
        total_files: extracted.fileCount,
        extracted_size: extracted.totalSize,
        notes: input.notes || `Uploaded archive (${extracted.fileCount} files)`,
        checksum_sha256: checksumSha256,
        created_by: input.actor
      });
      const playbackUrl = buildGameHostUrl(input.gameId, version.id, extracted.entryPoint);
      const nextStatus = input.publishImmediately ? "approved" : "pending";
      await store.updateGame(input.gameId, {
        storage_prefix: storagePrefix,
        entry_file: extracted.entryPoint,
        current_version_id: version.id,
        current_version: input.versionNumber,
        embed_url: playbackUrl,
        sandbox_policy: deriveSandboxPolicy(playbackUrl),
        status: nextStatus,
        is_approved: input.publishImmediately,
        is_active: true,
        is_available: true
      });
      await store.updateUploadJob(input.jobId, {
        version_id: version.id,
        status: "completed",
        progress: 100,
        total_files: extracted.fileCount,
        extracted_size: extracted.totalSize,
        error_message: null,
        completed_at: (/* @__PURE__ */ new Date()).toISOString()
      });
      await store.addAuditLog({
        actor: input.actor,
        action: input.versionNumber === 1 ? "game_zip_uploaded" : "game_version_uploaded",
        target_type: "game",
        target_id: input.gameId,
        details: {
          versionId: version.id,
          versionNumber: input.versionNumber,
          storagePrefix,
          entryFile: extracted.entryPoint,
          totalFiles: extracted.fileCount,
          extractedSize: extracted.totalSize,
          status: nextStatus
        }
      });
      invalidateCatalogCache();
    } catch (err) {
      const message = err instanceof Error ? err.message : "ZIP processing failed.";
      if (uploadStarted) {
        await deleteStoragePrefix(storagePrefix).catch(() => {
        });
      }
      if (input.cleanupGameOnFailure) {
        await store.deleteGame(input.gameId).catch(() => {
        });
      }
      await store.updateUploadJob(input.jobId, {
        status: "failed",
        error_message: message,
        completed_at: (/* @__PURE__ */ new Date()).toISOString()
      });
      await store.addAuditLog({
        actor: input.actor,
        action: "game_zip_upload_failed",
        target_type: "game_upload",
        target_id: input.jobId,
        details: { gameId: input.gameId, error: message }
      });
    } finally {
      await fs2.promises.rm(tempExtractDir, { recursive: true, force: true }).catch(() => {
      });
      await fs2.promises.rm(input.zipFilePath, { force: true }).catch(() => {
      });
    }
  });
}

// server/routes/admin-storage.ts
var router2 = Router2();
router2.use(requireAdmin);
router2.use(adminActionLimiter);
var UPLOAD_TEMP_DIR = path3.resolve(os2.tmpdir(), "vexplay-zip-uploads");
fs3.mkdirSync(UPLOAD_TEMP_DIR, { recursive: true });
var ALLOWED_THUMB_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif"
};
var uploadMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_TEMP_DIR),
    filename: (_req, file, cb) => {
      const ext = path3.extname(file.originalname || "").toLowerCase();
      const safeExt = ext === ".zip" || ALLOWED_THUMB_EXT[ext] ? ext : ".bin";
      cb(null, `upload-${Date.now()}-${crypto6.randomBytes(6).toString("hex")}${safeExt}`);
    }
  }),
  limits: {
    fileSize: Math.max(appConfig.uploadMaxZipBytes, 5 * 1024 * 1024),
    files: 2
  },
  fileFilter: (_req, file, cb) => {
    const ext = path3.extname(file.originalname || "").toLowerCase();
    if (file.fieldname === "archive") {
      if (ext !== ".zip") {
        cb(new Error("Only .zip HTML5 game archives are accepted."));
        return;
      }
      cb(null, true);
      return;
    }
    if (file.fieldname === "thumbnail") {
      if (!ALLOWED_THUMB_EXT[ext]) {
        cb(new Error("Thumbnail must be a PNG, JPG, WebP, or GIF image."));
        return;
      }
      cb(null, true);
      return;
    }
    cb(new Error("Unexpected upload field."));
  }
});
var handleFieldsUpload = (req, res, next) => {
  uploadMiddleware.fields([
    { name: "archive", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 }
  ])(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({
          error: `ZIP file exceeds the ${Math.round(appConfig.uploadMaxZipBytes / (1024 * 1024))} MB limit.`
        });
        return;
      }
      res.status(400).json({ error: `Upload rejected: ${err.message}` });
      return;
    }
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Invalid upload." });
      return;
    }
    next();
  });
};
router2.get("/overview", async (_req, res) => {
  try {
    const store = getStore();
    const [overview, hostedRes, recentJobs] = await Promise.all([
      store.getStorageOverview(),
      store.queryGames({ includeUnapproved: true, provider: "supabase_hosted", limit: 50, page: 1 }),
      store.listUploadJobs(30)
    ]);
    res.json({
      ...overview,
      noconfigBackendUrl: appConfig.noconfigBackendUrl,
      hostedGames: hostedRes.items,
      recentJobs
    });
  } catch (err) {
    console.error("[GET /api/admin/storage/overview]", err);
    res.status(500).json({ error: "Failed to load storage overview." });
  }
});
router2.post("/diagnostics", async (_req, res) => {
  try {
    const jobs = await getStore().listUploadJobs(30);
    const recentErrors = jobs.filter((j) => j.status === "failed" && j.error_message).slice(0, 8).map((j) => ({
      id: j.id,
      original_filename: j.original_filename,
      error_message: j.error_message || "Unknown error",
      created_at: j.created_at
    }));
    const result = await runStorageDiagnostics(recentErrors);
    res.json(result);
  } catch (err) {
    console.error("[POST /api/admin/storage/diagnostics]", err);
    res.status(500).json({ error: "Failed to run storage diagnostics." });
  }
});
router2.get("/jobs", async (_req, res) => {
  try {
    const items = await getStore().listUploadJobs(40);
    res.json({ items });
  } catch (err) {
    console.error("[GET /api/admin/storage/jobs]", err);
    res.status(500).json({ error: "Failed to load upload history." });
  }
});
router2.get("/jobs/:jobId", async (req, res) => {
  try {
    const job = await getStore().getUploadJob(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Upload job not found." });
      return;
    }
    res.json({ job });
  } catch (err) {
    console.error("[GET /api/admin/storage/jobs/:jobId]", err);
    res.status(500).json({ error: "Failed to load upload job status." });
  }
});
router2.post("/preview-url", async (req, res) => {
  try {
    const gameId = sanitizePlainText(req.body?.gameId, 100);
    const versionId = sanitizePlainText(req.body?.versionId, 100);
    if (!gameId || !versionId) {
      res.status(400).json({ error: "gameId and versionId are required." });
      return;
    }
    const store = getStore();
    const version = await store.getGameVersionById(versionId);
    if (!version || version.game_id !== gameId) {
      res.status(404).json({ error: "Game version not found." });
      return;
    }
    const { token, exp } = signPreviewToken(gameId, versionId);
    const baseUrl = buildGameHostUrl(gameId, versionId, version.entry_file);
    res.json({
      previewUrl: `${baseUrl}?preview=${encodeURIComponent(token)}&exp=${exp}`,
      sandbox: "allow-scripts allow-pointer-lock",
      expiresAt: new Date(exp).toISOString()
    });
  } catch (err) {
    console.error("[POST /api/admin/storage/preview-url]", err);
    res.status(500).json({ error: "Failed to create preview URL." });
  }
});
var newGameMetaSchema = z2.object({
  title: z2.string().trim().min(2, "Title must be at least 2 characters.").max(120),
  description: z2.string().trim().min(10, "Description must be at least 10 characters.").max(2e3),
  category_slug: z2.string().trim().min(1).max(60).default("arcade"),
  developer_name: z2.string().trim().min(1).max(100).default("Independent Studio"),
  controls: z2.string().trim().max(400).optional().default(""),
  thumbnail_url: z2.string().trim().max(1e3).optional().default(""),
  tags: z2.string().trim().max(300).optional().default(""),
  notes: z2.string().trim().max(400).optional().default(""),
  publish: z2.union([z2.boolean(), z2.string()]).optional().default("false")
});
router2.post("/upload", uploadLimiter, handleFieldsUpload, async (req, res) => {
  const files = req.files;
  const archiveFile = files?.archive?.[0];
  const thumbFile = files?.thumbnail?.[0];
  const cleanupTemp = async () => {
    if (archiveFile) await fs3.promises.rm(archiveFile.path, { force: true }).catch(() => {
    });
    if (thumbFile) await fs3.promises.rm(thumbFile.path, { force: true }).catch(() => {
    });
  };
  if (!archiveFile) {
    await cleanupTemp();
    res.status(400).json({ error: "Please select an HTML5 game ZIP archive to upload." });
    return;
  }
  if (!isSupabaseStorageConfigured()) {
    await cleanupTemp();
    res.status(503).json({
      error: "Supabase Storage is not configured on this server. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_GAMES_BUCKET=games in your server environment variables, run supabase/migrations/20261222_supabase_storage_games.sql, and try again."
    });
    return;
  }
  const parsed = newGameMetaSchema.safeParse(req.body);
  if (!parsed.success) {
    await cleanupTemp();
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid game metadata." });
    return;
  }
  const thumbCheck = validateThumbnailUrl(parsed.data.thumbnail_url);
  if (!thumbCheck.valid) {
    await cleanupTemp();
    res.status(400).json({ error: thumbCheck.reason || "Invalid thumbnail URL." });
    return;
  }
  try {
    const store = getStore();
    const category = await store.getCategoryBySlug(parsed.data.category_slug);
    const title = sanitizePlainText(parsed.data.title, 120);
    const description = sanitizeMultilineText(parsed.data.description, 2e3);
    const developerName = sanitizePlainText(parsed.data.developer_name, 100);
    const controls = sanitizePlainText(parsed.data.controls, 400);
    const tags = sanitizeTags(parsed.data.tags);
    const publishImmediately = parsed.data.publish === true || parsed.data.publish === "true" || parsed.data.publish === "1";
    const providerGameId = `sb-${crypto6.randomBytes(6).toString("hex")}`;
    const upserted = await store.upsertGameByProvider({
      provider_id: "supabase_hosted",
      provider_game_id: providerGameId,
      title,
      slug: slugify(title),
      description,
      controls,
      thumbnail_url: thumbCheck.normalized || "",
      embed_url: `/game-host/${providerGameId}/pending/index.html`,
      // updated after upload succeeds
      category_id: category?.id || null,
      tags,
      provider: "supabase_hosted",
      developer_name: developerName,
      distribution_permission: "supabase_hosted",
      platforms: { desktop: true, mobile: true },
      allow_fullscreen: true,
      sandbox_policy: "allow-scripts allow-pointer-lock",
      is_approved: false,
      is_active: true,
      is_featured: false,
      is_available: false,
      status: "pending",
      storage_prefix: null,
      entry_file: "index.html",
      current_version_id: null,
      current_version: 0,
      source_url: null,
      last_checked_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    if (thumbFile) {
      const ext = path3.extname(thumbFile.originalname || "").toLowerCase();
      const mime = ALLOWED_THUMB_EXT[ext] || "image/png";
      if (thumbFile.size > 5 * 1024 * 1024) {
        await store.deleteGame(upserted.game.id);
        await cleanupTemp();
        res.status(413).json({ error: "Thumbnail image must be smaller than 5 MB." });
        return;
      }
      const thumbBuf = await fs3.promises.readFile(thumbFile.path);
      const uploadedThumbUrl = await uploadThumbnailToSupabaseStorage(upserted.game.id, thumbBuf, ext, mime);
      await store.updateGame(upserted.game.id, { thumbnail_url: uploadedThumbUrl });
      await fs3.promises.rm(thumbFile.path, { force: true }).catch(() => {
      });
    }
    const job = await store.createUploadJob({
      game_id: upserted.game.id,
      version_id: null,
      uploaded_by: req.adminActor || "admin",
      original_filename: sanitizePlainText(archiveFile.originalname || "game.zip", 180),
      status: "queued",
      progress: 5,
      total_files: 0,
      extracted_size: 0,
      compressed_size: archiveFile.size,
      error_message: null
    });
    scheduleGameZipProcessing({
      jobId: job.id,
      gameId: upserted.game.id,
      versionNumber: 1,
      zipFilePath: archiveFile.path,
      publishImmediately,
      notes: sanitizePlainText(parsed.data.notes, 400) || "Initial release",
      actor: req.adminActor || "admin",
      cleanupGameOnFailure: true
    });
    res.status(202).json({ job, game: upserted.game });
  } catch (err) {
    await cleanupTemp();
    if (err instanceof StorageNotConfiguredError) {
      res.status(503).json({ error: err.message });
      return;
    }
    console.error("[POST /api/admin/storage/upload]", err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to queue game ZIP upload." });
  }
});
router2.post("/games/:gameId/versions", uploadLimiter, handleFieldsUpload, async (req, res) => {
  const files = req.files;
  const archiveFile = files?.archive?.[0];
  const thumbFile = files?.thumbnail?.[0];
  const cleanupTemp = async () => {
    if (archiveFile) await fs3.promises.rm(archiveFile.path, { force: true }).catch(() => {
    });
    if (thumbFile) await fs3.promises.rm(thumbFile.path, { force: true }).catch(() => {
    });
  };
  if (!archiveFile) {
    await cleanupTemp();
    res.status(400).json({ error: "Please select a ZIP archive for the new version." });
    return;
  }
  if (!isSupabaseStorageConfigured()) {
    await cleanupTemp();
    res.status(503).json({
      error: "Supabase Storage is not configured on this server. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_GAMES_BUCKET=games first."
    });
    return;
  }
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      await cleanupTemp();
      res.status(404).json({ error: "Game not found." });
      return;
    }
    const existingVersions = await store.listGameVersions(game.id);
    const maxVersion = existingVersions.reduce((m, v) => Math.max(m, v.version_number), game.current_version || 0);
    const nextVersion = maxVersion + 1;
    const notes = sanitizePlainText(req.body?.notes, 400) || `Version ${nextVersion}`;
    const publishImmediately = req.body?.publish === "true" || req.body?.publish === true || req.body?.publish === void 0 && game.is_approved;
    if (thumbFile) await fs3.promises.rm(thumbFile.path, { force: true }).catch(() => {
    });
    const job = await store.createUploadJob({
      game_id: game.id,
      version_id: null,
      uploaded_by: req.adminActor || "admin",
      original_filename: sanitizePlainText(archiveFile.originalname || `v${nextVersion}.zip`, 180),
      status: "queued",
      progress: 5,
      total_files: 0,
      extracted_size: 0,
      compressed_size: archiveFile.size,
      error_message: null
    });
    scheduleGameZipProcessing({
      jobId: job.id,
      gameId: game.id,
      versionNumber: nextVersion,
      zipFilePath: archiveFile.path,
      publishImmediately,
      notes,
      actor: req.adminActor || "admin",
      cleanupGameOnFailure: false
    });
    res.status(202).json({ job, nextVersion });
  } catch (err) {
    await cleanupTemp();
    console.error("[POST /api/admin/storage/games/:gameId/versions]", err);
    res.status(500).json({ error: "Failed to queue new game version upload." });
  }
});
router2.get("/games/:gameId/versions", async (req, res) => {
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      res.status(404).json({ error: "Game not found." });
      return;
    }
    const items = await store.listGameVersions(game.id);
    res.json({ game, items });
  } catch (err) {
    console.error("[GET /api/admin/storage/games/:gameId/versions]", err);
    res.status(500).json({ error: "Failed to load game versions." });
  }
});
router2.post("/games/:gameId/versions/:versionId/rollback", async (req, res) => {
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      res.status(404).json({ error: "Game not found." });
      return;
    }
    const version = await store.getGameVersionById(req.params.versionId);
    if (!version || version.game_id !== game.id) {
      res.status(404).json({ error: "Requested version does not exist." });
      return;
    }
    const playbackUrl = buildGameHostUrl(game.id, version.id, version.entry_file);
    const updated = await store.updateGame(game.id, {
      storage_prefix: version.storage_prefix,
      entry_file: version.entry_file,
      current_version_id: version.id,
      current_version: version.version_number,
      embed_url: playbackUrl,
      sandbox_policy: deriveSandboxPolicy(playbackUrl),
      is_available: true
    });
    await store.addAuditLog({
      actor: req.adminActor || "admin",
      action: "game_version_rollback",
      target_type: "game",
      target_id: game.id,
      details: {
        fromVersionId: game.current_version_id,
        toVersionId: version.id,
        toVersionNumber: version.version_number
      }
    });
    invalidateCatalogCache();
    res.json({ game: updated, activeVersion: version });
  } catch (err) {
    console.error("[POST /api/admin/storage/games/:gameId/versions/:versionId/rollback]", err);
    res.status(500).json({ error: "Failed to roll back game version." });
  }
});
router2.delete("/games/:gameId/versions/:versionId", async (req, res) => {
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      res.status(404).json({ error: "Game not found." });
      return;
    }
    const version = await store.getGameVersionById(req.params.versionId);
    if (!version || version.game_id !== game.id) {
      res.status(404).json({ error: "Version not found." });
      return;
    }
    if (game.current_version_id === version.id) {
      res.status(400).json({ error: "Cannot delete the active version. Roll back to another version first." });
      return;
    }
    const deletedObjects = await deleteStoragePrefix(version.storage_prefix);
    await store.deleteGameVersion(game.id, version.id);
    await store.addAuditLog({
      actor: req.adminActor || "admin",
      action: "game_version_deleted",
      target_type: "game",
      target_id: game.id,
      details: { versionId: version.id, versionNumber: version.version_number, deletedObjects }
    });
    res.json({ deleted: true, deletedObjects });
  } catch (err) {
    console.error("[DELETE /api/admin/storage/games/:gameId/versions/:versionId]", err);
    res.status(500).json({ error: "Failed to delete game version." });
  }
});
router2.delete("/games/:gameId", async (req, res) => {
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      res.status(404).json({ error: "Game not found." });
      return;
    }
    let deletedObjects = 0;
    if (game.storage_prefix || game.provider === "supabase_hosted") {
      deletedObjects = await deleteStoragePrefix(buildGameRootPrefix(game.id)).catch(() => 0);
    }
    await store.deleteGame(game.id);
    await store.addAuditLog({
      actor: req.adminActor || "admin",
      action: "hosted_game_deleted",
      target_type: "game",
      target_id: game.id,
      details: { title: game.title, deletedObjects }
    });
    invalidateCatalogCache();
    res.json({ deleted: true, deletedObjects });
  } catch (err) {
    console.error("[DELETE /api/admin/storage/games/:gameId]", err);
    res.status(500).json({ error: "Failed to delete hosted game." });
  }
});
var admin_storage_default = router2;

// server/routes/analytics.ts
import { Router as Router3 } from "express";
import { z as z3 } from "zod";

// server/services/game-analytics.ts
async function trackGameEvent(slug, eventType) {
  const store = getStore();
  const game = await store.getGameBySlug(slug, false);
  if (!game) return false;
  await store.recordAnalyticsEvent(game.id, game.category_id, eventType);
  invalidateCatalogCache();
  return true;
}

// server/routes/analytics.ts
var router3 = Router3();
var eventSchema = z3.object({
  slug: z3.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/i),
  event: z3.enum(["page_view", "play_click", "game_launch"])
});
router3.post("/event", analyticsLimiter, async (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid analytics event payload." });
    return;
  }
  try {
    const ok = await trackGameEvent(parsed.data.slug.toLowerCase(), parsed.data.event);
    if (!ok) {
      res.status(404).json({ error: "Game not found." });
      return;
    }
    res.json({ recorded: true });
  } catch (err) {
    console.error("[POST /api/analytics/event]", err);
    res.status(500).json({ error: "Failed to record analytics event." });
  }
});
var analytics_default = router3;

// server/routes/auth.ts
import { Router as Router4 } from "express";
import { z as z4 } from "zod";
var router4 = Router4();
var setupSchema = z4.object({
  email: z4.string().email("Enter a valid admin email address.").max(120),
  password: z4.string().min(8, "Password must be at least 8 characters.").max(128)
});
var loginSchema = z4.object({
  password: z4.string().min(1, "Password or passcode is required.").max(128)
});
router4.get("/status", async (_req, res) => {
  const status = await getAuthStatus();
  res.json(status);
});
router4.post("/setup", authLimiter, async (req, res) => {
  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid setup input." });
    return;
  }
  try {
    const result = await claimInitialAdmin(parsed.data.password, parsed.data.email);
    res.status(201).json(result);
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : "Setup already completed." });
  }
});
router4.post("/login", authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid login input." });
    return;
  }
  const result = await loginAdmin(parsed.data.password);
  if (!result) {
    res.status(401).json({ error: "Incorrect administrator passcode or password." });
    return;
  }
  res.json(result);
});
router4.get("/me", requireAdmin, (req, res) => {
  res.json({ actor: req.adminActor, role: "admin" });
});
router4.post("/logout", (_req, res) => {
  res.json({ ok: true });
});
var auth_default = router4;

// server/routes/categories.ts
import { Router as Router5 } from "express";
var router5 = Router5();
router5.get("/", async (_req, res) => {
  try {
    const items = await getCachedCategories();
    res.json({ items });
  } catch (err) {
    console.error("[GET /api/categories]", err);
    res.status(500).json({ error: "Failed to load categories." });
  }
});
var categories_default = router5;

// server/routes/game-providers.ts
import { Router as Router6 } from "express";
import { z as z5 } from "zod";

// server/providers/developer-submissions.ts
var DeveloperSubmissionProvider = class {
  constructor() {
    this.id = "developer_submission";
    this.displayName = "Independent Developers";
    this.permissionBasis = "Explicit developer rights confirmation + server-side admin approval";
  }
  async fetchGames() {
    const store = getStore();
    const approved = await store.listSubmissions("approved");
    const categories = await store.listCategories(false);
    const catById = new Map(categories.map((c) => [c.id, c.slug]));
    const games = approved.filter((s) => s.permission_confirmation).map((s) => ({
      provider_id: this.id,
      provider_game_id: s.tracking_code,
      title: sanitizePlainText(s.game_title, 120),
      description: sanitizeMultilineText(s.game_description, 2e3),
      thumbnail_url: s.thumbnail_url,
      embed_url: s.embed_url,
      category_slug: s.category_id && catById.get(s.category_id) || "arcade",
      tags: sanitizeTags(s.tags),
      provider: this.id,
      developer_name: sanitizePlainText(s.developer_name, 100),
      distribution_permission: "developer_granted",
      platforms: { desktop: true, mobile: true },
      allow_fullscreen: true,
      sandbox_policy: "allow-scripts allow-same-origin",
      source_url: null
    }));
    return {
      games,
      totalAvailable: games.length,
      completeSnapshot: false,
      errors: [],
      mode: "live"
    };
  }
};

// server/providers/gamearter.ts
init_config();
var SIMULATED_GAMEARTER_FEED = [
  {
    provider_id: "gamearter",
    provider_game_id: "ga-sim-canyon-apex",
    title: "Canyon Apex GT",
    description: "High-altitude desert circuit racing with responsive drift physics and ghost lap timers. (Simulated GameArter catalog entry for testing.)",
    controls: "Arrow keys or WASD to drive, Shift to drift.",
    thumbnail_url: "",
    embed_url: "https://www.gamearter.com/game/canyon-apex-gt",
    category_slug: "racing",
    tags: ["racing", "drift", "3d", "simulated-feed"],
    provider: "gamearter",
    developer_name: "GameArter Partner Studio",
    distribution_permission: "authorized_api",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts allow-same-origin allow-pointer-lock",
    source_url: "https://www.gamearter.com/api/v1/catalog"
  },
  {
    provider_id: "gamearter",
    provider_game_id: "ga-sim-brick-bastion",
    title: "Brick Bastion",
    description: "Construct defensive stone bastions and hold narrow valley passes against escalating waves. (Simulated GameArter catalog entry for testing.)",
    controls: "Mouse click to build and upgrade turrets.",
    thumbnail_url: "",
    embed_url: "https://www.gamearter.com/game/brick-bastion",
    category_slug: "strategy",
    tags: ["strategy", "tower-defense", "simulated-feed"],
    provider: "gamearter",
    developer_name: "GameArter Partner Studio",
    distribution_permission: "authorized_api",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts allow-same-origin",
    source_url: "https://www.gamearter.com/api/v1/catalog"
  },
  {
    provider_id: "gamearter",
    provider_game_id: "ga-sim-metro-tiles",
    title: "Metro Tiles",
    description: "Connect subterranean transit lines across busy district grids in this minimal commuter puzzle. (Simulated GameArter catalog entry for testing.)",
    controls: "Drag between stations to route clean lines.",
    thumbnail_url: "",
    embed_url: "https://www.gamearter.com/game/metro-tiles",
    category_slug: "puzzle",
    tags: ["puzzle", "transit", "minimalist", "simulated-feed"],
    provider: "gamearter",
    developer_name: "GameArter Partner Studio",
    distribution_permission: "authorized_api",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts allow-same-origin",
    source_url: "https://www.gamearter.com/api/v1/catalog"
  }
];
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
var GameArterProvider = class {
  constructor() {
    this.id = "gamearter";
    this.displayName = "GameArter Catalog API";
    this.permissionBasis = "Open publisher distribution API (https://www.gamearter.com/api/v1/catalog)";
  }
  async fetchGames(options = {}) {
    if (options.simulated) {
      return {
        games: SIMULATED_GAMEARTER_FEED,
        totalAvailable: SIMULATED_GAMEARTER_FEED.length,
        completeSnapshot: false,
        errors: [],
        mode: "simulated"
      };
    }
    const baseCheck = validatePublicHttpUrl(appConfig.gameArterBaseUrl, "GameArter base URL");
    if (!baseCheck.valid || !baseCheck.normalized) {
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [{ reason: baseCheck.reason || "Invalid GameArter base URL configuration." }],
        mode: "live"
      };
    }
    const limit = Math.min(50, Math.max(1, options.limit || 12));
    const offset = Math.max(0, options.offset || 0);
    const listUrl = `${baseCheck.normalized.replace(/\/+$/, "")}/games?limit=${limit}&offset=${offset}`;
    const errors = [];
    const games = [];
    const headers = {
      Accept: "application/json",
      "User-Agent": "VEXPLAY-CatalogSync/1.0"
    };
    if (appConfig.gameArterApiKey) {
      headers.Authorization = `Bearer ${appConfig.gameArterApiKey}`;
    }
    let payload;
    try {
      const res = await fetch(listUrl, {
        headers,
        signal: AbortSignal.timeout(12e3)
      });
      if (!res.ok) {
        return {
          games: [],
          totalAvailable: 0,
          completeSnapshot: false,
          errors: [{ reason: `GameArter API returned HTTP ${res.status}.` }],
          mode: "live"
        };
      }
      payload = await res.json();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error reaching GameArter API.";
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [{ reason: `GameArter fetch failed: ${msg}` }],
        mode: "live"
      };
    }
    const items = Array.isArray(payload.games) ? payload.games : [];
    for (const item of items) {
      if (!item.slug || !item.name) {
        errors.push({ title: item.name, reason: "Skipped GameArter entry missing slug or name." });
        continue;
      }
      const safeSlug = sanitizePlainText(item.slug, 100);
      if (!/^[a-z0-9-]+$/i.test(safeSlug)) {
        errors.push({ provider_game_id: safeSlug, reason: "Invalid GameArter slug format." });
        continue;
      }
      let detail = {};
      try {
        await sleep(150);
        const detailRes = await fetch(`${baseCheck.normalized.replace(/\/+$/, "")}/games/${encodeURIComponent(safeSlug)}`, {
          headers,
          signal: AbortSignal.timeout(8e3)
        });
        if (detailRes.ok) {
          detail = await detailRes.json();
        }
      } catch {
      }
      const rawEmbed = detail.embed_url || detail.iframe_url || detail.play_url || `https://www.gamearter.com/game/${encodeURIComponent(safeSlug)}`;
      const primaryCat = detail.categories?.[0] || item.categories?.[0] || "arcade";
      games.push({
        provider_id: this.id,
        provider_game_id: safeSlug,
        title: sanitizePlainText(detail.name || item.name, 120),
        description: sanitizeMultilineText(detail.description, 2e3) || `Play ${sanitizePlainText(item.name, 120)} directly in your browser via GameArter.`,
        controls: sanitizePlainText(detail.controls || "", 400),
        thumbnail_url: detail.thumbnail || item.thumbnail || "",
        embed_url: rawEmbed,
        category_slug: mapCategoryAlias(primaryCat),
        tags: sanitizeTags([...detail.tags || [], ...detail.categories || item.categories || []]),
        provider: this.id,
        developer_name: sanitizePlainText(detail.developer || detail.author || "GameArter Partner", 100),
        distribution_permission: "authorized_api",
        platforms: {
          desktop: detail.platforms?.desktop ?? item.platforms?.desktop ?? true,
          mobile: detail.platforms?.mobile ?? item.platforms?.mobile ?? true
        },
        allow_fullscreen: true,
        sandbox_policy: "allow-scripts allow-same-origin allow-pointer-lock",
        source_url: `${baseCheck.normalized.replace(/\/+$/, "")}/games/${encodeURIComponent(safeSlug)}`
      });
    }
    return {
      games,
      totalAvailable: Number(payload.total || items.length),
      completeSnapshot: false,
      errors,
      mode: "live"
    };
  }
};

// server/providers/gamepix.ts
init_config();
function pickPagination(limit) {
  if (limit <= 12) return 12;
  if (limit <= 24) return 24;
  if (limit <= 48) return 48;
  return 96;
}
function safeSid(raw) {
  const cleaned = raw.trim();
  return /^[a-zA-Z0-9_-]{1,64}$/.test(cleaned) ? cleaned : "1";
}
function parseTotalFromLastPage(lastPageUrl, pageSize, fallback) {
  if (!lastPageUrl) return fallback;
  try {
    const parsed = new URL(lastPageUrl);
    const lastPage = Number(parsed.searchParams.get("page"));
    if (Number.isFinite(lastPage) && lastPage > 0) {
      return lastPage * pageSize;
    }
  } catch {
  }
  return fallback;
}
var SIMULATED_GAMEPIX_FEED = [
  {
    provider_id: "gamepix",
    provider_game_id: "gp-sim-drop-planets",
    title: "Drop Planets (Simulated)",
    description: "Merge matching celestial spheres and chain gravity combos before the orbit fills up. (Simulated GamePix feed entry for testing.)",
    controls: "Click, tap, or drag to drop planets.",
    thumbnail_url: "",
    embed_url: "https://play.gamepix.com/drop-planets/embed?sid=1",
    category_slug: "puzzle",
    tags: ["puzzle", "merge", "simulated-feed"],
    provider: "gamepix",
    developer_name: "GamePix Partner",
    distribution_permission: "authorized_feed",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts allow-same-origin allow-pointer-lock",
    source_url: "https://feeds.gamepix.com/v2/json"
  },
  {
    provider_id: "gamepix",
    provider_game_id: "gp-sim-sky-drift",
    title: "Sky Drift Arena (Simulated)",
    description: "Pilot nimble aircraft through aerial rings and outmaneuver rival waves. (Simulated GamePix feed entry for testing.)",
    controls: "Arrow keys or WASD to steer.",
    thumbnail_url: "",
    embed_url: "https://play.gamepix.com/sky-drift-arena/embed?sid=1",
    category_slug: "action",
    tags: ["action", "arcade", "simulated-feed"],
    provider: "gamepix",
    developer_name: "GamePix Partner",
    distribution_permission: "authorized_feed",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts allow-same-origin allow-pointer-lock",
    source_url: "https://feeds.gamepix.com/v2/json"
  },
  {
    provider_id: "gamepix",
    provider_game_id: "gp-sim-pixel-kick",
    title: "Pixel Kick Cup (Simulated)",
    description: "Fast arcade soccer matches with one-button volleys and knockout brackets. (Simulated GamePix feed entry for testing.)",
    controls: "Arrow keys to move, Space to kick.",
    thumbnail_url: "",
    embed_url: "https://play.gamepix.com/pixel-kick-cup/embed?sid=1",
    category_slug: "sports",
    tags: ["sports", "soccer", "simulated-feed"],
    provider: "gamepix",
    developer_name: "GamePix Partner",
    distribution_permission: "authorized_feed",
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: "allow-scripts allow-same-origin allow-pointer-lock",
    source_url: "https://feeds.gamepix.com/v2/json"
  }
];
var GamePixProvider = class {
  constructor() {
    this.id = "gamepix";
    this.displayName = "GamePix Catalog Feed";
    this.permissionBasis = "Official publisher JSON feed (https://feeds.gamepix.com/v2/json)";
  }
  async fetchGames(options = {}) {
    if (options.simulated) {
      return {
        games: SIMULATED_GAMEPIX_FEED,
        totalAvailable: SIMULATED_GAMEPIX_FEED.length,
        completeSnapshot: false,
        errors: [],
        mode: "simulated"
      };
    }
    const baseCheck = validatePublicHttpUrl(appConfig.gamePixFeedUrl, "GamePix feed URL");
    if (!baseCheck.valid || !baseCheck.normalized) {
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [{ reason: baseCheck.reason || "Invalid GamePix feed URL configuration." }],
        mode: "live"
      };
    }
    const sid = safeSid(appConfig.gamePixSid);
    const limit = Math.min(50, Math.max(1, options.limit || 24));
    const offset = Math.max(0, options.offset || 0);
    const pagination = pickPagination(limit);
    let page = Math.floor(offset / pagination) + 1;
    let sliceStart = offset % pagination;
    const errors = [];
    const collected = [];
    let totalAvailable = 0;
    for (let attempt = 0; attempt < 3 && collected.length < limit; attempt++) {
      const feedUrlObj = new URL(baseCheck.normalized);
      feedUrlObj.searchParams.set("sid", sid);
      feedUrlObj.searchParams.set("pagination", String(pagination));
      feedUrlObj.searchParams.set("page", String(page));
      feedUrlObj.searchParams.set("order", "quality");
      let payload;
      try {
        const res = await fetch(feedUrlObj.toString(), {
          headers: {
            Accept: "application/json",
            "User-Agent": "VEXPLAY-CatalogSync/1.0"
          },
          signal: AbortSignal.timeout(15e3)
        });
        if (!res.ok) {
          if (collected.length === 0) {
            return {
              games: [],
              totalAvailable: 0,
              completeSnapshot: false,
              errors: [{ reason: `GamePix feed returned HTTP ${res.status}.` }],
              mode: "live"
            };
          }
          break;
        }
        payload = await res.json();
      } catch (err) {
        if (collected.length === 0) {
          const msg = err instanceof Error ? err.message : "Network error reaching GamePix feed.";
          return {
            games: [],
            totalAvailable: 0,
            completeSnapshot: false,
            errors: [{ reason: `GamePix feed fetch failed: ${msg}` }],
            mode: "live"
          };
        }
        break;
      }
      const pageItems = Array.isArray(payload.items) ? payload.items : [];
      if (totalAvailable === 0) {
        totalAvailable = parseTotalFromLastPage(payload.last_page_url, pagination, pageItems.length);
      }
      if (pageItems.length === 0) break;
      const remaining = limit - collected.length;
      collected.push(...pageItems.slice(sliceStart, sliceStart + remaining));
      sliceStart = 0;
      page += 1;
      if (!payload.next_url || pageItems.length < pagination) break;
    }
    const games = [];
    const slice = collected;
    for (const item of slice) {
      const rawId = item.id !== void 0 ? String(item.id).trim() : "";
      const rawNamespace = typeof item.namespace === "string" ? item.namespace.trim() : "";
      const providerGameId = sanitizePlainText(rawNamespace || rawId, 100);
      if (!providerGameId || !item.title) {
        errors.push({ title: item.title, reason: "Skipped GamePix entry missing id/namespace or title." });
        continue;
      }
      if (!/^[a-z0-9._-]+$/i.test(providerGameId)) {
        errors.push({ provider_game_id: providerGameId, title: item.title, reason: "Invalid GamePix identifier format." });
        continue;
      }
      let embedUrl = typeof item.url === "string" && item.url.trim() ? item.url.trim() : `https://play.gamepix.com/${encodeURIComponent(providerGameId)}/embed?sid=${encodeURIComponent(sid)}`;
      try {
        const parsedEmbed = new URL(embedUrl);
        if (!parsedEmbed.searchParams.has("sid")) {
          parsedEmbed.searchParams.set("sid", sid);
          embedUrl = parsedEmbed.toString();
        }
      } catch {
      }
      const categoryRaw = typeof item.category === "string" ? item.category.trim() : "arcade";
      const title = sanitizePlainText(item.title, 120);
      games.push({
        provider_id: this.id,
        provider_game_id: providerGameId,
        title,
        description: sanitizeMultilineText(item.description, 2e3) || `Play ${title} directly in your browser on VEXPLAY via GamePix.`,
        controls: "",
        thumbnail_url: item.banner_image || item.image || "",
        embed_url: embedUrl,
        category_slug: mapCategoryAlias(categoryRaw),
        tags: sanitizeTags([categoryRaw, item.orientation || "", "html5"]),
        provider: this.id,
        developer_name: "GamePix Partner",
        distribution_permission: "authorized_feed",
        platforms: {
          desktop: true,
          mobile: true
        },
        allow_fullscreen: true,
        sandbox_policy: "allow-scripts allow-same-origin allow-pointer-lock",
        source_url: baseCheck.normalized
      });
    }
    return {
      games,
      totalAvailable,
      completeSnapshot: false,
      errors,
      mode: "live"
    };
  }
};

// server/services/game-importer.ts
var registry = /* @__PURE__ */ new Map([
  ["gamearter", new GameArterProvider()],
  ["gamepix", new GamePixProvider()],
  ["developer_submission", new DeveloperSubmissionProvider()]
]);
var activeSyncLocks = /* @__PURE__ */ new Set();
async function runProviderImport(providerId, options = {}) {
  const provider = registry.get(providerId);
  if (!provider) {
    throw new Error(`Unknown game provider: ${providerId}`);
  }
  if (activeSyncLocks.has(providerId)) {
    throw new Error(`A synchronization job is already running for ${provider.displayName}.`);
  }
  activeSyncLocks.add(providerId);
  const store = getStore();
  const providerConfig = await store.getProvider(providerId);
  const mode = options.mode || (options.simulated ? "simulated" : options.customJsonItems ? "json_upload" : "manual");
  const autoApprove = Boolean(providerConfig?.auto_approve) && !options.simulated;
  const logEntry = await store.createImportLog({
    provider: providerId,
    mode,
    status: "running",
    games_found: 0,
    games_added: 0,
    games_updated: 0,
    games_skipped: 0,
    games_deactivated: 0,
    errors: [],
    started_at: (/* @__PURE__ */ new Date()).toISOString(),
    completed_at: null
  });
  const errors = [];
  let gamesAdded = 0;
  let gamesUpdated = 0;
  let gamesSkipped = 0;
  let gamesDeactivated = 0;
  const seenProviderIds = /* @__PURE__ */ new Set();
  try {
    const savedOffsetRaw = Number(providerConfig?.config?.nextOffset);
    const savedOffset = Number.isFinite(savedOffsetRaw) && savedOffsetRaw >= 0 ? Math.floor(savedOffsetRaw) : 0;
    const effectiveOffset = options.offset !== void 0 ? Math.max(0, options.offset) : savedOffset;
    const [categories, fetchResult] = await Promise.all([
      store.listCategories(false),
      provider.fetchGames({ ...options, offset: effectiveOffset })
    ]);
    const catBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    const fallbackCatId = catBySlug.get("arcade") || categories[0]?.id || null;
    errors.push(...fetchResult.errors);
    for (const candidate of fetchResult.games) {
      const title = sanitizePlainText(candidate.title, 120);
      const providerGameId = sanitizePlainText(candidate.provider_game_id, 120);
      if (!title || !providerGameId) {
        gamesSkipped++;
        errors.push({ provider_game_id: providerGameId, title, reason: "Missing required title or provider_game_id." });
        continue;
      }
      if (candidate.distribution_permission === "revoked" || candidate.distribution_permission === "pending_verification") {
        gamesSkipped++;
        errors.push({ provider_game_id: providerGameId, title, reason: "Game lacks verified distribution permission." });
        continue;
      }
      const embedCheck = validateEmbedUrl(candidate.embed_url);
      if (!embedCheck.valid || !embedCheck.normalized) {
        gamesSkipped++;
        errors.push({
          provider_game_id: providerGameId,
          title,
          reason: embedCheck.reason || "Embed URL failed origin allowlist validation."
        });
        continue;
      }
      const thumbCheck = validateThumbnailUrl(candidate.thumbnail_url || "");
      const safeThumbnail = thumbCheck.valid ? thumbCheck.normalized || "" : "";
      if (!thumbCheck.valid) {
        errors.push({
          provider_game_id: providerGameId,
          title,
          reason: `Thumbnail cleared: ${thumbCheck.reason}`
        });
      }
      seenProviderIds.add(providerGameId);
      try {
        const result = await store.upsertGameByProvider({
          provider_id: candidate.provider_id,
          provider_game_id: providerGameId,
          title,
          slug: slugify(title),
          description: sanitizeMultilineText(candidate.description, 2e3),
          controls: sanitizePlainText(candidate.controls || "", 400),
          thumbnail_url: safeThumbnail,
          embed_url: embedCheck.normalized,
          category_id: catBySlug.get(candidate.category_slug) || fallbackCatId,
          tags: sanitizeTags(candidate.tags),
          provider: candidate.provider,
          developer_name: sanitizePlainText(candidate.developer_name || "Independent Studio", 100),
          distribution_permission: candidate.distribution_permission,
          platforms: candidate.platforms || { desktop: true, mobile: true },
          allow_fullscreen: Boolean(candidate.allow_fullscreen ?? true),
          sandbox_policy: deriveSandboxPolicy(embedCheck.normalized, candidate.sandbox_policy),
          // Simulated test items enter pending queue by default so unverified games never auto-publish
          is_approved: autoApprove,
          is_active: true,
          is_featured: Boolean(candidate.is_featured),
          is_available: true,
          source_url: candidate.source_url || null,
          last_checked_at: (/* @__PURE__ */ new Date()).toISOString()
        });
        if (result.action === "added") gamesAdded++;
        else if (result.action === "updated") gamesUpdated++;
        else gamesSkipped++;
      } catch (err) {
        gamesSkipped++;
        errors.push({
          provider_game_id: providerGameId,
          title,
          reason: err instanceof Error ? err.message : "Database upsert error."
        });
      }
    }
    if (fetchResult.completeSnapshot && seenProviderIds.size > 0) {
      gamesDeactivated = await store.markMissingProviderGamesUnavailable(providerId, seenProviderIds);
    }
    const totalFound = fetchResult.games.length;
    const status = totalFound === 0 && errors.length > 0 ? "failed" : errors.length > 0 ? "partial" : "success";
    const completedAt = (/* @__PURE__ */ new Date()).toISOString();
    const updatedLog = await store.updateImportLog(logEntry.id, {
      status,
      games_found: totalFound,
      games_added: gamesAdded,
      games_updated: gamesUpdated,
      games_skipped: gamesSkipped,
      games_deactivated: gamesDeactivated,
      errors: errors.slice(0, 50),
      completed_at: completedAt
    });
    const nextOffset = !options.simulated && mode === "manual" && fetchResult.games.length > 0 ? fetchResult.totalAvailable > 0 && effectiveOffset + fetchResult.games.length >= fetchResult.totalAvailable ? 0 : effectiveOffset + fetchResult.games.length : savedOffset;
    const updatedConfig = !options.simulated && mode === "manual" && fetchResult.games.length > 0 ? { ...providerConfig?.config || {}, nextOffset } : providerConfig?.config;
    await store.updateProvider(providerId, {
      last_synced_at: completedAt,
      last_status: status,
      last_error: status === "failed" ? errors[0]?.reason || "Import failed" : null,
      ...updatedConfig ? { config: updatedConfig } : {}
    });
    await store.addAuditLog({
      actor: options.actor || "system",
      action: `provider_sync_${mode}`,
      target_type: "provider",
      target_id: providerId,
      details: { status, gamesFound: totalFound, gamesAdded, gamesUpdated, gamesSkipped, gamesDeactivated }
    });
    invalidateCatalogCache();
    return updatedLog || logEntry;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected importer failure.";
    const failedLog = await store.updateImportLog(logEntry.id, {
      status: "failed",
      errors: [{ reason: message }],
      completed_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    await store.updateProvider(providerId, {
      last_status: "failed",
      last_error: message
    });
    return failedLog || logEntry;
  } finally {
    activeSyncLocks.delete(providerId);
  }
}

// server/routes/game-providers.ts
var router6 = Router6();
router6.use(requireAdmin);
router6.use(adminActionLimiter);
router6.get("/", async (_req, res) => {
  try {
    const store = getStore();
    const [providers, importLogs] = await Promise.all([
      store.listProviders(),
      store.listImportLogs(30)
    ]);
    res.json({ providers, importLogs });
  } catch (err) {
    console.error("[GET /api/admin/providers]", err);
    res.status(500).json({ error: "Failed to load providers." });
  }
});
var toggleSchema = z5.object({
  is_enabled: z5.boolean().optional(),
  auto_approve: z5.boolean().optional(),
  sync_interval_minutes: z5.number().int().min(0).max(10080).optional(),
  reset_offset: z5.boolean().optional()
});
router6.patch("/:provider", async (req, res) => {
  const parsed = toggleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid provider configuration update." });
    return;
  }
  const store = getStore();
  const { reset_offset, ...restPatch } = parsed.data;
  const patch = { ...restPatch };
  if (reset_offset) {
    const existing = await store.getProvider(req.params.provider);
    if (!existing) {
      res.status(404).json({ error: "Provider not found." });
      return;
    }
    patch.config = { ...existing.config || {}, nextOffset: 0 };
  }
  const updated = await store.updateProvider(req.params.provider, patch);
  if (!updated) {
    res.status(404).json({ error: "Provider not found." });
    return;
  }
  await store.addAuditLog({
    actor: req.adminActor || "admin",
    action: "provider_config_updated",
    target_type: "provider",
    target_id: req.params.provider,
    details: parsed.data
  });
  res.json({ provider: updated });
});
var syncSchema = z5.object({
  simulated: z5.boolean().optional().default(false),
  limit: z5.number().int().min(1).max(50).optional().default(24),
  offset: z5.number().int().min(0).max(25e3).optional()
});
router6.post("/:provider/sync", async (req, res) => {
  const parsed = syncSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid sync options." });
    return;
  }
  try {
    const log = await runProviderImport(req.params.provider, {
      mode: parsed.data.simulated ? "simulated" : "manual",
      simulated: parsed.data.simulated,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
      actor: req.adminActor || "admin"
    });
    res.json({ importLog: log });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Sync trigger failed." });
  }
});
router6.get("/logs", async (_req, res) => {
  try {
    const items = await getStore().listImportLogs(50);
    res.json({ items });
  } catch (err) {
    console.error("[GET /api/admin/providers/logs]", err);
    res.status(500).json({ error: "Failed to load import logs." });
  }
});
var game_providers_default = router6;

// server/routes/games.ts
import { Router as Router7 } from "express";
var router7 = Router7();
router7.get("/home", async (_req, res) => {
  try {
    const data = await getCachedHomeShowcase();
    res.json({ ...data, storageMode: getStore().mode });
  } catch (err) {
    console.error("[GET /api/games/home]", err);
    res.status(500).json({ error: "Failed to load game discovery showcase." });
  }
});
router7.get("/", async (req, res) => {
  try {
    const q = sanitizePlainText(req.query.q, 80);
    const category = sanitizePlainText(req.query.category, 50).toLowerCase();
    const tag = sanitizePlainText(req.query.tag, 40).toLowerCase();
    const featured = req.query.featured === "true" || req.query.featured === "1";
    const rawSort = String(req.query.sort || "recent");
    const sort = ["recent", "popular", "alpha", "featured"].includes(rawSort) ? rawSort : "recent";
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit || 12) || 12));
    const result = await getCachedPublicGames({ q, category, tag, featured, sort, page, limit });
    res.json(result);
  } catch (err) {
    console.error("[GET /api/games]", err);
    res.status(500).json({ error: "Failed to load games catalog." });
  }
});
router7.get("/:slug/related", async (req, res) => {
  try {
    const slug = sanitizePlainText(req.params.slug, 100).toLowerCase();
    const store = getStore();
    const game = await store.getGameBySlug(slug, false);
    if (!game) {
      res.status(404).json({ error: "Game not found." });
      return;
    }
    const related = await store.getRelatedGames(game, 4);
    res.json({ items: related });
  } catch (err) {
    console.error("[GET /api/games/:slug/related]", err);
    res.status(500).json({ error: "Failed to load related games." });
  }
});
router7.get("/:slug", async (req, res) => {
  try {
    const slug = sanitizePlainText(req.params.slug, 100).toLowerCase();
    if (!/^[a-z0-9-]+$/.test(slug)) {
      res.status(400).json({ error: "Invalid game slug." });
      return;
    }
    const store = getStore();
    const game = await store.getGameBySlug(slug, false);
    if (!game) {
      res.status(404).json({ error: "Game not found or unavailable." });
      return;
    }
    const related = await store.getRelatedGames(game, 4);
    res.json({ game, related });
  } catch (err) {
    console.error("[GET /api/games/:slug]", err);
    res.status(500).json({ error: "Failed to load game details." });
  }
});
var games_default = router7;

// server/routes/submissions.ts
import { Router as Router8 } from "express";
import { z as z6 } from "zod";
var router8 = Router8();
var submissionSchema = z6.object({
  developer_name: z6.string().trim().min(2, "Developer or studio name is required.").max(100),
  developer_email: z6.string().trim().email("Please provide a valid contact email.").max(160),
  game_title: z6.string().trim().min(2, "Game title is required.").max(120),
  game_description: z6.string().trim().min(20, "Description must be at least 20 characters.").max(2e3),
  category_slug: z6.string().trim().min(1, "Please select a category.").max(60),
  tags: z6.string().max(240).optional().default(""),
  thumbnail_url: z6.string().trim().max(1e3).optional().default(""),
  embed_url: z6.string().trim().min(1, "An authorized HTTPS embed URL is required.").max(1e3),
  permission_confirmation: z6.literal(true, {
    error: "You must confirm ownership or authorized distribution rights."
  })
});
router8.post("/", submissionLimiter, async (req, res) => {
  const parsed = submissionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid submission fields." });
    return;
  }
  const embedCheck = validateEmbedUrl(parsed.data.embed_url, {
    allowUnlistedForPendingSubmission: true
  });
  if (!embedCheck.valid || !embedCheck.normalized) {
    res.status(400).json({ error: embedCheck.reason || "Embed URL must be a valid public HTTPS URL." });
    return;
  }
  const thumbCheck = validateThumbnailUrl(parsed.data.thumbnail_url);
  if (!thumbCheck.valid) {
    res.status(400).json({ error: thumbCheck.reason || "Invalid thumbnail URL." });
    return;
  }
  try {
    const store = getStore();
    const category = await store.getCategoryBySlug(parsed.data.category_slug.toLowerCase());
    if (!category) {
      res.status(400).json({ error: "Selected category was not found." });
      return;
    }
    const created = await store.createSubmission({
      developer_name: sanitizePlainText(parsed.data.developer_name, 100),
      developer_email: sanitizePlainText(parsed.data.developer_email, 160).toLowerCase(),
      game_title: sanitizePlainText(parsed.data.game_title, 120),
      game_description: sanitizeMultilineText(parsed.data.game_description, 2e3),
      category_id: category.id,
      tags: sanitizeTags(parsed.data.tags),
      thumbnail_url: thumbCheck.normalized || "",
      embed_url: embedCheck.normalized,
      permission_confirmation: true
    });
    res.status(201).json({
      submission: {
        tracking_code: created.tracking_code,
        game_title: created.game_title,
        status: created.status,
        origin_allowlisted: Boolean(embedCheck.isAllowlisted),
        submitted_at: created.submitted_at
      },
      message: "Submission received and added to the review queue. Games are published only after admin verification."
    });
  } catch (err) {
    console.error("[POST /api/submissions]", err);
    res.status(500).json({ error: "Failed to save your submission." });
  }
});
router8.get("/status", async (req, res) => {
  const code = sanitizePlainText(req.query.code, 24).toUpperCase();
  if (!code || !/^VP-[A-Z0-9]{4,12}$/.test(code)) {
    res.status(400).json({ error: "Enter a valid tracking code (example: VP-1A2B3C4D)." });
    return;
  }
  try {
    const sub = await getStore().getSubmissionByTrackingCode(code);
    if (!sub) {
      res.status(404).json({ error: "No submission found for that tracking code." });
      return;
    }
    res.json({
      tracking_code: sub.tracking_code,
      game_title: sub.game_title,
      developer_name: sub.developer_name,
      status: sub.status,
      review_notes: sub.review_notes,
      submitted_at: sub.submitted_at,
      reviewed_at: sub.reviewed_at
    });
  } catch (err) {
    console.error("[GET /api/submissions/status]", err);
    res.status(500).json({ error: "Unable to check submission status." });
  }
});
var submissions_default = router8;

// server/mount-vexplay.ts
init_supabase_storage();
function mountVexplayRoutes(app) {
  app.use("/api", apiCorsMiddleware);
  app.use("/api", express.json({ limit: "1mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      storageMode: getStorageMode(),
      supabaseStorageConfigured: isSupabaseStorageConfigured(),
      gamesBucket: appConfig.supabaseGamesBucket,
      cronEnabled: appConfig.cronEnabled
    });
  });
  app.get("/play/:slug", (req, res) => {
    const slug = String(req.params.slug || "").toLowerCase();
    if (!/^[a-z0-9-]+$/.test(slug)) {
      res.status(400).send("Invalid game identifier.");
      return;
    }
    const html = renderPlayableGameHtml(slug);
    if (!html) {
      res.status(404).send("Game runtime not found.");
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=300");
    res.type("html").send(html);
  });
  app.get(/^\/game-host\/([a-zA-Z0-9_-]+)\/versions\/([a-zA-Z0-9_-]+)\/(.*)$/, async (req, res) => {
    try {
      const gameId = String(req.params[0] || "");
      const versionId = String(req.params[1] || "");
      const rawAssetPath = String(req.params[2] || "");
      if (!/^[a-zA-Z0-9_-]+$/.test(gameId) || !/^[a-zA-Z0-9_-]+$/.test(versionId)) {
        res.status(400).send("Invalid game or version identifier.");
        return;
      }
      if (!isSupabaseStorageConfigured()) {
        res.status(503).send("Supabase Storage is not configured on this server.");
        return;
      }
      const store = getStore();
      const game = await store.getGameById(gameId);
      if (!game) {
        res.status(404).send("Game not found.");
        return;
      }
      const isPubliclyApproved = game.is_approved && game.is_active && game.is_available && game.status !== "disabled";
      const previewToken = String(req.query.preview || "");
      const previewExp = String(req.query.exp || "");
      const hasValidPreview = previewToken && previewExp && verifyPreviewToken(gameId, versionId, previewToken, previewExp);
      if (!isPubliclyApproved && !hasValidPreview) {
        res.status(403).send("This game is not published yet.");
        return;
      }
      const safeAssetPath = normalizeObjectPath(rawAssetPath || game.entry_file || "index.html");
      const objectPath = `${buildVersionStoragePrefix(gameId, versionId)}/${safeAssetPath}`;
      const asset = await downloadStorageObject(objectPath);
      if (!asset) {
        res.status(404).send("Game asset not found.");
        return;
      }
      const isHtml = /\.html?$/i.test(safeAssetPath);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Cache-Control",
        isHtml || hasValidPreview ? "public, max-age=300, must-revalidate" : "public, max-age=31536000, immutable"
      );
      if (isHtml) {
        res.setHeader(
          "Content-Security-Policy",
          "sandbox allow-scripts allow-pointer-lock; default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval';"
        );
      }
      res.setHeader("Content-Type", asset.contentType);
      res.send(asset.buffer);
    } catch (err) {
      console.error("[GET /game-host]", err);
      res.status(500).send("Unable to serve game asset.");
    }
  });
  app.use("/api/auth", auth_default);
  app.use("/api/categories", publicApiLimiter, categories_default);
  app.use("/api/games", publicApiLimiter, games_default);
  app.use("/api/submissions", submissions_default);
  app.use("/api/analytics", analytics_default);
  app.use("/api/admin/providers", game_providers_default);
  app.use("/api/admin/storage", admin_storage_default);
  app.use("/api/admin", admin_games_default);
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
}
export {
  mountVexplayRoutes
};

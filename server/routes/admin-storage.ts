import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { appConfig, isSupabaseStorageConfigured } from '../config.ts';
import { getStore } from '../db/store.ts';
import { AuthedRequest, requireAdmin } from '../middleware/admin-auth.ts';
import { adminActionLimiter, uploadLimiter } from '../middleware/rate-limit.ts';
import { invalidateCatalogCache } from '../services/game-catalog.ts';
import {
  deriveSandboxPolicy,
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeTags,
  slugify,
  validateThumbnailUrl,
} from '../services/game-validation.ts';
import {
  buildGameHostUrl,
  buildGameRootPrefix,
  deleteStoragePrefix,
  runStorageDiagnostics,
  signPreviewToken,
  StorageNotConfiguredError,
  uploadThumbnailToSupabaseStorage,
} from '../services/supabase-storage.ts';
import { scheduleGameZipProcessing } from '../services/zip-processor.ts';

const router = Router();

// Strictly protect every storage endpoint with existing server-side admin auth
router.use(requireAdmin);
router.use(adminActionLimiter);

const UPLOAD_TEMP_DIR = path.resolve(os.tmpdir(), 'vexplay-zip-uploads');
fs.mkdirSync(UPLOAD_TEMP_DIR, { recursive: true });

const ALLOWED_THUMB_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const uploadMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_TEMP_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ext === '.zip' || ALLOWED_THUMB_EXT[ext] ? ext : '.bin';
      cb(null, `upload-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: {
    fileSize: Math.max(appConfig.uploadMaxZipBytes, 5 * 1024 * 1024),
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.fieldname === 'archive') {
      if (ext !== '.zip') {
        cb(new Error('Only .zip HTML5 game archives are accepted.'));
        return;
      }
      cb(null, true);
      return;
    }
    if (file.fieldname === 'thumbnail') {
      if (!ALLOWED_THUMB_EXT[ext]) {
        cb(new Error('Thumbnail must be a PNG, JPG, WebP, or GIF image.'));
        return;
      }
      cb(null, true);
      return;
    }
    cb(new Error('Unexpected upload field.'));
  },
});

const handleFieldsUpload = (
  req: AuthedRequest,
  res: import('express').Response,
  next: import('express').NextFunction
) => {
  uploadMiddleware.fields([
    { name: 'archive', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ])(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: `ZIP file exceeds the ${Math.round(appConfig.uploadMaxZipBytes / (1024 * 1024))} MB limit.`,
        });
        return;
      }
      res.status(400).json({ error: `Upload rejected: ${err.message}` });
      return;
    }
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid upload.' });
      return;
    }
    next();
  });
};

// GET /api/admin/storage/overview
router.get('/overview', async (_req, res) => {
  try {
    const store = getStore();
    const [overview, hostedRes, recentJobs] = await Promise.all([
      store.getStorageOverview(),
      store.queryGames({ includeUnapproved: true, provider: 'supabase_hosted', limit: 50, page: 1 }),
      store.listUploadJobs(30),
    ]);
    res.json({
      ...overview,
      noconfigBackendUrl: appConfig.noconfigBackendUrl,
      hostedGames: hostedRes.items,
      recentJobs,
    });
  } catch (err) {
    console.error('[GET /api/admin/storage/overview]', err);
    res.status(500).json({ error: 'Failed to load storage overview.' });
  }
});

// POST /api/admin/storage/diagnostics — Real Supabase DB + bucket + upload/download probe
router.post('/diagnostics', async (_req, res) => {
  try {
    const jobs = await getStore().listUploadJobs(30);
    const recentErrors = jobs
      .filter((j) => j.status === 'failed' && j.error_message)
      .slice(0, 8)
      .map((j) => ({
        id: j.id,
        original_filename: j.original_filename,
        error_message: j.error_message || 'Unknown error',
        created_at: j.created_at,
      }));
    const result = await runStorageDiagnostics(recentErrors);
    res.json(result);
  } catch (err) {
    console.error('[POST /api/admin/storage/diagnostics]', err);
    res.status(500).json({ error: 'Failed to run storage diagnostics.' });
  }
});

// GET /api/admin/storage/jobs
router.get('/jobs', async (_req, res) => {
  try {
    const items = await getStore().listUploadJobs(40);
    res.json({ items });
  } catch (err) {
    console.error('[GET /api/admin/storage/jobs]', err);
    res.status(500).json({ error: 'Failed to load upload history.' });
  }
});

// GET /api/admin/storage/jobs/:jobId
router.get('/jobs/:jobId', async (req, res) => {
  try {
    const job = await getStore().getUploadJob(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Upload job not found.' });
      return;
    }
    res.json({ job });
  } catch (err) {
    console.error('[GET /api/admin/storage/jobs/:jobId]', err);
    res.status(500).json({ error: 'Failed to load upload job status.' });
  }
});

// POST /api/admin/storage/preview-url — Issue short-lived signed preview URL for unpublished games
router.post('/preview-url', async (req, res) => {
  try {
    const gameId = sanitizePlainText(req.body?.gameId, 100);
    const versionId = sanitizePlainText(req.body?.versionId, 100);
    if (!gameId || !versionId) {
      res.status(400).json({ error: 'gameId and versionId are required.' });
      return;
    }
    const store = getStore();
    const version = await store.getGameVersionById(versionId);
    if (!version || version.game_id !== gameId) {
      res.status(404).json({ error: 'Game version not found.' });
      return;
    }
    const { token, exp } = signPreviewToken(gameId, versionId);
    const baseUrl = buildGameHostUrl(gameId, versionId, version.entry_file);
    res.json({
      previewUrl: `${baseUrl}?preview=${encodeURIComponent(token)}&exp=${exp}`,
      sandbox: 'allow-scripts allow-pointer-lock',
      expiresAt: new Date(exp).toISOString(),
    });
  } catch (err) {
    console.error('[POST /api/admin/storage/preview-url]', err);
    res.status(500).json({ error: 'Failed to create preview URL.' });
  }
});

const newGameMetaSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters.').max(120),
  description: z.string().trim().min(10, 'Description must be at least 10 characters.').max(2000),
  category_slug: z.string().trim().min(1).max(60).default('arcade'),
  developer_name: z.string().trim().min(1).max(100).default('Independent Studio'),
  controls: z.string().trim().max(400).optional().default(''),
  thumbnail_url: z.string().trim().max(1000).optional().default(''),
  tags: z.string().trim().max(300).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
  publish: z.union([z.boolean(), z.string()]).optional().default('false'),
});

// POST /api/admin/storage/upload — Create a new game and upload ZIP to Supabase Storage
router.post('/upload', uploadLimiter, handleFieldsUpload, async (req: AuthedRequest, res) => {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const archiveFile = files?.archive?.[0];
  const thumbFile = files?.thumbnail?.[0];

  const cleanupTemp = async () => {
    if (archiveFile) await fs.promises.rm(archiveFile.path, { force: true }).catch(() => {});
    if (thumbFile) await fs.promises.rm(thumbFile.path, { force: true }).catch(() => {});
  };

  if (!archiveFile) {
    await cleanupTemp();
    res.status(400).json({ error: 'Please select an HTML5 game ZIP archive to upload.' });
    return;
  }

  // Honest fail-fast setup error when Supabase credentials are not configured
  if (!isSupabaseStorageConfigured()) {
    await cleanupTemp();
    res.status(503).json({
      error:
        'Supabase Storage is not configured on this server. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_GAMES_BUCKET=games in your server environment variables, run supabase/migrations/20261222_supabase_storage_games.sql, and try again.',
    });
    return;
  }

  const parsed = newGameMetaSchema.safeParse(req.body);
  if (!parsed.success) {
    await cleanupTemp();
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid game metadata.' });
    return;
  }

  const thumbCheck = validateThumbnailUrl(parsed.data.thumbnail_url);
  if (!thumbCheck.valid) {
    await cleanupTemp();
    res.status(400).json({ error: thumbCheck.reason || 'Invalid thumbnail URL.' });
    return;
  }

  try {
    const store = getStore();
    const category = await store.getCategoryBySlug(parsed.data.category_slug);
    const title = sanitizePlainText(parsed.data.title, 120);
    const description = sanitizeMultilineText(parsed.data.description, 2000);
    const developerName = sanitizePlainText(parsed.data.developer_name, 100);
    const controls = sanitizePlainText(parsed.data.controls, 400);
    const tags = sanitizeTags(parsed.data.tags);
    const publishImmediately =
      parsed.data.publish === true || parsed.data.publish === 'true' || parsed.data.publish === '1';

    const providerGameId = `sb-${crypto.randomBytes(6).toString('hex')}`;
    const upserted = await store.upsertGameByProvider({
      provider_id: 'supabase_hosted',
      provider_game_id: providerGameId,
      title,
      slug: slugify(title),
      description,
      controls,
      thumbnail_url: thumbCheck.normalized || '',
      embed_url: `/game-host/${providerGameId}/pending/index.html`, // updated after upload succeeds
      category_id: category?.id || null,
      tags,
      provider: 'supabase_hosted',
      developer_name: developerName,
      distribution_permission: 'supabase_hosted',
      platforms: { desktop: true, mobile: true },
      allow_fullscreen: true,
      sandbox_policy: 'allow-scripts allow-pointer-lock',
      is_approved: false,
      is_active: true,
      is_featured: false,
      is_available: false,
      status: 'pending',
      storage_prefix: null,
      entry_file: 'index.html',
      current_version_id: null,
      current_version: 0,
      source_url: null,
      last_checked_at: new Date().toISOString(),
    });

    // Optional uploaded thumbnail image -> Supabase Storage thumbnails/
    if (thumbFile) {
      const ext = path.extname(thumbFile.originalname || '').toLowerCase();
      const mime = ALLOWED_THUMB_EXT[ext] || 'image/png';
      if (thumbFile.size > 5 * 1024 * 1024) {
        await store.deleteGame(upserted.game.id);
        await cleanupTemp();
        res.status(413).json({ error: 'Thumbnail image must be smaller than 5 MB.' });
        return;
      }
      const thumbBuf = await fs.promises.readFile(thumbFile.path);
      const uploadedThumbUrl = await uploadThumbnailToSupabaseStorage(upserted.game.id, thumbBuf, ext, mime);
      await store.updateGame(upserted.game.id, { thumbnail_url: uploadedThumbUrl });
      await fs.promises.rm(thumbFile.path, { force: true }).catch(() => {});
    }

    const job = await store.createUploadJob({
      game_id: upserted.game.id,
      version_id: null,
      uploaded_by: req.adminActor || 'admin',
      original_filename: sanitizePlainText(archiveFile.originalname || 'game.zip', 180),
      status: 'queued',
      progress: 5,
      total_files: 0,
      extracted_size: 0,
      compressed_size: archiveFile.size,
      error_message: null,
    });

    scheduleGameZipProcessing({
      jobId: job.id,
      gameId: upserted.game.id,
      versionNumber: 1,
      zipFilePath: archiveFile.path,
      publishImmediately,
      notes: sanitizePlainText(parsed.data.notes, 400) || 'Initial release',
      actor: req.adminActor || 'admin',
      cleanupGameOnFailure: true,
    });

    res.status(202).json({ job, game: upserted.game });
  } catch (err) {
    await cleanupTemp();
    if (err instanceof StorageNotConfiguredError) {
      res.status(503).json({ error: err.message });
      return;
    }
    console.error('[POST /api/admin/storage/upload]', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to queue game ZIP upload.' });
  }
});

// POST /api/admin/storage/games/:gameId/versions — Upload a new immutable version ZIP
router.post('/games/:gameId/versions', uploadLimiter, handleFieldsUpload, async (req: AuthedRequest, res) => {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const archiveFile = files?.archive?.[0];
  const thumbFile = files?.thumbnail?.[0];

  const cleanupTemp = async () => {
    if (archiveFile) await fs.promises.rm(archiveFile.path, { force: true }).catch(() => {});
    if (thumbFile) await fs.promises.rm(thumbFile.path, { force: true }).catch(() => {});
  };

  if (!archiveFile) {
    await cleanupTemp();
    res.status(400).json({ error: 'Please select a ZIP archive for the new version.' });
    return;
  }

  if (!isSupabaseStorageConfigured()) {
    await cleanupTemp();
    res.status(503).json({
      error:
        'Supabase Storage is not configured on this server. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_GAMES_BUCKET=games first.',
    });
    return;
  }

  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      await cleanupTemp();
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const existingVersions = await store.listGameVersions(game.id);
    const maxVersion = existingVersions.reduce((m, v) => Math.max(m, v.version_number), game.current_version || 0);
    const nextVersion = maxVersion + 1;
    const notes = sanitizePlainText(req.body?.notes, 400) || `Version ${nextVersion}`;
    const publishImmediately =
      req.body?.publish === 'true' ||
      req.body?.publish === true ||
      (req.body?.publish === undefined && game.is_approved);

    if (thumbFile) await fs.promises.rm(thumbFile.path, { force: true }).catch(() => {});

    const job = await store.createUploadJob({
      game_id: game.id,
      version_id: null,
      uploaded_by: req.adminActor || 'admin',
      original_filename: sanitizePlainText(archiveFile.originalname || `v${nextVersion}.zip`, 180),
      status: 'queued',
      progress: 5,
      total_files: 0,
      extracted_size: 0,
      compressed_size: archiveFile.size,
      error_message: null,
    });

    scheduleGameZipProcessing({
      jobId: job.id,
      gameId: game.id,
      versionNumber: nextVersion,
      zipFilePath: archiveFile.path,
      publishImmediately,
      notes,
      actor: req.adminActor || 'admin',
      cleanupGameOnFailure: false,
    });

    res.status(202).json({ job, nextVersion });
  } catch (err) {
    await cleanupTemp();
    console.error('[POST /api/admin/storage/games/:gameId/versions]', err);
    res.status(500).json({ error: 'Failed to queue new game version upload.' });
  }
});

// GET /api/admin/storage/games/:gameId/versions
router.get('/games/:gameId/versions', async (req, res) => {
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const items = await store.listGameVersions(game.id);
    res.json({ game, items });
  } catch (err) {
    console.error('[GET /api/admin/storage/games/:gameId/versions]', err);
    res.status(500).json({ error: 'Failed to load game versions.' });
  }
});

// POST /api/admin/storage/games/:gameId/versions/:versionId/rollback
router.post('/games/:gameId/versions/:versionId/rollback', async (req: AuthedRequest, res) => {
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const version = await store.getGameVersionById(req.params.versionId);
    if (!version || version.game_id !== game.id) {
      res.status(404).json({ error: 'Requested version does not exist.' });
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
      is_available: true,
    });

    await store.addAuditLog({
      actor: req.adminActor || 'admin',
      action: 'game_version_rollback',
      target_type: 'game',
      target_id: game.id,
      details: {
        fromVersionId: game.current_version_id,
        toVersionId: version.id,
        toVersionNumber: version.version_number,
      },
    });

    invalidateCatalogCache();
    res.json({ game: updated, activeVersion: version });
  } catch (err) {
    console.error('[POST /api/admin/storage/games/:gameId/versions/:versionId/rollback]', err);
    res.status(500).json({ error: 'Failed to roll back game version.' });
  }
});

// DELETE /api/admin/storage/games/:gameId/versions/:versionId
router.delete('/games/:gameId/versions/:versionId', async (req: AuthedRequest, res) => {
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const version = await store.getGameVersionById(req.params.versionId);
    if (!version || version.game_id !== game.id) {
      res.status(404).json({ error: 'Version not found.' });
      return;
    }
    if (game.current_version_id === version.id) {
      res.status(400).json({ error: 'Cannot delete the active version. Roll back to another version first.' });
      return;
    }

    const deletedObjects = await deleteStoragePrefix(version.storage_prefix);
    await store.deleteGameVersion(game.id, version.id);
    await store.addAuditLog({
      actor: req.adminActor || 'admin',
      action: 'game_version_deleted',
      target_type: 'game',
      target_id: game.id,
      details: { versionId: version.id, versionNumber: version.version_number, deletedObjects },
    });

    res.json({ deleted: true, deletedObjects });
  } catch (err) {
    console.error('[DELETE /api/admin/storage/games/:gameId/versions/:versionId]', err);
    res.status(500).json({ error: 'Failed to delete game version.' });
  }
});

// DELETE /api/admin/storage/games/:gameId — Delete unpublished or hosted game and its storage objects
router.delete('/games/:gameId', async (req: AuthedRequest, res) => {
  try {
    const store = getStore();
    const game = await store.getGameById(req.params.gameId);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    let deletedObjects = 0;
    if (game.storage_prefix || game.provider === 'supabase_hosted') {
      deletedObjects = await deleteStoragePrefix(buildGameRootPrefix(game.id)).catch(() => 0);
    }

    await store.deleteGame(game.id);
    await store.addAuditLog({
      actor: req.adminActor || 'admin',
      action: 'hosted_game_deleted',
      target_type: 'game',
      target_id: game.id,
      details: { title: game.title, deletedObjects },
    });

    invalidateCatalogCache();
    res.json({ deleted: true, deletedObjects });
  } catch (err) {
    console.error('[DELETE /api/admin/storage/games/:gameId]', err);
    res.status(500).json({ error: 'Failed to delete hosted game.' });
  }
});

export default router;

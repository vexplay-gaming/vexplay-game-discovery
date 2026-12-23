import { Router } from 'express';
import { z } from 'zod';
import { appConfig } from '../config.ts';
import { getStore } from '../db/store.ts';
import { AuthedRequest, requireAdmin } from '../middleware/admin-auth.ts';
import { adminActionLimiter } from '../middleware/rate-limit.ts';
import { invalidateCatalogCache } from '../services/game-catalog.ts';
import {
  deriveSandboxPolicy,
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeTags,
  slugify,
  validateEmbedUrl,
  validateThumbnailUrl,
} from '../services/game-validation.ts';

const router = Router();

// Every admin route requires server-side authentication
router.use(requireAdmin);
router.use(adminActionLimiter);

router.get('/overview', async (_req, res) => {
  try {
    const store = getStore();
    const [counts, recentGames, importLogs, analytics, auditLogs] = await Promise.all([
      store.getOverviewCounts(),
      store.queryGames({ includeUnapproved: true, sort: 'recent', limit: 6, page: 1 }),
      store.listImportLogs(10),
      store.getAnalyticsSummary(),
      store.listAuditLogs(20),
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
        allowedEmbedOrigins: appConfig.allowedEmbedOrigins,
      },
    });
  } catch (err) {
    console.error('[GET /api/admin/overview]', err);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

router.get('/games', async (req, res) => {
  try {
    const q = sanitizePlainText(req.query.q, 80);
    const category = sanitizePlainText(req.query.category, 50).toLowerCase();
    const provider = sanitizePlainText(req.query.provider, 50).toLowerCase();
    const rawStatus = String(req.query.status || 'all');
    const statusFilter = (['all', 'approved', 'pending', 'disabled', 'featured'].includes(rawStatus)
      ? rawStatus
      : 'all') as 'all' | 'approved' | 'pending' | 'disabled' | 'featured';
    const rawSort = String(req.query.sort || 'recent');
    const sort = (['recent', 'popular', 'alpha', 'featured'].includes(rawSort)
      ? rawSort
      : 'recent') as 'recent' | 'popular' | 'alpha' | 'featured';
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
      includeUnapproved: true,
    });
    res.json(result);
  } catch (err) {
    console.error('[GET /api/admin/games]', err);
    res.status(500).json({ error: 'Failed to list games.' });
  }
});

const patchGameSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  controls: z.string().trim().max(400).optional(),
  developer_name: z.string().trim().min(1).max(100).optional(),
  category_id: z.string().trim().min(1).max(100).nullable().optional(),
  thumbnail_url: z.string().trim().max(1000).optional(),
  embed_url: z.string().trim().max(1000).optional(),
  tags: z.union([z.array(z.string()), z.string()]).optional(),
  is_approved: z.boolean().optional(),
  is_active: z.boolean().optional(),
  is_featured: z.boolean().optional(),
  is_available: z.boolean().optional(),
  allow_fullscreen: z.boolean().optional(),
});

router.patch('/games/:id', async (req: AuthedRequest, res) => {
  const parsed = patchGameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid game update payload.' });
    return;
  }

  const store = getStore();
  const patch: Record<string, unknown> = {};

  if (parsed.data.title !== undefined) patch.title = sanitizePlainText(parsed.data.title, 120);
  if (parsed.data.description !== undefined) patch.description = sanitizeMultilineText(parsed.data.description, 2000);
  if (parsed.data.controls !== undefined) patch.controls = sanitizePlainText(parsed.data.controls, 400);
  if (parsed.data.developer_name !== undefined) patch.developer_name = sanitizePlainText(parsed.data.developer_name, 100);
  if (parsed.data.category_id !== undefined) patch.category_id = parsed.data.category_id;
  if (parsed.data.tags !== undefined) patch.tags = sanitizeTags(parsed.data.tags);
  if (parsed.data.is_approved !== undefined) patch.is_approved = parsed.data.is_approved;
  if (parsed.data.is_active !== undefined) patch.is_active = parsed.data.is_active;
  if (parsed.data.is_featured !== undefined) patch.is_featured = parsed.data.is_featured;
  if (parsed.data.is_available !== undefined) patch.is_available = parsed.data.is_available;
  if (parsed.data.allow_fullscreen !== undefined) patch.allow_fullscreen = parsed.data.allow_fullscreen;

  if (parsed.data.thumbnail_url !== undefined) {
    const tCheck = validateThumbnailUrl(parsed.data.thumbnail_url);
    if (!tCheck.valid) {
      res.status(400).json({ error: tCheck.reason || 'Invalid thumbnail URL.' });
      return;
    }
    patch.thumbnail_url = tCheck.normalized || '';
  }

  if (parsed.data.embed_url !== undefined) {
    const eCheck = validateEmbedUrl(parsed.data.embed_url);
    if (!eCheck.valid || !eCheck.normalized) {
      res.status(400).json({ error: eCheck.reason || 'Embed URL is not in the authorized origin allowlist.' });
      return;
    }
    patch.embed_url = eCheck.normalized;
    patch.sandbox_policy = deriveSandboxPolicy(eCheck.normalized);
  }

  try {
    const updated = await store.updateGame(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    await store.addAuditLog({
      actor: req.adminActor || 'admin',
      action: 'game_updated',
      target_type: 'game',
      target_id: updated.id,
      details: { title: updated.title, fields: Object.keys(patch) },
    });
    invalidateCatalogCache();
    res.json({ game: updated });
  } catch (err) {
    console.error('[PATCH /api/admin/games/:id]', err);
    res.status(500).json({ error: 'Failed to update game.' });
  }
});

router.delete('/games/:id', async (req: AuthedRequest, res) => {
  try {
    const store = getStore();
    const existing = await store.getGameById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    await store.deleteGame(req.params.id);
    if (existing.storage_prefix || existing.provider === 'supabase_hosted') {
      const { buildGameRootPrefix, deleteStoragePrefix } = await import('../services/supabase-storage.ts');
      await deleteStoragePrefix(buildGameRootPrefix(existing.id)).catch((e) =>
        console.warn('[DELETE /api/admin/games/:id] storage cleanup warning:', e)
      );
    }
    await store.addAuditLog({
      actor: req.adminActor || 'admin',
      action: 'game_deleted',
      target_type: 'game',
      target_id: req.params.id,
      details: { title: existing.title, provider: existing.provider },
    });
    invalidateCatalogCache();
    res.json({ deleted: true });
  } catch (err) {
    console.error('[DELETE /api/admin/games/:id]', err);
    res.status(500).json({ error: 'Failed to delete game.' });
  }
});

router.get('/submissions', async (req, res) => {
  try {
    const status = sanitizePlainText(req.query.status, 30).toLowerCase() || 'all';
    const items = await getStore().listSubmissions(status);
    res.json({ items });
  } catch (err) {
    console.error('[GET /api/admin/submissions]', err);
    res.status(500).json({ error: 'Failed to load submissions.' });
  }
});

const reviewSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'needs_changes']),
  review_notes: z.string().trim().max(500).optional().default(''),
  override_allowlist: z.boolean().optional().default(false),
});

router.post('/submissions/:id/review', async (req: AuthedRequest, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review request.' });
    return;
  }

  try {
    const store = getStore();
    const submission = await store.getSubmissionById(req.params.id);
    if (!submission) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    let publishedGameId: string | null = submission.published_game_id;

    if (parsed.data.decision === 'approved') {
      if (!submission.permission_confirmation) {
        res.status(400).json({ error: 'Cannot approve a submission without confirmed distribution rights.' });
        return;
      }
      const embedCheck = validateEmbedUrl(submission.embed_url, {
        allowUnlistedForPendingSubmission: parsed.data.override_allowlist,
      });
      if (!embedCheck.valid || !embedCheck.normalized) {
        res.status(400).json({
          error:
            embedCheck.reason ||
            'Embed origin is not in ALLOWED_EMBED_ORIGINS. Add the origin or confirm explicit override before publishing.',
        });
        return;
      }

      const upserted = await store.upsertGameByProvider({
        provider_id: 'developer_submission',
        provider_game_id: submission.tracking_code,
        title: submission.game_title,
        slug: slugify(submission.game_title),
        description: submission.game_description,
        controls: '',
        thumbnail_url: submission.thumbnail_url,
        embed_url: embedCheck.normalized,
        category_id: submission.category_id,
        tags: submission.tags,
        provider: 'developer_submission',
        developer_name: submission.developer_name,
        distribution_permission: 'developer_granted',
        platforms: { desktop: true, mobile: true },
        allow_fullscreen: true,
        sandbox_policy: deriveSandboxPolicy(embedCheck.normalized),
        is_approved: true,
        is_active: true,
        is_featured: false,
        is_available: true,
        source_url: null,
        last_checked_at: new Date().toISOString(),
      });
      publishedGameId = upserted.game.id;
    }

    const updated = await store.updateSubmission(submission.id, {
      status: parsed.data.decision,
      review_notes: sanitizePlainText(parsed.data.review_notes, 500) || null,
      published_game_id: publishedGameId,
      reviewed_at: new Date().toISOString(),
    });

    await store.addAuditLog({
      actor: req.adminActor || 'admin',
      action: `submission_${parsed.data.decision}`,
      target_type: 'submission',
      target_id: submission.id,
      details: { trackingCode: submission.tracking_code, title: submission.game_title, publishedGameId },
    });

    invalidateCatalogCache();
    res.json({ submission: updated, publishedGameId });
  } catch (err) {
    console.error('[POST /api/admin/submissions/:id/review]', err);
    res.status(500).json({ error: 'Failed to process submission review.' });
  }
});

router.get('/analytics', async (_req, res) => {
  try {
    const summary = await getStore().getAnalyticsSummary();
    res.json(summary);
  } catch (err) {
    console.error('[GET /api/admin/analytics]', err);
    res.status(500).json({ error: 'Failed to load analytics.' });
  }
});

router.get('/audit-logs', async (_req, res) => {
  try {
    const items = await getStore().listAuditLogs(60);
    res.json({ items });
  } catch (err) {
    console.error('[GET /api/admin/audit-logs]', err);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

export default router;

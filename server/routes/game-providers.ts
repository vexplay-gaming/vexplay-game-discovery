import { Router } from 'express';
import { z } from 'zod';
import { getStore } from '../db/store.ts';
import { AuthedRequest, requireAdmin } from '../middleware/admin-auth.ts';
import { adminActionLimiter } from '../middleware/rate-limit.ts';
import { runProviderImport } from '../services/game-importer.ts';

const router = Router();

router.use(requireAdmin);
router.use(adminActionLimiter);

router.get('/', async (_req, res) => {
  try {
    const store = getStore();
    const [providers, importLogs] = await Promise.all([
      store.listProviders(),
      store.listImportLogs(30),
    ]);
    res.json({ providers, importLogs });
  } catch (err) {
    console.error('[GET /api/admin/providers]', err);
    res.status(500).json({ error: 'Failed to load providers.' });
  }
});

const toggleSchema = z.object({
  is_enabled: z.boolean().optional(),
  auto_approve: z.boolean().optional(),
  sync_interval_minutes: z.number().int().min(0).max(10080).optional(),
  reset_offset: z.boolean().optional(),
});

router.patch('/:provider', async (req: AuthedRequest, res) => {
  const parsed = toggleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid provider configuration update.' });
    return;
  }
  const store = getStore();
  const { reset_offset, ...restPatch } = parsed.data;
  const patch: Record<string, unknown> = { ...restPatch };
  if (reset_offset) {
    const existing = await store.getProvider(req.params.provider);
    if (!existing) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    patch.config = { ...(existing.config || {}), nextOffset: 0 };
  }
  const updated = await store.updateProvider(req.params.provider, patch);
  if (!updated) {
    res.status(404).json({ error: 'Provider not found.' });
    return;
  }
  await store.addAuditLog({
    actor: req.adminActor || 'admin',
    action: 'provider_config_updated',
    target_type: 'provider',
    target_id: req.params.provider,
    details: parsed.data,
  });
  res.json({ provider: updated });
});

const syncSchema = z.object({
  simulated: z.boolean().optional().default(false),
  limit: z.number().int().min(1).max(96).optional().default(45),
  offset: z.number().int().min(0).max(25000).optional(),
});

router.post('/:provider/sync', async (req: AuthedRequest, res) => {
  const parsed = syncSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sync options.' });
    return;
  }

  try {
    const log = await runProviderImport(req.params.provider, {
      mode: parsed.data.simulated ? 'simulated' : 'manual',
      simulated: parsed.data.simulated,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
      actor: req.adminActor || 'admin',
    });
    res.json({ importLog: log });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Sync trigger failed.' });
  }
});

router.get('/logs', async (_req, res) => {
  try {
    const items = await getStore().listImportLogs(50);
    res.json({ items });
  } catch (err) {
    console.error('[GET /api/admin/providers/logs]', err);
    res.status(500).json({ error: 'Failed to load import logs.' });
  }
});

export default router;

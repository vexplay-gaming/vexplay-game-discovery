import { Router } from 'express';
import { z } from 'zod';
import { analyticsLimiter } from '../middleware/rate-limit.ts';
import { trackGameEvent } from '../services/game-analytics.ts';

const router = Router();

const eventSchema = z.object({
  slug: z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/i),
  event: z.enum(['page_view', 'play_click', 'game_launch']),
});

router.post('/event', analyticsLimiter, async (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid analytics event payload.' });
    return;
  }
  try {
    const ok = await trackGameEvent(parsed.data.slug.toLowerCase(), parsed.data.event);
    if (!ok) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    res.json({ recorded: true });
  } catch (err) {
    console.error('[POST /api/analytics/event]', err);
    res.status(500).json({ error: 'Failed to record analytics event.' });
  }
});

export default router;

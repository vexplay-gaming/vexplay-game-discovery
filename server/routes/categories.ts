import { Router } from 'express';
import { getCachedCategories } from '../services/game-catalog.ts';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const items = await getCachedCategories();
    res.json({ items });
  } catch (err) {
    console.error('[GET /api/categories]', err);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

export default router;

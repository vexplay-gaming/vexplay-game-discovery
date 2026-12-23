import { Router } from 'express';
import { getStore } from '../db/store.ts';
import { getCachedHomeShowcase, getCachedPublicGames } from '../services/game-catalog.ts';
import { sanitizePlainText } from '../services/game-validation.ts';

const router = Router();

router.get('/home', async (_req, res) => {
  try {
    const data = await getCachedHomeShowcase();
    res.json({ ...data, storageMode: getStore().mode });
  } catch (err) {
    console.error('[GET /api/games/home]', err);
    res.status(500).json({ error: 'Failed to load game discovery showcase.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const q = sanitizePlainText(req.query.q, 80);
    const category = sanitizePlainText(req.query.category, 50).toLowerCase();
    const tag = sanitizePlainText(req.query.tag, 40).toLowerCase();
    const featured = req.query.featured === 'true' || req.query.featured === '1';
    const rawSort = String(req.query.sort || 'recent');
    const sort = (['recent', 'popular', 'alpha', 'featured'].includes(rawSort)
      ? rawSort
      : 'recent') as 'recent' | 'popular' | 'alpha' | 'featured';
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit || 12) || 12));

    const result = await getCachedPublicGames({ q, category, tag, featured, sort, page, limit });
    res.json(result);
  } catch (err) {
    console.error('[GET /api/games]', err);
    res.status(500).json({ error: 'Failed to load games catalog.' });
  }
});

router.get('/:slug/related', async (req, res) => {
  try {
    const slug = sanitizePlainText(req.params.slug, 100).toLowerCase();
    const store = getStore();
    const game = await store.getGameBySlug(slug, false);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const related = await store.getRelatedGames(game, 4);
    res.json({ items: related });
  } catch (err) {
    console.error('[GET /api/games/:slug/related]', err);
    res.status(500).json({ error: 'Failed to load related games.' });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const slug = sanitizePlainText(req.params.slug, 100).toLowerCase();
    if (!/^[a-z0-9-]+$/.test(slug)) {
      res.status(400).json({ error: 'Invalid game slug.' });
      return;
    }
    const store = getStore();
    const game = await store.getGameBySlug(slug, false);
    if (!game) {
      res.status(404).json({ error: 'Game not found or unavailable.' });
      return;
    }
    const related = await store.getRelatedGames(game, 4);
    res.json({ game, related });
  } catch (err) {
    console.error('[GET /api/games/:slug]', err);
    res.status(500).json({ error: 'Failed to load game details.' });
  }
});

export default router;

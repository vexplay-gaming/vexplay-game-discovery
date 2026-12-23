import express, { Express } from 'express';
import { appConfig, getStorageMode, isSupabaseStorageConfigured } from './config.ts';
import { getStore } from './db/store.ts';
import { apiCorsMiddleware } from './middleware/cors.ts';
import { publicApiLimiter } from './middleware/rate-limit.ts';
import { renderPlayableGameHtml } from './playable-games.ts';
import adminGamesRouter from './routes/admin-games.ts';
import adminStorageRouter from './routes/admin-storage.ts';
import analyticsRouter from './routes/analytics.ts';
import authRouter from './routes/auth.ts';
import categoriesRouter from './routes/categories.ts';
import gameProvidersRouter from './routes/game-providers.ts';
import gamesRouter from './routes/games.ts';
import submissionsRouter from './routes/submissions.ts';
import {
  buildVersionStoragePrefix,
  downloadStorageObject,
  normalizeObjectPath,
  verifyPreviewToken,
} from './services/supabase-storage.ts';

/**
 * Mounts all VEXPLAY catalog, auth, playback relay, and Supabase Storage routes
 * onto an existing Express app (such as noconfig's `server.js`) without touching
 * existing `/`, `/health`, WebSocket, or Hyperbrowser handlers.
 */
export function mountVexplayRoutes(app: Express): void {
  // Exact-origin CORS allowlist & JSON parsing scoped strictly to /api
  app.use('/api', apiCorsMiddleware);
  app.use('/api', express.json({ limit: '1mb' }));

  // Health & config capability endpoint (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storageMode: getStorageMode(),
      supabaseStorageConfigured: isSupabaseStorageConfigured(),
      gamesBucket: appConfig.supabaseGamesBucket,
      cronEnabled: appConfig.cronEnabled,
    });
  });

  // Built-in sandboxed HTML5 games
  app.get('/play/:slug', (req, res) => {
    const slug = String(req.params.slug || '').toLowerCase();
    if (!/^[a-z0-9-]+$/.test(slug)) {
      res.status(400).send('Invalid game identifier.');
      return;
    }
    const html = renderPlayableGameHtml(slug);
    if (!html) {
      res.status(404).send('Game runtime not found.');
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('html').send(html);
  });

  // Isolated Supabase Storage HTML5 game playback relay
  app.get(/^\/game-host\/([a-zA-Z0-9_-]+)\/versions\/([a-zA-Z0-9_-]+)\/(.*)$/, async (req, res) => {
    try {
      const gameId = String(req.params[0] || '');
      const versionId = String(req.params[1] || '');
      const rawAssetPath = String(req.params[2] || '');

      if (!/^[a-zA-Z0-9_-]+$/.test(gameId) || !/^[a-zA-Z0-9_-]+$/.test(versionId)) {
        res.status(400).send('Invalid game or version identifier.');
        return;
      }

      if (!isSupabaseStorageConfigured()) {
        res.status(503).send('Supabase Storage is not configured on this server.');
        return;
      }

      const store = getStore();
      const game = await store.getGameById(gameId);
      if (!game) {
        res.status(404).send('Game not found.');
        return;
      }

      const isPubliclyApproved =
        game.is_approved && game.is_active && game.is_available && game.status !== 'disabled';
      const previewToken = String(req.query.preview || '');
      const previewExp = String(req.query.exp || '');
      const hasValidPreview =
        previewToken && previewExp && verifyPreviewToken(gameId, versionId, previewToken, previewExp);

      if (!isPubliclyApproved && !hasValidPreview) {
        res.status(403).send('This game is not published yet.');
        return;
      }

      const safeAssetPath = normalizeObjectPath(rawAssetPath || game.entry_file || 'index.html');
      const objectPath = `${buildVersionStoragePrefix(gameId, versionId)}/${safeAssetPath}`;
      const asset = await downloadStorageObject(objectPath);

      if (!asset) {
        res.status(404).send('Game asset not found.');
        return;
      }

      const isHtml = /\.html?$/i.test(safeAssetPath);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Cache-Control',
        isHtml || hasValidPreview
          ? 'public, max-age=300, must-revalidate'
          : 'public, max-age=31536000, immutable'
      );
      if (isHtml) {
        res.setHeader(
          'Content-Security-Policy',
          "sandbox allow-scripts allow-pointer-lock; default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval';"
        );
      }
      res.setHeader('Content-Type', asset.contentType);
      res.send(asset.buffer);
    } catch (err) {
      console.error('[GET /game-host]', err);
      res.status(500).send('Unable to serve game asset.');
    }
  });

  // REST API routes
  app.use('/api/auth', authRouter);
  app.use('/api/categories', publicApiLimiter, categoriesRouter);
  app.use('/api/games', publicApiLimiter, gamesRouter);
  app.use('/api/submissions', submissionsRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/admin/providers', gameProvidersRouter);
  app.use('/api/admin/storage', adminStorageRouter);
  app.use('/api/admin', adminGamesRouter);

  // Unknown API route 404 (Express 4 & 5 compatible)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });
}

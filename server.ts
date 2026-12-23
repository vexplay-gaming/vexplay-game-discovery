import fs from 'fs';
import path from 'path';
import express from 'express';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import { appConfig, getStorageMode, isSupabaseStorageConfigured } from './server/config.ts';
import { getStore } from './server/db/store.ts';
import { startScheduledImports, stopScheduledImports } from './server/jobs/scheduled-imports.ts';
import { apiCorsMiddleware } from './server/middleware/cors.ts';
import { publicApiLimiter } from './server/middleware/rate-limit.ts';
import { renderPlayableGameHtml } from './server/playable-games.ts';
import adminGamesRouter from './server/routes/admin-games.ts';
import adminStorageRouter from './server/routes/admin-storage.ts';
import analyticsRouter from './server/routes/analytics.ts';
import authRouter from './server/routes/auth.ts';
import categoriesRouter from './server/routes/categories.ts';
import gameProvidersRouter from './server/routes/game-providers.ts';
import gamesRouter from './server/routes/games.ts';
import submissionsRouter from './server/routes/submissions.ts';
import { buildRobotsTxt, buildSitemapXml, injectGameSeoMeta } from './server/services/seo.ts';
import {
  buildVersionStoragePrefix,
  downloadStorageObject,
  normalizeObjectPath,
  verifyPreviewToken,
} from './server/services/supabase-storage.ts';

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers tuned for AI Studio preview iframe compatibility
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  app.use(express.json({ limit: '1mb' }));

  // Exact-origin CORS allowlist for cross-origin Cloud Run frontend requests
  app.use('/api', apiCorsMiddleware);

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

  // SEO endpoints
  app.get('/robots.txt', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(buildRobotsTxt(appConfig.appUrl.includes('localhost') ? origin : appConfig.appUrl));
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const origin = `${req.protocol}://${req.get('host')}`;
      const xml = await buildSitemapXml(appConfig.appUrl.includes('localhost') ? origin : appConfig.appUrl);
      res.type('application/xml').send(xml);
    } catch (err) {
      console.error('[GET /sitemap.xml]', err);
      res.status(500).type('text/plain').send('Failed to generate sitemap.');
    }
  });

  // Built-in sandboxed HTML5 games (same-origin, run inside sandbox="allow-scripts")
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

  // Isolated Supabase Storage HTML5 game playback relay.
  // - Only approved, active games are publicly playable.
  // - Unpublished games require a valid short-lived HMAC preview token from an admin.
  // - Serves exact MIME types, supports relative asset paths & nested dirs, sets
  //   immutable caching for non-HTML assets, and enforces `sandbox` CSP so untrusted
  //   game JavaScript can never access VEXPLAY cookies, admin sessions, or localStorage.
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

      const isPubliclyApproved = game.is_approved && game.is_active && game.is_available && game.status !== 'disabled';
      const previewToken = String(req.query.preview || '');
      const previewExp = String(req.query.exp || '');
      const hasValidPreview = previewToken && previewExp && verifyPreviewToken(gameId, versionId, previewToken, previewExp);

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

  const rootDir = process.cwd();

  if (!appConfig.isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    app.use(express.static(distDir, { index: false }));

    const indexPath = path.resolve(distDir, 'index.html');
    const cachedTemplate = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf-8') : '';

    app.get(/.*/, async (req, res) => {
      if (!cachedTemplate) {
        res.status(500).send('Application build missing.');
        return;
      }
      const gameMatch = req.path.match(/^\/games\/([a-z0-9-]+)\/?$/i);
      if (gameMatch) {
        const origin = appConfig.appUrl.includes('localhost')
          ? `${req.protocol}://${req.get('host')}`
          : appConfig.appUrl;
        const injected = await injectGameSeoMeta(cachedTemplate, gameMatch[1].toLowerCase(), origin);
        res.type('html').send(injected);
        return;
      }
      res.type('html').send(cachedTemplate);
    });
  }

  const server = app.listen(appConfig.port, '0.0.0.0', () => {
    console.log(
      `[VEXPLAY] Server listening on http://localhost:${appConfig.port} (storage: ${getStorageMode()})`
    );
    startScheduledImports();
  });

  const shutdown = () => {
    stopScheduledImports();
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[VEXPLAY] Fatal startup error:', err);
  process.exit(1);
});

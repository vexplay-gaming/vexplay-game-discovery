import { appConfig } from '../config.ts';
import {
  mapCategoryAlias,
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeTags,
  validatePublicHttpUrl,
} from '../services/game-validation.ts';
import { NormalizedGameInput } from '../types.ts';
import { GameProvider, ProviderFetchOptions, ProviderFetchResult } from './types.ts';

interface GameArterListItem {
  slug?: string;
  name?: string;
  categories?: string[];
  thumbnail?: string;
  platforms?: { desktop?: boolean; mobile?: boolean };
  published_at?: number;
  updated_at?: number;
}

interface GameArterDetailResponse {
  slug?: string;
  name?: string;
  description?: string;
  controls?: string;
  play_url?: string;
  embed_url?: string;
  url?: string;
  iframe_url?: string;
  developer?: string;
  author?: string;
  categories?: string[];
  tags?: string[];
  thumbnail?: string;
  platforms?: { desktop?: boolean; mobile?: boolean };
}

const SIMULATED_GAMEARTER_FEED: NormalizedGameInput[] = [
  {
    provider_id: 'gamearter',
    provider_game_id: 'ga-sim-canyon-apex',
    title: 'Canyon Apex GT',
    description:
      'High-altitude desert circuit racing with responsive drift physics and ghost lap timers. (Simulated GameArter catalog entry for testing.)',
    controls: 'Arrow keys or WASD to drive, Shift to drift.',
    thumbnail_url: '',
    embed_url: 'https://www.gamearter.com/game/canyon-apex-gt',
    category_slug: 'racing',
    tags: ['racing', 'drift', '3d', 'simulated-feed'],
    provider: 'gamearter',
    developer_name: 'GameArter Partner Studio',
    distribution_permission: 'authorized_api',
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: 'allow-scripts allow-same-origin allow-pointer-lock',
    source_url: 'https://www.gamearter.com/api/v1/catalog',
  },
  {
    provider_id: 'gamearter',
    provider_game_id: 'ga-sim-brick-bastion',
    title: 'Brick Bastion',
    description:
      'Construct defensive stone bastions and hold narrow valley passes against escalating waves. (Simulated GameArter catalog entry for testing.)',
    controls: 'Mouse click to build and upgrade turrets.',
    thumbnail_url: '',
    embed_url: 'https://www.gamearter.com/game/brick-bastion',
    category_slug: 'strategy',
    tags: ['strategy', 'tower-defense', 'simulated-feed'],
    provider: 'gamearter',
    developer_name: 'GameArter Partner Studio',
    distribution_permission: 'authorized_api',
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: 'allow-scripts allow-same-origin',
    source_url: 'https://www.gamearter.com/api/v1/catalog',
  },
  {
    provider_id: 'gamearter',
    provider_game_id: 'ga-sim-metro-tiles',
    title: 'Metro Tiles',
    description:
      'Connect subterranean transit lines across busy district grids in this minimal commuter puzzle. (Simulated GameArter catalog entry for testing.)',
    controls: 'Drag between stations to route clean lines.',
    thumbnail_url: '',
    embed_url: 'https://www.gamearter.com/game/metro-tiles',
    category_slug: 'puzzle',
    tags: ['puzzle', 'transit', 'minimalist', 'simulated-feed'],
    provider: 'gamearter',
    developer_name: 'GameArter Partner Studio',
    distribution_permission: 'authorized_api',
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: 'allow-scripts allow-same-origin',
    source_url: 'https://www.gamearter.com/api/v1/catalog',
  },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class GameArterProvider implements GameProvider {
  readonly id = 'gamearter';
  readonly displayName = 'GameArter Catalog API';
  readonly permissionBasis = 'Open publisher distribution API (https://www.gamearter.com/api/v1/catalog)';

  async fetchGames(options: ProviderFetchOptions = {}): Promise<ProviderFetchResult> {
    if (options.simulated) {
      return {
        games: SIMULATED_GAMEARTER_FEED,
        totalAvailable: SIMULATED_GAMEARTER_FEED.length,
        completeSnapshot: false,
        errors: [],
        mode: 'simulated',
      };
    }

    const baseCheck = validatePublicHttpUrl(appConfig.gameArterBaseUrl, 'GameArter base URL');
    if (!baseCheck.valid || !baseCheck.normalized) {
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [{ reason: baseCheck.reason || 'Invalid GameArter base URL configuration.' }],
        mode: 'live',
      };
    }

    const limit = Math.min(96, Math.max(1, options.limit || 45));
    const offset = Math.max(0, options.offset || 0);
    const listUrl = `${baseCheck.normalized.replace(/\/+$/, '')}/games?limit=${limit}&offset=${offset}`;
    const errors: ProviderFetchResult['errors'] = [];
    const games: NormalizedGameInput[] = [];

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'VEXPLAY-CatalogSync/1.0',
    };
    if (appConfig.gameArterApiKey) {
      headers.Authorization = `Bearer ${appConfig.gameArterApiKey}`;
    }

    let payload: { total?: number; games?: GameArterListItem[] };
    try {
      const res = await fetch(listUrl, {
        headers,
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) {
        return {
          games: [],
          totalAvailable: 0,
          completeSnapshot: false,
          errors: [{ reason: `GameArter API returned HTTP ${res.status}.` }],
          mode: 'live',
        };
      }
      payload = (await res.json()) as { total?: number; games?: GameArterListItem[] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error reaching GameArter API.';
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [{ reason: `GameArter fetch failed: ${msg}` }],
        mode: 'live',
      };
    }

    const items = Array.isArray(payload.games) ? payload.games : [];

    // Fetch per-game details with gentle rate limiting (150ms spacing)
    for (const item of items) {
      if (!item.slug || !item.name) {
        errors.push({ title: item.name, reason: 'Skipped GameArter entry missing slug or name.' });
        continue;
      }

      const safeSlug = sanitizePlainText(item.slug, 100);
      if (!/^[a-z0-9-]+$/i.test(safeSlug)) {
        errors.push({ provider_game_id: safeSlug, reason: 'Invalid GameArter slug format.' });
        continue;
      }

      let detail: GameArterDetailResponse = {};
      try {
        await sleep(150);
        const detailRes = await fetch(`${baseCheck.normalized.replace(/\/+$/, '')}/games/${encodeURIComponent(safeSlug)}`, {
          headers,
          signal: AbortSignal.timeout(8_000),
        });
        if (detailRes.ok) {
          detail = (await detailRes.json()) as GameArterDetailResponse;
        }
      } catch {
        // Proceed with list metadata and mark error note if play URL missing
      }

      const rawEmbed =
        detail.embed_url ||
        detail.iframe_url ||
        detail.play_url ||
        `https://www.gamearter.com/game/${encodeURIComponent(safeSlug)}`;
      const primaryCat = detail.categories?.[0] || item.categories?.[0] || 'arcade';

      games.push({
        provider_id: this.id,
        provider_game_id: safeSlug,
        title: sanitizePlainText(detail.name || item.name, 120),
        description:
          sanitizeMultilineText(detail.description, 2000) ||
          `Play ${sanitizePlainText(item.name, 120)} directly in your browser via GameArter.`,
        controls: sanitizePlainText(detail.controls || '', 400),
        thumbnail_url: detail.thumbnail || item.thumbnail || '',
        embed_url: rawEmbed,
        category_slug: mapCategoryAlias(primaryCat),
        tags: sanitizeTags([...(detail.tags || []), ...(detail.categories || item.categories || [])]),
        provider: this.id,
        developer_name: sanitizePlainText(detail.developer || detail.author || 'GameArter Partner', 100),
        distribution_permission: 'authorized_api',
        platforms: {
          desktop: detail.platforms?.desktop ?? item.platforms?.desktop ?? true,
          mobile: detail.platforms?.mobile ?? item.platforms?.mobile ?? true,
        },
        allow_fullscreen: true,
        sandbox_policy: 'allow-scripts allow-same-origin allow-pointer-lock',
        source_url: `${baseCheck.normalized.replace(/\/+$/, '')}/games/${encodeURIComponent(safeSlug)}`,
      });
    }

    return {
      games,
      totalAvailable: Number(payload.total || items.length),
      completeSnapshot: false,
      errors,
      mode: 'live',
    };
  }
}

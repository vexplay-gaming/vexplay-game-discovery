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

interface GamePixFeedItem {
  id?: string | number;
  title?: string;
  namespace?: string;
  description?: string;
  category?: string;
  orientation?: string;
  quality_score?: number;
  width?: number;
  height?: number;
  banner_image?: string;
  image?: string;
  url?: string;
}

interface GamePixFeedResponse {
  items?: GamePixFeedItem[];
  last_page_url?: string;
  next_url?: string;
}

const VALID_PAGINATION = [12, 24, 48, 96] as const;

function pickPagination(limit: number): (typeof VALID_PAGINATION)[number] {
  if (limit <= 12) return 12;
  if (limit <= 24) return 24;
  if (limit <= 48) return 48;
  return 96;
}

function safeSid(raw: string): string {
  const cleaned = raw.trim();
  return /^[a-zA-Z0-9_-]{1,64}$/.test(cleaned) ? cleaned : '1';
}

function parseTotalFromLastPage(lastPageUrl: string | undefined, pageSize: number, fallback: number): number {
  if (!lastPageUrl) return fallback;
  try {
    const parsed = new URL(lastPageUrl);
    const lastPage = Number(parsed.searchParams.get('page'));
    if (Number.isFinite(lastPage) && lastPage > 0) {
      return lastPage * pageSize;
    }
  } catch {
    // Ignore malformed pagination link
  }
  return fallback;
}

const SIMULATED_GAMEPIX_FEED: NormalizedGameInput[] = [
  {
    provider_id: 'gamepix',
    provider_game_id: 'gp-sim-drop-planets',
    title: 'Drop Planets (Simulated)',
    description:
      'Merge matching celestial spheres and chain gravity combos before the orbit fills up. (Simulated GamePix feed entry for testing.)',
    controls: 'Click, tap, or drag to drop planets.',
    thumbnail_url: '',
    embed_url: 'https://play.gamepix.com/drop-planets/embed?sid=1',
    category_slug: 'puzzle',
    tags: ['puzzle', 'merge', 'simulated-feed'],
    provider: 'gamepix',
    developer_name: 'GamePix Partner',
    distribution_permission: 'authorized_feed',
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: 'allow-scripts allow-same-origin allow-pointer-lock',
    source_url: 'https://feeds.gamepix.com/v2/json',
  },
  {
    provider_id: 'gamepix',
    provider_game_id: 'gp-sim-sky-drift',
    title: 'Sky Drift Arena (Simulated)',
    description:
      'Pilot nimble aircraft through aerial rings and outmaneuver rival waves. (Simulated GamePix feed entry for testing.)',
    controls: 'Arrow keys or WASD to steer.',
    thumbnail_url: '',
    embed_url: 'https://play.gamepix.com/sky-drift-arena/embed?sid=1',
    category_slug: 'action',
    tags: ['action', 'arcade', 'simulated-feed'],
    provider: 'gamepix',
    developer_name: 'GamePix Partner',
    distribution_permission: 'authorized_feed',
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: 'allow-scripts allow-same-origin allow-pointer-lock',
    source_url: 'https://feeds.gamepix.com/v2/json',
  },
  {
    provider_id: 'gamepix',
    provider_game_id: 'gp-sim-pixel-kick',
    title: 'Pixel Kick Cup (Simulated)',
    description:
      'Fast arcade soccer matches with one-button volleys and knockout brackets. (Simulated GamePix feed entry for testing.)',
    controls: 'Arrow keys to move, Space to kick.',
    thumbnail_url: '',
    embed_url: 'https://play.gamepix.com/pixel-kick-cup/embed?sid=1',
    category_slug: 'sports',
    tags: ['sports', 'soccer', 'simulated-feed'],
    provider: 'gamepix',
    developer_name: 'GamePix Partner',
    distribution_permission: 'authorized_feed',
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: 'allow-scripts allow-same-origin allow-pointer-lock',
    source_url: 'https://feeds.gamepix.com/v2/json',
  },
];

export class GamePixProvider implements GameProvider {
  readonly id = 'gamepix';
  readonly displayName = 'GamePix Catalog Feed';
  readonly permissionBasis = 'Official publisher JSON feed (https://feeds.gamepix.com/v2/json)';

  async fetchGames(options: ProviderFetchOptions = {}): Promise<ProviderFetchResult> {
    if (options.simulated) {
      return {
        games: SIMULATED_GAMEPIX_FEED,
        totalAvailable: SIMULATED_GAMEPIX_FEED.length,
        completeSnapshot: false,
        errors: [],
        mode: 'simulated',
      };
    }

    const baseCheck = validatePublicHttpUrl(appConfig.gamePixFeedUrl, 'GamePix feed URL');
    if (!baseCheck.valid || !baseCheck.normalized) {
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [{ reason: baseCheck.reason || 'Invalid GamePix feed URL configuration.' }],
        mode: 'live',
      };
    }

    const sid = safeSid(appConfig.gamePixSid);
    const limit = Math.min(96, Math.max(1, options.limit || 45));
    const offset = Math.max(0, options.offset || 0);
    const pagination = pickPagination(limit);
    let page = Math.floor(offset / pagination) + 1;
    let sliceStart = offset % pagination;

    const errors: ProviderFetchResult['errors'] = [];
    const collected: GamePixFeedItem[] = [];
    let totalAvailable = 0;

    for (let attempt = 0; attempt < 3 && collected.length < limit; attempt++) {
      const feedUrlObj = new URL(baseCheck.normalized);
      feedUrlObj.searchParams.set('sid', sid);
      feedUrlObj.searchParams.set('pagination', String(pagination));
      feedUrlObj.searchParams.set('page', String(page));
      feedUrlObj.searchParams.set('order', 'quality');

      let payload: GamePixFeedResponse;
      try {
        const res = await fetch(feedUrlObj.toString(), {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'VEXPLAY-CatalogSync/1.0',
          },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          if (collected.length === 0) {
            return {
              games: [],
              totalAvailable: 0,
              completeSnapshot: false,
              errors: [{ reason: `GamePix feed returned HTTP ${res.status}.` }],
              mode: 'live',
            };
          }
          break;
        }
        payload = (await res.json()) as GamePixFeedResponse;
      } catch (err) {
        if (collected.length === 0) {
          const msg = err instanceof Error ? err.message : 'Network error reaching GamePix feed.';
          return {
            games: [],
            totalAvailable: 0,
            completeSnapshot: false,
            errors: [{ reason: `GamePix feed fetch failed: ${msg}` }],
            mode: 'live',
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

    const games: NormalizedGameInput[] = [];
    const slice = collected;

    for (const item of slice) {
      const rawId = item.id !== undefined ? String(item.id).trim() : '';
      const rawNamespace = typeof item.namespace === 'string' ? item.namespace.trim() : '';
      const providerGameId = sanitizePlainText(rawNamespace || rawId, 100);
      if (!providerGameId || !item.title) {
        errors.push({ title: item.title, reason: 'Skipped GamePix entry missing id/namespace or title.' });
        continue;
      }

      if (!/^[a-z0-9._-]+$/i.test(providerGameId)) {
        errors.push({ provider_game_id: providerGameId, title: item.title, reason: 'Invalid GamePix identifier format.' });
        continue;
      }

      let embedUrl =
        typeof item.url === 'string' && item.url.trim()
          ? item.url.trim()
          : `https://play.gamepix.com/${encodeURIComponent(providerGameId)}/embed?sid=${encodeURIComponent(sid)}`;
      try {
        const parsedEmbed = new URL(embedUrl);
        if (!parsedEmbed.searchParams.has('sid')) {
          parsedEmbed.searchParams.set('sid', sid);
          embedUrl = parsedEmbed.toString();
        }
      } catch {
        // Let validateEmbedUrl handle malformed URLs downstream
      }

      const categoryRaw = typeof item.category === 'string' ? item.category.trim() : 'arcade';
      const title = sanitizePlainText(item.title, 120);

      games.push({
        provider_id: this.id,
        provider_game_id: providerGameId,
        title,
        description:
          sanitizeMultilineText(item.description, 2000) ||
          `Play ${title} directly in your browser on VEXPLAY via GamePix.`,
        controls: '',
        thumbnail_url: item.banner_image || item.image || '',
        embed_url: embedUrl,
        category_slug: mapCategoryAlias(categoryRaw),
        tags: sanitizeTags([categoryRaw, item.orientation || '', 'html5']),
        provider: this.id,
        developer_name: 'GamePix Partner',
        distribution_permission: 'authorized_feed',
        platforms: {
          desktop: true,
          mobile: true,
        },
        allow_fullscreen: true,
        sandbox_policy: 'allow-scripts allow-same-origin allow-pointer-lock',
        source_url: baseCheck.normalized,
      });
    }

    return {
      games,
      totalAvailable,
      completeSnapshot: false,
      errors,
      mode: 'live',
    };
  }
}

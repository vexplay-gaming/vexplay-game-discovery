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

interface RawPlayKovoItem {
  id?: string | number;
  slug?: string;
  title?: string;
  name?: string;
  description?: string;
  controls?: string;
  thumbnail?: string;
  thumbnail_url?: string;
  image?: string;
  embed_url?: string;
  url?: string;
  iframe?: string;
  category?: string;
  categories?: string[];
  tags?: string[] | string;
  developer?: string;
  developer_name?: string;
}

const SIMULATED_PLAYKOVO_FEED: NormalizedGameInput[] = [
  {
    provider_id: 'playkovo',
    provider_game_id: 'pk-sim-timber-sort',
    title: 'Timber Sort',
    description:
      'Arrange milled oak and cedar planks into tidy workshop bays under a gentle clock. (Simulated PlayKovo JSON feed entry for testing.)',
    controls: 'Click or drag planks between open racks.',
    thumbnail_url: '',
    embed_url: 'https://playkovo.com/embed/timber-sort',
    category_slug: 'casual',
    tags: ['casual', 'sorting', 'relaxing', 'simulated-feed'],
    provider: 'playkovo',
    developer_name: 'PlayKovo Catalog',
    distribution_permission: 'authorized_feed',
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: 'allow-scripts allow-same-origin',
    source_url: 'https://playkovo.com',
  },
  {
    provider_id: 'playkovo',
    provider_game_id: 'pk-sim-ridge-ski',
    title: 'Ridge Slalom',
    description:
      'Carve crisp gates down alpine powder slopes and beat your seasonal checkpoint splits. (Simulated PlayKovo JSON feed entry for testing.)',
    controls: 'Arrow Left / Right to carve around flags.',
    thumbnail_url: '',
    embed_url: 'https://playkovo.com/embed/ridge-ski',
    category_slug: 'sports',
    tags: ['sports', 'skiing', 'alpine', 'simulated-feed'],
    provider: 'playkovo',
    developer_name: 'PlayKovo Catalog',
    distribution_permission: 'authorized_feed',
    platforms: { desktop: true, mobile: true },
    allow_fullscreen: true,
    sandbox_policy: 'allow-scripts allow-same-origin',
    source_url: 'https://playkovo.com',
  },
];

function extractIframeSrc(raw: string): string {
  const match = raw.match(/src=["']([^"']+)["']/i);
  return match ? match[1] : raw;
}

export class PlayKovoProvider implements GameProvider {
  readonly id = 'playkovo';
  readonly displayName = 'PlayKovo JSON Feed';
  readonly permissionBasis = 'Authorized PlayKovo publisher JSON feed or direct catalog upload';

  private normalizeArray(rawItems: unknown[]): {
    games: NormalizedGameInput[];
    errors: ProviderFetchResult['errors'];
  } {
    const games: NormalizedGameInput[] = [];
    const errors: ProviderFetchResult['errors'] = [];

    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') {
        errors.push({ reason: 'Skipped invalid non-object JSON feed entry.' });
        continue;
      }
      const item = raw as RawPlayKovoItem;
      const title = sanitizePlainText(item.title || item.name || '', 120);
      const id = sanitizePlainText(String(item.id ?? item.slug ?? ''), 120);
      if (!id || !title) {
        errors.push({ title: title || undefined, reason: 'Entry missing required id/slug or title.' });
        continue;
      }

      const rawEmbedSource = item.embed_url || item.url || (item.iframe ? extractIframeSrc(item.iframe) : '');
      if (!rawEmbedSource) {
        errors.push({ provider_game_id: id, title, reason: 'Entry missing embed_url.' });
        continue;
      }

      const categoryRaw = item.category || item.categories?.[0] || 'casual';

      games.push({
        provider_id: this.id,
        provider_game_id: id,
        title,
        description:
          sanitizeMultilineText(item.description || '', 2000) ||
          `Play ${title} directly in your browser.`,
        controls: sanitizePlainText(item.controls || '', 400),
        thumbnail_url: item.thumbnail_url || item.thumbnail || item.image || '',
        embed_url: rawEmbedSource,
        category_slug: mapCategoryAlias(categoryRaw),
        tags: sanitizeTags(item.tags || []),
        provider: this.id,
        developer_name: sanitizePlainText(item.developer_name || item.developer || 'PlayKovo Publisher', 100),
        distribution_permission: 'authorized_feed',
        platforms: { desktop: true, mobile: true },
        allow_fullscreen: true,
        sandbox_policy: 'allow-scripts allow-same-origin',
        source_url: 'https://playkovo.com',
      });
    }

    return { games, errors };
  }

  async fetchGames(options: ProviderFetchOptions = {}): Promise<ProviderFetchResult> {
    if (options.customJsonItems) {
      const { games, errors } = this.normalizeArray(options.customJsonItems);
      return {
        games,
        totalAvailable: options.customJsonItems.length,
        completeSnapshot: false,
        errors,
        mode: 'json_upload',
      };
    }

    if (options.simulated) {
      return {
        games: SIMULATED_PLAYKOVO_FEED,
        totalAvailable: SIMULATED_PLAYKOVO_FEED.length,
        completeSnapshot: false,
        errors: [],
        mode: 'simulated',
      };
    }

    if (!appConfig.playKovoFeedUrl) {
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [
          {
            reason:
              'PLAYKOVO_FEED_URL is not configured. Set it in your server environment or upload a PlayKovo JSON catalog file in Admin -> Providers.',
          },
        ],
        mode: 'live',
      };
    }

    const urlCheck = validatePublicHttpUrl(appConfig.playKovoFeedUrl, 'PlayKovo feed URL');
    if (!urlCheck.valid || !urlCheck.normalized) {
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [{ reason: urlCheck.reason || 'Invalid PLAYKOVO_FEED_URL.' }],
        mode: 'live',
      };
    }

    try {
      const res = await fetch(urlCheck.normalized, {
        headers: { Accept: 'application/json', 'User-Agent': 'VEXPLAY-CatalogSync/1.0' },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) {
        return {
          games: [],
          totalAvailable: 0,
          completeSnapshot: false,
          errors: [{ reason: `PlayKovo feed returned HTTP ${res.status}.` }],
          mode: 'live',
        };
      }
      const data: unknown = await res.json();
      const rawList = Array.isArray(data)
        ? data
        : data && typeof data === 'object' && Array.isArray((data as { games?: unknown[] }).games)
        ? (data as { games: unknown[] }).games
        : [];
      const { games, errors } = this.normalizeArray(rawList);
      return {
        games,
        totalAvailable: rawList.length,
        completeSnapshot: true,
        errors,
        mode: 'live',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error reading PlayKovo JSON feed.';
      return {
        games: [],
        totalAvailable: 0,
        completeSnapshot: false,
        errors: [{ reason: `PlayKovo feed fetch failed: ${msg}` }],
        mode: 'live',
      };
    }
  }
}

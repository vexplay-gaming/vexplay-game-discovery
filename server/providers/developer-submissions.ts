import { getStore } from '../db/store.ts';
import {
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeTags,
} from '../services/game-validation.ts';
import { NormalizedGameInput } from '../types.ts';
import { GameProvider, ProviderFetchResult } from './types.ts';

export class DeveloperSubmissionProvider implements GameProvider {
  readonly id = 'developer_submission';
  readonly displayName = 'Independent Developers';
  readonly permissionBasis = 'Explicit developer rights confirmation + server-side admin approval';

  async fetchGames(): Promise<ProviderFetchResult> {
    const store = getStore();
    const approved = await store.listSubmissions('approved');
    const categories = await store.listCategories(false);
    const catById = new Map(categories.map((c) => [c.id, c.slug]));

    const games: NormalizedGameInput[] = approved
      .filter((s) => s.permission_confirmation)
      .map((s) => ({
        provider_id: this.id,
        provider_game_id: s.tracking_code,
        title: sanitizePlainText(s.game_title, 120),
        description: sanitizeMultilineText(s.game_description, 2000),
        thumbnail_url: s.thumbnail_url,
        embed_url: s.embed_url,
        category_slug: (s.category_id && catById.get(s.category_id)) || 'arcade',
        tags: sanitizeTags(s.tags),
        provider: this.id,
        developer_name: sanitizePlainText(s.developer_name, 100),
        distribution_permission: 'developer_granted',
        platforms: { desktop: true, mobile: true },
        allow_fullscreen: true,
        sandbox_policy: 'allow-scripts allow-same-origin',
        source_url: null,
      }));

    return {
      games,
      totalAvailable: games.length,
      completeSnapshot: false,
      errors: [],
      mode: 'live',
    };
  }
}

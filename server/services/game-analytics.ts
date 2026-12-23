import { getStore } from '../db/store.ts';
import { invalidateCatalogCache } from './game-catalog.ts';

export type AnalyticsEventType = 'page_view' | 'play_click' | 'game_launch';

export async function trackGameEvent(
  slug: string,
  eventType: AnalyticsEventType
): Promise<boolean> {
  const store = getStore();
  const game = await store.getGameBySlug(slug, false);
  if (!game) return false;
  await store.recordAnalyticsEvent(game.id, game.category_id, eventType);
  // Invalidate short-lived cache so Trending reflects real play activity immediately
  invalidateCatalogCache();
  return true;
}

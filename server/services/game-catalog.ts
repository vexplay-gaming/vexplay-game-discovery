import { appConfig } from '../config.ts';
import { getStore } from '../db/store.ts';
import { CategoryRecord, GameQueryOptions, GameRecord, PaginatedResult } from '../types.ts';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

function readCache<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function writeCache<T>(key: string, value: T, ttlMs = appConfig.catalogCacheTtlMs): void {
  if (cache.size > 250) {
    // Simple bounded eviction
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function invalidateCatalogCache(): void {
  cache.clear();
}

export async function getCachedCategories(): Promise<CategoryRecord[]> {
  const key = 'categories:public';
  const hit = readCache<CategoryRecord[]>(key);
  if (hit) return hit;
  const fresh = await getStore().listCategories(true);
  writeCache(key, fresh);
  return fresh;
}

export async function getCachedHomeShowcase(): Promise<{
  featured: GameRecord[];
  trending: GameRecord[];
  recent: GameRecord[];
  categories: CategoryRecord[];
  totalApproved: number;
}> {
  const key = 'home:showcase';
  const hit = readCache<{
    featured: GameRecord[];
    trending: GameRecord[];
    recent: GameRecord[];
    categories: CategoryRecord[];
    totalApproved: number;
  }>(key);
  if (hit) return hit;

  const store = getStore();
  const [featuredRes, trendingRes, recentRes, categories] = await Promise.all([
    store.queryGames({ featured: true, sort: 'featured', limit: 6, page: 1 }),
    store.queryGames({ sort: 'popular', limit: 8, page: 1 }),
    store.queryGames({ sort: 'recent', limit: 8, page: 1 }),
    store.listCategories(true),
  ]);

  const data = {
    featured: featuredRes.items,
    trending: trendingRes.items,
    recent: recentRes.items,
    categories,
    totalApproved: recentRes.total,
  };
  writeCache(key, data, 15_000);
  return data;
}

export async function getCachedPublicGames(
  options: GameQueryOptions
): Promise<PaginatedResult<GameRecord>> {
  const safeKey = `games:${JSON.stringify({
    q: options.q || '',
    c: options.category || '',
    t: options.tag || '',
    f: Boolean(options.featured),
    s: options.sort || 'recent',
    p: options.page || 1,
    l: options.limit || 12,
  })}`;
  const hit = readCache<PaginatedResult<GameRecord>>(safeKey);
  if (hit) return hit;

  const fresh = await getStore().queryGames({ ...options, includeUnapproved: false });
  writeCache(safeKey, fresh, 15_000);
  return fresh;
}

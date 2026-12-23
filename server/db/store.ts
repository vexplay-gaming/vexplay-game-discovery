import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { appConfig, isSupabaseConfigured, isSupabaseStorageConfigured } from '../config.ts';
import {
  AdminAuditLogRecord,
  AnalyticsDailyRecord,
  CategoryRecord,
  GameImportLogRecord,
  GameQueryOptions,
  GameRecord,
  GameSubmissionRecord,
  GameVersionRecord,
  PaginatedResult,
  ProviderConfigRecord,
  StorageOverview,
  UploadJobRecord,
} from '../types.ts';
import { SEED_CATEGORIES, SEED_GAMES, SEED_PROVIDERS } from './seed-data.ts';
import { buildGameHostUrl } from '../services/supabase-storage.ts';

const todayKey = (): string => new Date().toISOString().slice(0, 10);

export interface UpsertGameResult {
  game: GameRecord;
  action: 'added' | 'updated' | 'unchanged';
}

export interface AnalyticsSummary {
  totalViews: number;
  totalPlayClicks: number;
  totalLaunches: number;
  topGames: Array<{
    id: string;
    title: string;
    slug: string;
    categoryName: string;
    page_views: number;
    play_clicks: number;
    game_launches: number;
  }>;
  topCategories: Array<{
    id: string;
    name: string;
    slug: string;
    page_views: number;
    play_clicks: number;
    game_launches: number;
    game_count: number;
  }>;
  dailySeries: Array<{
    date: string;
    page_views: number;
    play_clicks: number;
    game_launches: number;
  }>;
}

export interface DataStore {
  mode: 'supabase' | 'local_preview';
  // Categories
  listCategories(includeCounts?: boolean): Promise<CategoryRecord[]>;
  getCategoryBySlug(slug: string): Promise<CategoryRecord | null>;
  getCategoryById(id: string): Promise<CategoryRecord | null>;

  // Games
  queryGames(options: GameQueryOptions): Promise<PaginatedResult<GameRecord>>;
  getGameBySlug(slug: string, includeUnapproved?: boolean): Promise<GameRecord | null>;
  getGameById(id: string): Promise<GameRecord | null>;
  getRelatedGames(game: GameRecord, limit?: number): Promise<GameRecord[]>;
  upsertGameByProvider(
    payload: Omit<
      GameRecord,
      'id' | 'category' | 'page_views' | 'play_clicks' | 'game_launches' | 'created_at' | 'updated_at'
    >
  ): Promise<UpsertGameResult>;
  updateGame(id: string, patch: Partial<GameRecord>): Promise<GameRecord | null>;
  deleteGame(id: string): Promise<boolean>;
  markMissingProviderGamesUnavailable(provider: string, seenProviderGameIds: Set<string>): Promise<number>;

  // Submissions
  createSubmission(
    sub: Omit<GameSubmissionRecord, 'id' | 'tracking_code' | 'status' | 'review_notes' | 'published_game_id' | 'submitted_at' | 'reviewed_at'>
  ): Promise<GameSubmissionRecord>;
  listSubmissions(status?: string): Promise<GameSubmissionRecord[]>;
  getSubmissionById(id: string): Promise<GameSubmissionRecord | null>;
  getSubmissionByTrackingCode(code: string): Promise<GameSubmissionRecord | null>;
  updateSubmission(id: string, patch: Partial<GameSubmissionRecord>): Promise<GameSubmissionRecord | null>;

  // Providers & Import Logs
  listProviders(): Promise<ProviderConfigRecord[]>;
  getProvider(provider: string): Promise<ProviderConfigRecord | null>;
  updateProvider(provider: string, patch: Partial<ProviderConfigRecord>): Promise<ProviderConfigRecord | null>;
  createImportLog(log: Omit<GameImportLogRecord, 'id'>): Promise<GameImportLogRecord>;
  updateImportLog(id: string, patch: Partial<GameImportLogRecord>): Promise<GameImportLogRecord | null>;
  listImportLogs(limit?: number): Promise<GameImportLogRecord[]>;

  // Analytics
  recordAnalyticsEvent(
    gameId: string,
    categoryId: string | null,
    eventType: 'page_view' | 'play_click' | 'game_launch'
  ): Promise<void>;
  getAnalyticsSummary(): Promise<AnalyticsSummary>;

  // Audit logs & server settings
  addAuditLog(entry: Omit<AdminAuditLogRecord, 'id' | 'created_at'>): Promise<void>;
  listAuditLogs(limit?: number): Promise<AdminAuditLogRecord[]>;
  getSetting<T = unknown>(key: string): Promise<T | null>;
  setSetting(key: string, value: unknown): Promise<void>;

  // Stats
  getOverviewCounts(): Promise<{
    totalGames: number;
    approvedGames: number;
    pendingGames: number;
    disabledGames: number;
    featuredGames: number;
    pendingSubmissions: number;
    activeProviders: number;
    recentImportFailures: number;
  }>;

  // Remote HTML5 Game Storage: Versions & Uploads (Supabase Storage)
  listGameVersions(gameId: string): Promise<GameVersionRecord[]>;
  getGameVersionById(versionId: string): Promise<GameVersionRecord | null>;
  createGameVersion(
    version: Omit<GameVersionRecord, 'id' | 'created_at' | 'playback_url'> & { id?: string }
  ): Promise<GameVersionRecord>;
  deleteGameVersion(gameId: string, versionId: string): Promise<boolean>;
  createUploadJob(
    job: Omit<UploadJobRecord, 'id' | 'created_at' | 'completed_at' | 'game_title'>
  ): Promise<UploadJobRecord>;
  updateUploadJob(id: string, patch: Partial<UploadJobRecord>): Promise<UploadJobRecord | null>;
  getUploadJob(id: string): Promise<UploadJobRecord | null>;
  listUploadJobs(limit?: number): Promise<UploadJobRecord[]>;
  getStorageOverview(): Promise<StorageOverview>;
}

// =============================================================================
// 1. LOCAL PREVIEW STORE (Used when SUPABASE_URL / SERVICE_ROLE_KEY are unset)
// =============================================================================
class LocalPreviewStore implements DataStore {
  mode = 'local_preview' as const;
  private categories: CategoryRecord[] = SEED_CATEGORIES.map((c) => ({ ...c }));
  private games: GameRecord[] = SEED_GAMES.map((g) => ({ ...g, tags: [...g.tags], platforms: { ...g.platforms } }));
  private submissions: GameSubmissionRecord[] = [];
  private importLogs: GameImportLogRecord[] = [];
  private providers: ProviderConfigRecord[] = SEED_PROVIDERS.map((p) => ({ ...p, config: { ...p.config } }));
  private analyticsDaily: Map<string, AnalyticsDailyRecord> = new Map();
  private auditLogs: AdminAuditLogRecord[] = [];
  private settings: Map<string, unknown> = new Map();
  private gameVersions: GameVersionRecord[] = [];
  private uploadJobs: UploadJobRecord[] = [];

  private enrichGame(g: GameRecord): GameRecord {
    const category = this.categories.find((c) => c.id === g.category_id) || null;
    return { ...g, category, tags: [...g.tags], platforms: { ...g.platforms } };
  }

  private getCategoryCounts(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const g of this.games) {
      if (g.is_approved && g.is_active && g.is_available && g.category_id) {
        counts.set(g.category_id, (counts.get(g.category_id) || 0) + 1);
      }
    }
    return counts;
  }

  async listCategories(includeCounts = true): Promise<CategoryRecord[]> {
    const counts = includeCounts ? this.getCategoryCounts() : new Map<string, number>();
    return this.categories
      .filter((c) => c.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((c) => ({ ...c, game_count: counts.get(c.id) || 0 }));
  }

  async getCategoryBySlug(slug: string): Promise<CategoryRecord | null> {
    const found = this.categories.find((c) => c.slug === slug);
    return found ? { ...found } : null;
  }

  async getCategoryById(id: string): Promise<CategoryRecord | null> {
    const found = this.categories.find((c) => c.id === id);
    return found ? { ...found } : null;
  }

  async queryGames(options: GameQueryOptions): Promise<PaginatedResult<GameRecord>> {
    const page = Math.max(1, Number(options.page || 1));
    const limit = Math.min(48, Math.max(1, Number(options.limit || 12)));
    const q = (options.q || '').trim().toLowerCase();
    const categorySlug = (options.category || '').trim().toLowerCase();
    const tag = (options.tag || '').trim().toLowerCase();
    const provider = (options.provider || '').trim().toLowerCase();

    let list = this.games.map((g) => this.enrichGame(g));

    if (!options.includeUnapproved) {
      list = list.filter((g) => g.is_approved && g.is_active && g.is_available);
    } else if (options.statusFilter && options.statusFilter !== 'all') {
      if (options.statusFilter === 'approved') list = list.filter((g) => g.is_approved && g.is_active);
      if (options.statusFilter === 'pending') list = list.filter((g) => !g.is_approved);
      if (options.statusFilter === 'disabled') list = list.filter((g) => !g.is_active || !g.is_available);
      if (options.statusFilter === 'featured') list = list.filter((g) => g.is_featured);
    }

    if (options.featured) {
      list = list.filter((g) => g.is_featured);
    }

    if (categorySlug && categorySlug !== 'all') {
      list = list.filter((g) => g.category?.slug === categorySlug);
    }

    if (tag) {
      list = list.filter((g) => g.tags.some((t) => t.toLowerCase() === tag));
    }

    if (provider && provider !== 'all') {
      list = list.filter((g) => g.provider.toLowerCase() === provider);
    }

    if (q) {
      list = list.filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          g.description.toLowerCase().includes(q) ||
          g.developer_name.toLowerCase().includes(q) ||
          g.category?.name.toLowerCase().includes(q) ||
          g.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    const sort = options.sort || 'recent';
    list.sort((a, b) => {
      if (sort === 'alpha') return a.title.localeCompare(b.title);
      if (sort === 'popular') {
        const scoreA = a.game_launches * 3 + a.play_clicks * 2 + a.page_views;
        const scoreB = b.game_launches * 3 + b.play_clicks * 2 + b.page_views;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return b.created_at.localeCompare(a.created_at);
      }
      if (sort === 'featured') {
        if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
        return b.created_at.localeCompare(a.created_at);
      }
      return b.created_at.localeCompare(a.created_at);
    });

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    return {
      items: list.slice(start, start + limit),
      total,
      page: safePage,
      limit,
      totalPages,
    };
  }

  async getGameBySlug(slug: string, includeUnapproved = false): Promise<GameRecord | null> {
    const found = this.games.find((g) => g.slug === slug);
    if (!found) return null;
    if (!includeUnapproved && (!found.is_approved || !found.is_active || !found.is_available)) return null;
    return this.enrichGame(found);
  }

  async getGameById(id: string): Promise<GameRecord | null> {
    const found = this.games.find((g) => g.id === id);
    return found ? this.enrichGame(found) : null;
  }

  async getRelatedGames(game: GameRecord, limit = 4): Promise<GameRecord[]> {
    const candidates = this.games
      .filter((g) => g.id !== game.id && g.is_approved && g.is_active && g.is_available)
      .map((g) => {
        let score = 0;
        if (g.category_id && g.category_id === game.category_id) score += 5;
        for (const tag of g.tags) {
          if (game.tags.includes(tag)) score += 2;
        }
        return { game: g, score };
      })
      .sort((a, b) => b.score - a.score || b.game.created_at.localeCompare(a.game.created_at));
    return candidates.slice(0, limit).map((c) => this.enrichGame(c.game));
  }

  async upsertGameByProvider(
    payload: Omit<
      GameRecord,
      'id' | 'category' | 'page_views' | 'play_clicks' | 'game_launches' | 'created_at' | 'updated_at'
    >
  ): Promise<UpsertGameResult> {
    const existingIdx = this.games.findIndex(
      (g) => g.provider === payload.provider && g.provider_game_id === payload.provider_game_id
    );
    const now = new Date().toISOString();

    if (existingIdx >= 0) {
      const existing = this.games[existingIdx];
      const changed =
        existing.title !== payload.title ||
        existing.description !== payload.description ||
        existing.thumbnail_url !== payload.thumbnail_url ||
        existing.embed_url !== payload.embed_url ||
        existing.category_id !== payload.category_id ||
        existing.developer_name !== payload.developer_name ||
        existing.is_available !== payload.is_available;

      const updated: GameRecord = {
        ...existing,
        title: payload.title,
        description: payload.description,
        controls: payload.controls || existing.controls,
        thumbnail_url: payload.thumbnail_url || existing.thumbnail_url,
        embed_url: payload.embed_url,
        category_id: payload.category_id ?? existing.category_id,
        tags: payload.tags.length > 0 ? payload.tags : existing.tags,
        developer_name: payload.developer_name,
        distribution_permission: payload.distribution_permission,
        platforms: payload.platforms,
        source_url: payload.source_url ?? existing.source_url,
        is_available: payload.is_available,
        last_checked_at: now,
        updated_at: changed ? now : existing.updated_at,
      };
      this.games[existingIdx] = updated;
      return { game: this.enrichGame(updated), action: changed ? 'updated' : 'unchanged' };
    }

    // Ensure unique slug
    let slug = payload.slug;
    let suffix = 2;
    while (this.games.some((g) => g.slug === slug)) {
      slug = `${payload.slug}-${suffix++}`;
    }

    const created: GameRecord = {
      ...payload,
      slug,
      id: `gm-${crypto.randomUUID().slice(0, 8)}`,
      page_views: 0,
      play_clicks: 0,
      game_launches: 0,
      created_at: now,
      updated_at: now,
      last_checked_at: now,
    };
    this.games.unshift(created);
    return { game: this.enrichGame(created), action: 'added' };
  }

  async updateGame(id: string, patch: Partial<GameRecord>): Promise<GameRecord | null> {
    const idx = this.games.findIndex((g) => g.id === id);
    if (idx < 0) return null;
    const current = this.games[idx];
    const updated: GameRecord = {
      ...current,
      ...patch,
      id: current.id,
      provider: current.provider,
      provider_game_id: current.provider_game_id,
      updated_at: new Date().toISOString(),
    };
    this.games[idx] = updated;
    return this.enrichGame(updated);
  }

  async deleteGame(id: string): Promise<boolean> {
    const before = this.games.length;
    this.games = this.games.filter((g) => g.id !== id);
    return this.games.length < before;
  }

  async markMissingProviderGamesUnavailable(
    provider: string,
    seenProviderGameIds: Set<string>
  ): Promise<number> {
    let count = 0;
    const now = new Date().toISOString();
    for (const g of this.games) {
      if (g.provider === provider && !seenProviderGameIds.has(g.provider_game_id) && g.is_available) {
        g.is_available = false;
        g.last_checked_at = now;
        g.updated_at = now;
        count++;
      }
    }
    return count;
  }

  async createSubmission(
    sub: Omit<
      GameSubmissionRecord,
      'id' | 'tracking_code' | 'status' | 'review_notes' | 'published_game_id' | 'submitted_at' | 'reviewed_at'
    >
  ): Promise<GameSubmissionRecord> {
    const code = `VP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const cat = this.categories.find((c) => c.id === sub.category_id);
    const created: GameSubmissionRecord = {
      ...sub,
      id: `sub-${crypto.randomUUID().slice(0, 8)}`,
      tracking_code: code,
      category_name: cat?.name,
      status: 'pending',
      review_notes: null,
      published_game_id: null,
      submitted_at: new Date().toISOString(),
      reviewed_at: null,
    };
    this.submissions.unshift(created);
    return { ...created };
  }

  async listSubmissions(status?: string): Promise<GameSubmissionRecord[]> {
    const list = status && status !== 'all' ? this.submissions.filter((s) => s.status === status) : this.submissions;
    return list.map((s) => ({ ...s }));
  }

  async getSubmissionById(id: string): Promise<GameSubmissionRecord | null> {
    const found = this.submissions.find((s) => s.id === id);
    return found ? { ...found } : null;
  }

  async getSubmissionByTrackingCode(code: string): Promise<GameSubmissionRecord | null> {
    const normalized = code.trim().toUpperCase();
    const found = this.submissions.find((s) => s.tracking_code.toUpperCase() === normalized);
    return found ? { ...found } : null;
  }

  async updateSubmission(
    id: string,
    patch: Partial<GameSubmissionRecord>
  ): Promise<GameSubmissionRecord | null> {
    const idx = this.submissions.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    this.submissions[idx] = { ...this.submissions[idx], ...patch, id };
    return { ...this.submissions[idx] };
  }

  async listProviders(): Promise<ProviderConfigRecord[]> {
    return this.providers.map((p) => {
      const game_count = this.games.filter((g) => g.provider === p.provider).length;
      return {
        ...p,
        config: { ...p.config },
        game_count,
        credentials_configured: true,
      };
    });
  }

  async getProvider(provider: string): Promise<ProviderConfigRecord | null> {
    const found = this.providers.find((p) => p.provider === provider);
    if (!found) return null;
    return {
      ...found,
      config: { ...found.config },
      game_count: this.games.filter((g) => g.provider === provider).length,
    };
  }

  async updateProvider(
    provider: string,
    patch: Partial<ProviderConfigRecord>
  ): Promise<ProviderConfigRecord | null> {
    const idx = this.providers.findIndex((p) => p.provider === provider);
    if (idx < 0) return null;
    this.providers[idx] = {
      ...this.providers[idx],
      ...patch,
      provider,
      updated_at: new Date().toISOString(),
    };
    return { ...this.providers[idx] };
  }

  async createImportLog(log: Omit<GameImportLogRecord, 'id'>): Promise<GameImportLogRecord> {
    const created: GameImportLogRecord = {
      ...log,
      id: `imp-${crypto.randomUUID().slice(0, 8)}`,
    };
    this.importLogs.unshift(created);
    return { ...created };
  }

  async updateImportLog(
    id: string,
    patch: Partial<GameImportLogRecord>
  ): Promise<GameImportLogRecord | null> {
    const idx = this.importLogs.findIndex((l) => l.id === id);
    if (idx < 0) return null;
    this.importLogs[idx] = { ...this.importLogs[idx], ...patch, id };
    return { ...this.importLogs[idx] };
  }

  async listImportLogs(limit = 30): Promise<GameImportLogRecord[]> {
    return this.importLogs.slice(0, limit).map((l) => ({ ...l, errors: [...l.errors] }));
  }

  async recordAnalyticsEvent(
    gameId: string,
    categoryId: string | null,
    eventType: 'page_view' | 'play_click' | 'game_launch'
  ): Promise<void> {
    const game = this.games.find((g) => g.id === gameId);
    if (!game) return;
    if (eventType === 'page_view') game.page_views++;
    if (eventType === 'play_click') game.play_clicks++;
    if (eventType === 'game_launch') game.game_launches++;

    const key = `${gameId}:${todayKey()}`;
    const existing = this.analyticsDaily.get(key) || {
      game_id: gameId,
      category_id: categoryId,
      event_date: todayKey(),
      page_views: 0,
      play_clicks: 0,
      game_launches: 0,
    };
    if (eventType === 'page_view') existing.page_views++;
    if (eventType === 'play_click') existing.play_clicks++;
    if (eventType === 'game_launch') existing.game_launches++;
    this.analyticsDaily.set(key, existing);
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    let totalViews = 0;
    let totalPlayClicks = 0;
    let totalLaunches = 0;

    const catStats = new Map<string, { views: number; clicks: number; launches: number; count: number }>();
    for (const c of this.categories) {
      catStats.set(c.id, { views: 0, clicks: 0, launches: 0, count: 0 });
    }

    for (const g of this.games) {
      totalViews += g.page_views;
      totalPlayClicks += g.play_clicks;
      totalLaunches += g.game_launches;
      if (g.category_id && catStats.has(g.category_id)) {
        const entry = catStats.get(g.category_id)!;
        entry.views += g.page_views;
        entry.clicks += g.play_clicks;
        entry.launches += g.game_launches;
        if (g.is_approved && g.is_active && g.is_available) entry.count++;
      }
    }

    const topGames = [...this.games]
      .sort(
        (a, b) =>
          b.game_launches * 3 + b.play_clicks * 2 + b.page_views - (a.game_launches * 3 + a.play_clicks * 2 + a.page_views)
      )
      .slice(0, 8)
      .map((g) => ({
        id: g.id,
        title: g.title,
        slug: g.slug,
        categoryName: this.categories.find((c) => c.id === g.category_id)?.name || 'Uncategorized',
        page_views: g.page_views,
        play_clicks: g.play_clicks,
        game_launches: g.game_launches,
      }));

    const topCategories = this.categories
      .map((c) => {
        const stats = catStats.get(c.id) || { views: 0, clicks: 0, launches: 0, count: 0 };
        return {
          id: c.id,
          name: c.name,
          slug: c.slug,
          page_views: stats.views,
          play_clicks: stats.clicks,
          game_launches: stats.launches,
          game_count: stats.count,
        };
      })
      .sort((a, b) => b.page_views + b.game_launches - (a.page_views + a.game_launches) || b.game_count - a.game_count);

    const byDate = new Map<string, { page_views: number; play_clicks: number; game_launches: number }>();
    for (const row of this.analyticsDaily.values()) {
      const current = byDate.get(row.event_date) || { page_views: 0, play_clicks: 0, game_launches: 0 };
      current.page_views += row.page_views;
      current.play_clicks += row.play_clicks;
      current.game_launches += row.game_launches;
      byDate.set(row.event_date, current);
    }

    const dailySeries = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, stats]) => ({ date, ...stats }));

    return {
      totalViews,
      totalPlayClicks,
      totalLaunches,
      topGames,
      topCategories,
      dailySeries,
    };
  }

  async addAuditLog(entry: Omit<AdminAuditLogRecord, 'id' | 'created_at'>): Promise<void> {
    this.auditLogs.unshift({
      ...entry,
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      created_at: new Date().toISOString(),
    });
    if (this.auditLogs.length > 200) {
      this.auditLogs.length = 200;
    }
  }

  async listAuditLogs(limit = 50): Promise<AdminAuditLogRecord[]> {
    return this.auditLogs.slice(0, limit).map((a) => ({ ...a, details: { ...a.details } }));
  }

  async getSetting<T = unknown>(key: string): Promise<T | null> {
    return this.settings.has(key) ? (this.settings.get(key) as T) : null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    this.settings.set(key, value);
  }

  async getOverviewCounts() {
    return {
      totalGames: this.games.length,
      approvedGames: this.games.filter((g) => g.is_approved && g.is_active && g.is_available).length,
      pendingGames: this.games.filter((g) => !g.is_approved).length,
      disabledGames: this.games.filter((g) => !g.is_active || !g.is_available).length,
      featuredGames: this.games.filter((g) => g.is_featured && g.is_approved && g.is_active).length,
      pendingSubmissions: this.submissions.filter((s) => s.status === 'pending').length,
      activeProviders: this.providers.filter((p) => p.is_enabled).length,
      recentImportFailures: this.importLogs.filter((l) => l.status === 'failed').length,
    };
  }

  async listGameVersions(gameId: string): Promise<GameVersionRecord[]> {
    return this.gameVersions
      .filter((v) => v.game_id === gameId)
      .sort((a, b) => b.version_number - a.version_number)
      .map((v) => ({
        ...v,
        playback_url: buildGameHostUrl(v.game_id, v.id, v.entry_file),
      }));
  }

  async getGameVersionById(versionId: string): Promise<GameVersionRecord | null> {
    const found = this.gameVersions.find((v) => v.id === versionId);
    return found
      ? { ...found, playback_url: buildGameHostUrl(found.game_id, found.id, found.entry_file) }
      : null;
  }

  async createGameVersion(
    version: Omit<GameVersionRecord, 'id' | 'created_at' | 'playback_url'> & { id?: string }
  ): Promise<GameVersionRecord> {
    const created: GameVersionRecord = {
      ...version,
      id: version.id || crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    this.gameVersions.unshift(created);
    return {
      ...created,
      playback_url: buildGameHostUrl(created.game_id, created.id, created.entry_file),
    };
  }

  async deleteGameVersion(gameId: string, versionId: string): Promise<boolean> {
    const before = this.gameVersions.length;
    this.gameVersions = this.gameVersions.filter(
      (v) => !(v.game_id === gameId && v.id === versionId)
    );
    return this.gameVersions.length < before;
  }

  async createUploadJob(
    job: Omit<UploadJobRecord, 'id' | 'created_at' | 'completed_at' | 'game_title'>
  ): Promise<UploadJobRecord> {
    const game = job.game_id ? this.games.find((g) => g.id === job.game_id) : null;
    const created: UploadJobRecord = {
      ...job,
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      game_title: game?.title,
      created_at: new Date().toISOString(),
      completed_at: null,
    };
    this.uploadJobs.unshift(created);
    return { ...created };
  }

  async updateUploadJob(id: string, patch: Partial<UploadJobRecord>): Promise<UploadJobRecord | null> {
    const idx = this.uploadJobs.findIndex((j) => j.id === id);
    if (idx < 0) return null;
    this.uploadJobs[idx] = { ...this.uploadJobs[idx], ...patch, id };
    const game = this.uploadJobs[idx].game_id
      ? this.games.find((g) => g.id === this.uploadJobs[idx].game_id)
      : null;
    return { ...this.uploadJobs[idx], game_title: game?.title || this.uploadJobs[idx].game_title };
  }

  async getUploadJob(id: string): Promise<UploadJobRecord | null> {
    const found = this.uploadJobs.find((j) => j.id === id);
    if (!found) return null;
    const game = found.game_id ? this.games.find((g) => g.id === found.game_id) : null;
    return { ...found, game_title: game?.title || found.game_title };
  }

  async listUploadJobs(limit = 40): Promise<UploadJobRecord[]> {
    return this.uploadJobs.slice(0, limit).map((j) => {
      const game = j.game_id ? this.games.find((g) => g.id === j.game_id) : null;
      return { ...j, game_title: game?.title || j.game_title };
    });
  }

  async getStorageOverview(): Promise<StorageOverview> {
    const hostedGames = this.games.filter((g) => Boolean(g.storage_prefix) || g.provider === 'supabase_hosted');
    const totalStoredFiles = this.gameVersions.reduce((acc, v) => acc + v.total_files, 0);
    const totalStorageBytes = this.gameVersions.reduce((acc, v) => acc + v.extracted_size, 0);
    return {
      supabaseConfigured: isSupabaseStorageConfigured(),
      bucketName: appConfig.supabaseGamesBucket,
      gamesHostOrigin: appConfig.gamesHostOrigin || '/game-host',
      totalHostedGames: hostedGames.length,
      totalStoredFiles,
      totalStorageBytes,
      totalVersions: this.gameVersions.length,
      failedUploads: this.uploadJobs.filter((j) => j.status === 'failed').length,
      activeJobs: this.uploadJobs.filter((j) =>
        ['queued', 'validating', 'extracting', 'uploading'].includes(j.status)
      ).length,
      limits: {
        maxZipBytes: appConfig.uploadMaxZipBytes,
        maxExtractedBytes: appConfig.uploadMaxExtractedBytes,
        maxFiles: appConfig.uploadMaxFiles,
        maxConcurrency: appConfig.uploadMaxConcurrency,
      },
    };
  }
}

// =============================================================================
// 2. SUPABASE REPOSITORY (Real @supabase/supabase-js — Server-side ONLY)
// =============================================================================
class SupabaseStore implements DataStore {
  mode = 'supabase' as const;
  private client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  private async getAnalyticsTotalsMap(gameIds: string[]): Promise<Map<string, { views: number; clicks: number; launches: number }>> {
    const map = new Map<string, { views: number; clicks: number; launches: number }>();
    if (gameIds.length === 0) return map;
    const { data } = await this.client
      .from('game_analytics_daily')
      .select('game_id, page_views, play_clicks, game_launches')
      .in('game_id', gameIds);
    for (const row of data || []) {
      const cur = map.get(row.game_id) || { views: 0, clicks: 0, launches: 0 };
      cur.views += Number(row.page_views || 0);
      cur.clicks += Number(row.play_clicks || 0);
      cur.launches += Number(row.game_launches || 0);
      map.set(row.game_id, cur);
    }
    return map;
  }

  private async hydrateGames(rows: Record<string, unknown>[]): Promise<GameRecord[]> {
    if (rows.length === 0) return [];
    const gameIds = rows.map((r) => String(r.id));
    const [{ data: tagRows }, totalsMap] = await Promise.all([
      this.client.from('game_tags').select('game_id, tag').in('game_id', gameIds),
      this.getAnalyticsTotalsMap(gameIds),
    ]);

    const tagsByGame = new Map<string, string[]>();
    for (const t of tagRows || []) {
      const arr = tagsByGame.get(t.game_id) || [];
      arr.push(t.tag);
      tagsByGame.set(t.game_id, arr);
    }

    return rows.map((r) => {
      const id = String(r.id);
      const totals = totalsMap.get(id) || { views: 0, clicks: 0, launches: 0 };
      return {
        id,
        provider_id: String(r.provider_id || r.provider),
        provider_game_id: String(r.provider_game_id),
        title: String(r.title),
        slug: String(r.slug),
        description: String(r.description || ''),
        controls: String(r.controls || ''),
        thumbnail_url: String(r.thumbnail_url || ''),
        embed_url: String(r.embed_url),
        category_id: (r.category_id as string) || null,
        category: (r.category as CategoryRecord) || null,
        tags: tagsByGame.get(id) || [],
        provider: String(r.provider),
        developer_name: String(r.developer_name || 'Independent Studio'),
        distribution_permission: r.distribution_permission as GameRecord['distribution_permission'],
        platforms: (r.platforms as GameRecord['platforms']) || { desktop: true, mobile: true },
        allow_fullscreen: Boolean(r.allow_fullscreen ?? true),
        sandbox_policy: String(r.sandbox_policy || 'allow-scripts'),
        is_approved: Boolean(r.is_approved),
        is_active: Boolean(r.is_active),
        is_featured: Boolean(r.is_featured),
        is_available: Boolean(r.is_available ?? true),
        status: (r.status as GameRecord['status']) || (r.is_approved ? 'approved' : 'pending'),
        storage_prefix: (r.storage_prefix as string) || null,
        entry_file: (r.entry_file as string) || 'index.html',
        current_version_id: (r.current_version_id as string) || null,
        current_version: Number(r.current_version || 0),
        source_url: (r.source_url as string) || null,
        page_views: totals.views,
        play_clicks: totals.clicks,
        game_launches: totals.launches,
        created_at: String(r.created_at),
        updated_at: String(r.updated_at),
        last_checked_at: String(r.last_checked_at || r.updated_at),
      };
    });
  }

  async listCategories(includeCounts = true): Promise<CategoryRecord[]> {
    const { data, error } = await this.client
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) throw new Error('Failed to load categories', { cause: error });
    const cats = (data || []) as CategoryRecord[];
    if (!includeCounts) return cats;

    const { data: gameRows } = await this.client
      .from('games')
      .select('category_id')
      .eq('is_approved', true)
      .eq('is_active', true)
      .eq('is_available', true);
    const counts = new Map<string, number>();
    for (const g of gameRows || []) {
      if (g.category_id) counts.set(g.category_id, (counts.get(g.category_id) || 0) + 1);
    }
    return cats.map((c) => ({ ...c, game_count: counts.get(c.id) || 0 }));
  }

  async getCategoryBySlug(slug: string): Promise<CategoryRecord | null> {
    const { data } = await this.client.from('categories').select('*').eq('slug', slug).maybeSingle();
    return (data as CategoryRecord) || null;
  }

  async getCategoryById(id: string): Promise<CategoryRecord | null> {
    const { data } = await this.client.from('categories').select('*').eq('id', id).maybeSingle();
    return (data as CategoryRecord) || null;
  }

  async queryGames(options: GameQueryOptions): Promise<PaginatedResult<GameRecord>> {
    const page = Math.max(1, Number(options.page || 1));
    const limit = Math.min(48, Math.max(1, Number(options.limit || 12)));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = this.client
      .from('games')
      .select('*, category:categories(*)', { count: 'exact' });

    if (!options.includeUnapproved) {
      query = query.eq('is_approved', true).eq('is_active', true).eq('is_available', true);
    } else if (options.statusFilter && options.statusFilter !== 'all') {
      if (options.statusFilter === 'approved') query = query.eq('is_approved', true).eq('is_active', true);
      if (options.statusFilter === 'pending') query = query.eq('is_approved', false);
      if (options.statusFilter === 'disabled') query = query.or('is_active.eq.false,is_available.eq.false');
      if (options.statusFilter === 'featured') query = query.eq('is_featured', true);
    }

    if (options.featured) query = query.eq('is_featured', true);
    if (options.provider && options.provider !== 'all') query = query.eq('provider', options.provider);

    if (options.category && options.category !== 'all') {
      const cat = await this.getCategoryBySlug(options.category);
      if (!cat) return { items: [], total: 0, page, limit, totalPages: 1 };
      query = query.eq('category_id', cat.id);
    }

    if (options.tag) {
      const { data: tagged } = await this.client
        .from('game_tags')
        .select('game_id')
        .ilike('tag', options.tag.trim());
      const ids = (tagged || []).map((t) => t.game_id);
      if (ids.length === 0) return { items: [], total: 0, page, limit, totalPages: 1 };
      query = query.in('id', ids);
    }

    if (options.q && options.q.trim()) {
      const safeQ = options.q.trim().replace(/[,()]/g, ' ').slice(0, 80);
      query = query.or(`title.ilike.%${safeQ}%,description.ilike.%${safeQ}%,developer_name.ilike.%${safeQ}%`);
    }

    const sort = options.sort || 'recent';
    if (sort === 'alpha') {
      query = query.order('title', { ascending: true });
    } else if (sort === 'featured') {
      query = query.order('is_featured', { ascending: false }).order('created_at', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    const { data, count, error } = await query.range(from, to);
    if (error) throw new Error('Failed to query games', { cause: error });
    let items = await this.hydrateGames((data || []) as Record<string, unknown>[]);

    if (sort === 'popular') {
      items = items.sort(
        (a, b) =>
          b.game_launches * 3 + b.play_clicks * 2 + b.page_views - (a.game_launches * 3 + a.play_clicks * 2 + a.page_views)
      );
    }

    const total = count || 0;
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getGameBySlug(slug: string, includeUnapproved = false): Promise<GameRecord | null> {
    let query = this.client.from('games').select('*, category:categories(*)').eq('slug', slug);
    if (!includeUnapproved) {
      query = query.eq('is_approved', true).eq('is_active', true).eq('is_available', true);
    }
    const { data, error } = await query.maybeSingle();
    if (error) throw new Error('Failed to load game', { cause: error });
    if (!data) return null;
    const hydrated = await this.hydrateGames([data as Record<string, unknown>]);
    return hydrated[0] || null;
  }

  async getGameById(id: string): Promise<GameRecord | null> {
    const { data } = await this.client.from('games').select('*, category:categories(*)').eq('id', id).maybeSingle();
    if (!data) return null;
    const hydrated = await this.hydrateGames([data as Record<string, unknown>]);
    return hydrated[0] || null;
  }

  async getRelatedGames(game: GameRecord, limit = 4): Promise<GameRecord[]> {
    let query = this.client
      .from('games')
      .select('*, category:categories(*)')
      .eq('is_approved', true)
      .eq('is_active', true)
      .eq('is_available', true)
      .neq('id', game.id);
    if (game.category_id) query = query.eq('category_id', game.category_id);
    const { data } = await query.order('created_at', { ascending: false }).limit(limit);
    return this.hydrateGames((data || []) as Record<string, unknown>[]);
  }

  async upsertGameByProvider(
    payload: Omit<
      GameRecord,
      'id' | 'category' | 'page_views' | 'play_clicks' | 'game_launches' | 'created_at' | 'updated_at'
    >
  ): Promise<UpsertGameResult> {
    const { data: existing } = await this.client
      .from('games')
      .select('id, slug, title, description, thumbnail_url, embed_url, category_id, developer_name, is_available')
      .eq('provider', payload.provider)
      .eq('provider_game_id', payload.provider_game_id)
      .maybeSingle();

    const now = new Date().toISOString();

    if (existing) {
      const changed =
        existing.title !== payload.title ||
        existing.description !== payload.description ||
        existing.thumbnail_url !== payload.thumbnail_url ||
        existing.embed_url !== payload.embed_url ||
        existing.category_id !== payload.category_id ||
        existing.developer_name !== payload.developer_name ||
        existing.is_available !== payload.is_available;

      const { data: updated, error } = await this.client
        .from('games')
        .update({
          title: payload.title,
          description: payload.description,
          controls: payload.controls,
          thumbnail_url: payload.thumbnail_url || existing.thumbnail_url,
          embed_url: payload.embed_url,
          category_id: payload.category_id ?? existing.category_id,
          developer_name: payload.developer_name,
          distribution_permission: payload.distribution_permission,
          platforms: payload.platforms,
          source_url: payload.source_url,
          is_available: payload.is_available,
          last_checked_at: now,
        })
        .eq('id', existing.id)
        .select('*, category:categories(*)')
        .single();
      if (error) throw new Error(`Failed to update game record: ${error.message}`, { cause: error });
      await this.syncTags(existing.id, payload.tags);
      const [hydrated] = await this.hydrateGames([updated as Record<string, unknown>]);
      return { game: hydrated, action: changed ? 'updated' : 'unchanged' };
    }

    let slug = payload.slug;
    const { data: slugConflict } = await this.client.from('games').select('id').eq('slug', slug).maybeSingle();
    if (slugConflict) slug = `${payload.slug}-${crypto.randomBytes(2).toString('hex')}`;

    const baseRow = {
      provider_id: payload.provider_id,
      provider_game_id: payload.provider_game_id,
      title: payload.title,
      slug,
      description: payload.description,
      controls: payload.controls,
      thumbnail_url: payload.thumbnail_url,
      embed_url: payload.embed_url,
      category_id: payload.category_id,
      provider: payload.provider,
      developer_name: payload.developer_name,
      distribution_permission: payload.distribution_permission,
      platforms: payload.platforms,
      allow_fullscreen: payload.allow_fullscreen,
      sandbox_policy: payload.sandbox_policy,
      is_approved: payload.is_approved,
      is_active: payload.is_active,
      is_featured: payload.is_featured,
      is_available: payload.is_available,
      source_url: payload.source_url,
      last_checked_at: now,
    };

    let { data: inserted, error } = await this.client
      .from('games')
      .insert({
        ...baseRow,
        status: payload.status || (payload.is_approved ? 'approved' : 'pending'),
        storage_prefix: payload.storage_prefix ?? null,
        entry_file: payload.entry_file || 'index.html',
        current_version_id: payload.current_version_id ?? null,
      })
      .select('*, category:categories(*)')
      .single();

    // Compatibility fallback if 20261222_supabase_storage_games.sql has not been run yet
    if (
      error &&
      (error.code === 'PGRST204' ||
        /status|storage_prefix|entry_file|current_version_id/i.test(error.message))
    ) {
      const retry = await this.client
        .from('games')
        .insert(baseRow)
        .select('*, category:categories(*)')
        .single();
      inserted = retry.data;
      error = retry.error;
    }

    if (error || !inserted) {
      throw new Error(`Failed to insert game record: ${error?.message || 'Unknown database error'}`, {
        cause: error,
      });
    }
    await this.syncTags(inserted.id, payload.tags);
    const [hydrated] = await this.hydrateGames([inserted as Record<string, unknown>]);
    return { game: hydrated, action: 'added' };
  }

  private async syncTags(gameId: string, tags: string[]): Promise<void> {
    if (!tags || tags.length === 0) return;
    await this.client.from('game_tags').delete().eq('game_id', gameId);
    await this.client.from('game_tags').insert(tags.map((tag) => ({ game_id: gameId, tag })));
  }

  async updateGame(id: string, patch: Partial<GameRecord>): Promise<GameRecord | null> {
    const dbPatch: Record<string, unknown> = {};
    const fields = [
      'title',
      'description',
      'controls',
      'thumbnail_url',
      'embed_url',
      'category_id',
      'developer_name',
      'distribution_permission',
      'allow_fullscreen',
      'sandbox_policy',
      'is_approved',
      'is_active',
      'is_featured',
      'is_available',
      'status',
      'storage_prefix',
      'entry_file',
      'current_version_id',
    ] as const;
    for (const f of fields) {
      if (f in patch) dbPatch[f] = patch[f];
    }
    const { data, error } = await this.client
      .from('games')
      .update(dbPatch)
      .eq('id', id)
      .select('*, category:categories(*)')
      .maybeSingle();
    if (error) throw new Error('Failed to update game', { cause: error });
    if (!data) return null;
    if (patch.tags) await this.syncTags(id, patch.tags);
    const [hydrated] = await this.hydrateGames([data as Record<string, unknown>]);
    return hydrated;
  }

  async deleteGame(id: string): Promise<boolean> {
    const { error } = await this.client.from('games').delete().eq('id', id);
    return !error;
  }

  async markMissingProviderGamesUnavailable(
    provider: string,
    seenProviderGameIds: Set<string>
  ): Promise<number> {
    const { data: rows } = await this.client
      .from('games')
      .select('id, provider_game_id')
      .eq('provider', provider)
      .eq('is_available', true);
    const missingIds = (rows || [])
      .filter((r) => !seenProviderGameIds.has(r.provider_game_id))
      .map((r) => r.id);
    if (missingIds.length === 0) return 0;
    await this.client
      .from('games')
      .update({ is_available: false, last_checked_at: new Date().toISOString() })
      .in('id', missingIds);
    return missingIds.length;
  }

  async createSubmission(
    sub: Omit<
      GameSubmissionRecord,
      'id' | 'tracking_code' | 'status' | 'review_notes' | 'published_game_id' | 'submitted_at' | 'reviewed_at'
    >
  ): Promise<GameSubmissionRecord> {
    const { data, error } = await this.client.from('game_submissions').insert(sub).select('*').single();
    if (error) throw new Error('Failed to create submission', { cause: error });
    return data as GameSubmissionRecord;
  }

  async listSubmissions(status?: string): Promise<GameSubmissionRecord[]> {
    let query = this.client.from('game_submissions').select('*').order('submitted_at', { ascending: false });
    if (status && status !== 'all') query = query.eq('status', status);
    const { data } = await query;
    return (data || []) as GameSubmissionRecord[];
  }

  async getSubmissionById(id: string): Promise<GameSubmissionRecord | null> {
    const { data } = await this.client.from('game_submissions').select('*').eq('id', id).maybeSingle();
    return (data as GameSubmissionRecord) || null;
  }

  async getSubmissionByTrackingCode(code: string): Promise<GameSubmissionRecord | null> {
    const { data } = await this.client
      .from('game_submissions')
      .select('*')
      .eq('tracking_code', code.trim().toUpperCase())
      .maybeSingle();
    return (data as GameSubmissionRecord) || null;
  }

  async updateSubmission(
    id: string,
    patch: Partial<GameSubmissionRecord>
  ): Promise<GameSubmissionRecord | null> {
    const { data } = await this.client.from('game_submissions').update(patch).eq('id', id).select('*').maybeSingle();
    return (data as GameSubmissionRecord) || null;
  }

  async listProviders(): Promise<ProviderConfigRecord[]> {
    const { data } = await this.client.from('provider_configs').select('*').order('provider');
    let providers = (data || []) as ProviderConfigRecord[];

    // Ensure built-in GamePix provider row exists on existing databases without requiring a manual SQL re-run
    if (!providers.some((p) => p.provider === 'gamepix')) {
      const gamePixRow = {
        provider: 'gamepix',
        display_name: 'GamePix Catalog Feed',
        is_enabled: true,
        auto_approve: false,
        sync_interval_minutes: 360,
        config: {
          feedUrl: appConfig.gamePixFeedUrl,
          pageSize: 24,
        },
        updated_at: new Date().toISOString(),
      };
      const { data: inserted } = await this.client
        .from('provider_configs')
        .upsert(gamePixRow, { onConflict: 'provider', ignoreDuplicates: true })
        .select('*');
      if (inserted && inserted.length > 0) {
        providers = [...providers, inserted[0] as ProviderConfigRecord];
      } else {
        providers = [
          ...providers,
          {
            ...gamePixRow,
            last_synced_at: null,
            last_status: 'idle',
            last_error: null,
          },
        ];
      }
    }

    const { data: countsData } = await this.client.from('games').select('provider');
    const counts = new Map<string, number>();
    for (const row of countsData || []) {
      counts.set(row.provider, (counts.get(row.provider) || 0) + 1);
    }
    return providers
      .filter((p) => p.provider !== 'playkovo' && p.provider !== 'famobi')
      .map((p) => ({
        ...p,
        game_count: counts.get(p.provider) || 0,
        credentials_configured: true,
        endpoint_summary:
          p.endpoint_summary ||
          (p.provider === 'gamepix'
            ? `GET ${appConfig.gamePixFeedUrl}`
            : p.provider === 'gamearter'
            ? `GET ${appConfig.gameArterBaseUrl}/games`
            : 'Public submission portal (/submit)'),
        permission_basis:
          p.permission_basis ||
          (p.provider === 'gamepix'
            ? 'Official publisher JSON feed (iframe embed)'
            : p.provider === 'gamearter'
            ? 'Open publisher distribution API (iframe embed)'
            : 'Verified developer permission grant'),
      }));
  }

  async getProvider(provider: string): Promise<ProviderConfigRecord | null> {
    const { data } = await this.client.from('provider_configs').select('*').eq('provider', provider).maybeSingle();
    return (data as ProviderConfigRecord) || null;
  }

  async updateProvider(
    provider: string,
    patch: Partial<ProviderConfigRecord>
  ): Promise<ProviderConfigRecord | null> {
    const { data } = await this.client
      .from('provider_configs')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('provider', provider)
      .select('*')
      .maybeSingle();
    return (data as ProviderConfigRecord) || null;
  }

  async createImportLog(log: Omit<GameImportLogRecord, 'id'>): Promise<GameImportLogRecord> {
    const { data, error } = await this.client.from('game_import_logs').insert(log).select('*').single();
    if (error) throw new Error('Failed to create import log', { cause: error });
    return data as GameImportLogRecord;
  }

  async updateImportLog(
    id: string,
    patch: Partial<GameImportLogRecord>
  ): Promise<GameImportLogRecord | null> {
    const { data } = await this.client.from('game_import_logs').update(patch).eq('id', id).select('*').maybeSingle();
    return (data as GameImportLogRecord) || null;
  }

  async listImportLogs(limit = 30): Promise<GameImportLogRecord[]> {
    const { data } = await this.client
      .from('game_import_logs')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(limit);
    return (data || []) as GameImportLogRecord[];
  }

  async recordAnalyticsEvent(
    gameId: string,
    categoryId: string | null,
    eventType: 'page_view' | 'play_click' | 'game_launch'
  ): Promise<void> {
    await this.client.rpc('increment_game_analytics', {
      p_game_id: gameId,
      p_category_id: categoryId,
      p_event_type: eventType,
    });
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    const [{ data: daily }, categories] = await Promise.all([
      this.client.from('game_analytics_daily').select('*'),
      this.listCategories(true),
    ]);
    let totalViews = 0;
    let totalPlayClicks = 0;
    let totalLaunches = 0;
    const byGame = new Map<string, { views: number; clicks: number; launches: number }>();
    const byCat = new Map<string, { views: number; clicks: number; launches: number }>();
    const byDate = new Map<string, { page_views: number; play_clicks: number; game_launches: number }>();

    for (const r of daily || []) {
      const v = Number(r.page_views || 0);
      const c = Number(r.play_clicks || 0);
      const l = Number(r.game_launches || 0);
      totalViews += v;
      totalPlayClicks += c;
      totalLaunches += l;

      const gm = byGame.get(r.game_id) || { views: 0, clicks: 0, launches: 0 };
      gm.views += v;
      gm.clicks += c;
      gm.launches += l;
      byGame.set(r.game_id, gm);

      if (r.category_id) {
        const cm = byCat.get(r.category_id) || { views: 0, clicks: 0, launches: 0 };
        cm.views += v;
        cm.clicks += c;
        cm.launches += l;
        byCat.set(r.category_id, cm);
      }

      const dm = byDate.get(r.event_date) || { page_views: 0, play_clicks: 0, game_launches: 0 };
      dm.page_views += v;
      dm.play_clicks += c;
      dm.game_launches += l;
      byDate.set(r.event_date, dm);
    }

    const topIds = Array.from(byGame.entries())
      .sort((a, b) => b[1].launches * 3 + b[1].clicks * 2 + b[1].views - (a[1].launches * 3 + a[1].clicks * 2 + a[1].views))
      .slice(0, 8)
      .map(([id]) => id);
    const { data: topRows } =
      topIds.length > 0
        ? await this.client.from('games').select('id, title, slug, category:categories(name)').in('id', topIds)
        : { data: [] };
    const topGames = (topRows || []).map((g: Record<string, unknown>) => {
      const st = byGame.get(String(g.id)) || { views: 0, clicks: 0, launches: 0 };
      return {
        id: String(g.id),
        title: String(g.title),
        slug: String(g.slug),
        categoryName: (g.category as { name?: string } | null)?.name || 'Uncategorized',
        page_views: st.views,
        play_clicks: st.clicks,
        game_launches: st.launches,
      };
    });

    const topCategories = categories.map((c) => {
      const st = byCat.get(c.id) || { views: 0, clicks: 0, launches: 0 };
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        page_views: st.views,
        play_clicks: st.clicks,
        game_launches: st.launches,
        game_count: c.game_count || 0,
      };
    });

    const dailySeries = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, st]) => ({ date, ...st }));

    return { totalViews, totalPlayClicks, totalLaunches, topGames, topCategories, dailySeries };
  }

  async addAuditLog(entry: Omit<AdminAuditLogRecord, 'id' | 'created_at'>): Promise<void> {
    await this.client.from('admin_audit_logs').insert(entry);
  }

  async listAuditLogs(limit = 50): Promise<AdminAuditLogRecord[]> {
    const { data } = await this.client
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    return (data || []) as AdminAuditLogRecord[];
  }

  async getSetting<T = unknown>(key: string): Promise<T | null> {
    const { data } = await this.client.from('admin_settings').select('value').eq('key', key).maybeSingle();
    return data ? (data.value as T) : null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    await this.client
      .from('admin_settings')
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  }

  async getOverviewCounts() {
    const [
      totalRes,
      approvedRes,
      pendingRes,
      disabledRes,
      featuredRes,
      subsRes,
      providersRes,
      failedRes,
    ] = await Promise.all([
      this.client.from('games').select('*', { count: 'exact', head: true }),
      this.client.from('games').select('*', { count: 'exact', head: true }).eq('is_approved', true).eq('is_active', true).eq('is_available', true),
      this.client.from('games').select('*', { count: 'exact', head: true }).eq('is_approved', false),
      this.client.from('games').select('*', { count: 'exact', head: true }).or('is_active.eq.false,is_available.eq.false'),
      this.client.from('games').select('*', { count: 'exact', head: true }).eq('is_featured', true).eq('is_approved', true),
      this.client.from('game_submissions').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
      this.client.from('provider_configs').select('*', { count: 'exact', head: true }).eq('is_enabled', true),
      this.client.from('game_import_logs').select('*', { count: 'exact', head: true }).eq('status', 'failed'),
    ]);

    return {
      totalGames: totalRes.count || 0,
      approvedGames: approvedRes.count || 0,
      pendingGames: pendingRes.count || 0,
      disabledGames: disabledRes.count || 0,
      featuredGames: featuredRes.count || 0,
      pendingSubmissions: subsRes.count || 0,
      activeProviders: providersRes.count || 0,
      recentImportFailures: failedRes.count || 0,
    };
  }

  async listGameVersions(gameId: string): Promise<GameVersionRecord[]> {
    const { data, error } = await this.client
      .from('game_versions')
      .select('*')
      .eq('game_id', gameId)
      .order('version_number', { ascending: false });
    if (error) throw new Error('Failed to load game versions', { cause: error });
    return (data || []).map((v) => ({
      ...(v as GameVersionRecord),
      playback_url: buildGameHostUrl(String(v.game_id), String(v.id), String(v.entry_file || 'index.html')),
    }));
  }

  async getGameVersionById(versionId: string): Promise<GameVersionRecord | null> {
    const { data } = await this.client
      .from('game_versions')
      .select('*')
      .eq('id', versionId)
      .maybeSingle();
    if (!data) return null;
    const v = data as GameVersionRecord;
    return { ...v, playback_url: buildGameHostUrl(v.game_id, v.id, v.entry_file || 'index.html') };
  }

  async createGameVersion(
    version: Omit<GameVersionRecord, 'id' | 'created_at' | 'playback_url'> & { id?: string }
  ): Promise<GameVersionRecord> {
    const { data, error } = await this.client
      .from('game_versions')
      .insert(version)
      .select('*')
      .single();
    if (error) throw new Error('Failed to create game version', { cause: error });
    const v = data as GameVersionRecord;
    return { ...v, playback_url: buildGameHostUrl(v.game_id, v.id, v.entry_file || 'index.html') };
  }

  async deleteGameVersion(gameId: string, versionId: string): Promise<boolean> {
    const { error } = await this.client
      .from('game_versions')
      .delete()
      .eq('game_id', gameId)
      .eq('id', versionId);
    return !error;
  }

  async createUploadJob(
    job: Omit<UploadJobRecord, 'id' | 'created_at' | 'completed_at' | 'game_title'>
  ): Promise<UploadJobRecord> {
    const { data, error } = await this.client
      .from('game_uploads')
      .insert(job)
      .select('*')
      .single();
    if (error) throw new Error('Failed to create game upload record', { cause: error });
    return data as UploadJobRecord;
  }

  async updateUploadJob(id: string, patch: Partial<UploadJobRecord>): Promise<UploadJobRecord | null> {
    const { game_title: _ignored, ...dbPatch } = patch;
    const { data } = await this.client
      .from('game_uploads')
      .update(dbPatch)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    return (data as UploadJobRecord) || null;
  }

  async getUploadJob(id: string): Promise<UploadJobRecord | null> {
    const { data } = await this.client
      .from('game_uploads')
      .select('*, games(title)')
      .eq('id', id)
      .maybeSingle();
    if (!data) return null;
    const row = data as Record<string, unknown>;
    return {
      ...(row as unknown as UploadJobRecord),
      game_title: (row.games as { title?: string } | null)?.title,
    };
  }

  async listUploadJobs(limit = 40): Promise<UploadJobRecord[]> {
    const { data } = await this.client
      .from('game_uploads')
      .select('*, games(title)')
      .order('created_at', { ascending: false })
      .limit(limit);
    return (data || []).map((r: Record<string, unknown>) => ({
      ...(r as unknown as UploadJobRecord),
      game_title: (r.games as { title?: string } | null)?.title,
    }));
  }

  async getStorageOverview(): Promise<StorageOverview> {
    const [hostedRes, versionsRes, failedRes, activeRes] = await Promise.all([
      this.client.from('games').select('id', { count: 'exact', head: true }).not('storage_prefix', 'is', null),
      this.client.from('game_versions').select('total_files, extracted_size'),
      this.client.from('game_uploads').select('id', { count: 'exact', head: true }).eq('status', 'failed'),
      this.client
        .from('game_uploads')
        .select('id', { count: 'exact', head: true })
        .in('status', ['queued', 'validating', 'extracting', 'uploading']),
    ]);

    const versions = versionsRes.data || [];
    const totalStoredFiles = versions.reduce((acc, v) => acc + Number(v.total_files || 0), 0);
    const totalStorageBytes = versions.reduce((acc, v) => acc + Number(v.extracted_size || 0), 0);

    return {
      supabaseConfigured: isSupabaseStorageConfigured(),
      bucketName: appConfig.supabaseGamesBucket,
      gamesHostOrigin: appConfig.gamesHostOrigin || '/game-host',
      totalHostedGames: hostedRes.count || 0,
      totalStoredFiles,
      totalStorageBytes,
      totalVersions: versions.length,
      failedUploads: failedRes.count || 0,
      activeJobs: activeRes.count || 0,
      limits: {
        maxZipBytes: appConfig.uploadMaxZipBytes,
        maxExtractedBytes: appConfig.uploadMaxExtractedBytes,
        maxFiles: appConfig.uploadMaxFiles,
        maxConcurrency: appConfig.uploadMaxConcurrency,
      },
    };
  }
}

let singletonStore: DataStore | null = null;

export function getStore(): DataStore {
  if (!singletonStore) {
    if (isSupabaseConfigured()) {
      singletonStore = new SupabaseStore(appConfig.supabaseUrl, appConfig.supabaseServiceRoleKey);
    } else {
      singletonStore = new LocalPreviewStore();
    }
  }
  return singletonStore;
}

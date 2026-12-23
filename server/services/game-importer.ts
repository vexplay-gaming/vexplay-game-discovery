import { getStore } from '../db/store.ts';
import { DeveloperSubmissionProvider } from '../providers/developer-submissions.ts';
import { GameArterProvider } from '../providers/gamearter.ts';
import { GamePixProvider } from '../providers/gamepix.ts';
import { GameProvider, ProviderFetchOptions } from '../providers/types.ts';
import { GameImportError, GameImportLogRecord } from '../types.ts';
import { invalidateCatalogCache } from './game-catalog.ts';
import {
  deriveSandboxPolicy,
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeTags,
  slugify,
  validateEmbedUrl,
  validateThumbnailUrl,
} from './game-validation.ts';

const registry = new Map<string, GameProvider>([
  ['gamearter', new GameArterProvider()],
  ['gamepix', new GamePixProvider()],
  ['developer_submission', new DeveloperSubmissionProvider()],
]);

export function getProviderRegistry(): GameProvider[] {
  return Array.from(registry.values());
}

export function getProviderById(id: string): GameProvider | undefined {
  return registry.get(id);
}

const activeSyncLocks = new Set<string>();

export interface RunImportOptions extends ProviderFetchOptions {
  mode?: 'manual' | 'scheduled' | 'simulated' | 'json_upload';
  actor?: string;
}

/**
 * Executes an idempotent, validated sync for a single authorized game provider.
 * Uses safe upsert on (provider, provider_game_id) to prevent duplicates.
 */
export async function runProviderImport(
  providerId: string,
  options: RunImportOptions = {}
): Promise<GameImportLogRecord> {
  const provider = registry.get(providerId);
  if (!provider) {
    throw new Error(`Unknown game provider: ${providerId}`);
  }

  if (activeSyncLocks.has(providerId)) {
    throw new Error(`A synchronization job is already running for ${provider.displayName}.`);
  }

  activeSyncLocks.add(providerId);
  const store = getStore();
  const providerConfig = await store.getProvider(providerId);
  const mode = options.mode || (options.simulated ? 'simulated' : options.customJsonItems ? 'json_upload' : 'manual');
  const autoApprove = Boolean(providerConfig?.auto_approve) && !options.simulated;

  const logEntry = await store.createImportLog({
    provider: providerId,
    mode,
    status: 'running',
    games_found: 0,
    games_added: 0,
    games_updated: 0,
    games_skipped: 0,
    games_deactivated: 0,
    errors: [],
    started_at: new Date().toISOString(),
    completed_at: null,
  });

  const errors: GameImportError[] = [];
  let gamesAdded = 0;
  let gamesUpdated = 0;
  let gamesSkipped = 0;
  let gamesDeactivated = 0;
  const seenProviderIds = new Set<string>();

  try {
    const savedOffsetRaw = Number(providerConfig?.config?.nextOffset);
    const savedOffset = Number.isFinite(savedOffsetRaw) && savedOffsetRaw >= 0 ? Math.floor(savedOffsetRaw) : 0;
    const effectiveOffset = options.offset !== undefined ? Math.max(0, options.offset) : savedOffset;

    const [categories, fetchResult] = await Promise.all([
      store.listCategories(false),
      provider.fetchGames({ ...options, offset: effectiveOffset }),
    ]);
    const catBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    const fallbackCatId = catBySlug.get('arcade') || categories[0]?.id || null;

    errors.push(...fetchResult.errors);

    for (const candidate of fetchResult.games) {
      const title = sanitizePlainText(candidate.title, 120);
      const providerGameId = sanitizePlainText(candidate.provider_game_id, 120);

      if (!title || !providerGameId) {
        gamesSkipped++;
        errors.push({ provider_game_id: providerGameId, title, reason: 'Missing required title or provider_game_id.' });
        continue;
      }

      // Check distribution permission before accepting
      if (candidate.distribution_permission === 'revoked' || candidate.distribution_permission === 'pending_verification') {
        gamesSkipped++;
        errors.push({ provider_game_id: providerGameId, title, reason: 'Game lacks verified distribution permission.' });
        continue;
      }

      const embedCheck = validateEmbedUrl(candidate.embed_url);
      if (!embedCheck.valid || !embedCheck.normalized) {
        gamesSkipped++;
        errors.push({
          provider_game_id: providerGameId,
          title,
          reason: embedCheck.reason || 'Embed URL failed origin allowlist validation.',
        });
        continue;
      }

      const thumbCheck = validateThumbnailUrl(candidate.thumbnail_url || '');
      const safeThumbnail = thumbCheck.valid ? thumbCheck.normalized || '' : '';
      if (!thumbCheck.valid) {
        errors.push({
          provider_game_id: providerGameId,
          title,
          reason: `Thumbnail cleared: ${thumbCheck.reason}`,
        });
      }

      seenProviderIds.add(providerGameId);

      try {
        const result = await store.upsertGameByProvider({
          provider_id: candidate.provider_id,
          provider_game_id: providerGameId,
          title,
          slug: slugify(title),
          description: sanitizeMultilineText(candidate.description, 2000),
          controls: sanitizePlainText(candidate.controls || '', 400),
          thumbnail_url: safeThumbnail,
          embed_url: embedCheck.normalized,
          category_id: catBySlug.get(candidate.category_slug) || fallbackCatId,
          tags: sanitizeTags(candidate.tags),
          provider: candidate.provider,
          developer_name: sanitizePlainText(candidate.developer_name || 'Independent Studio', 100),
          distribution_permission: candidate.distribution_permission,
          platforms: candidate.platforms || { desktop: true, mobile: true },
          allow_fullscreen: Boolean(candidate.allow_fullscreen ?? true),
          sandbox_policy: deriveSandboxPolicy(embedCheck.normalized, candidate.sandbox_policy),
          // Simulated test items enter pending queue by default so unverified games never auto-publish
          is_approved: autoApprove,
          is_active: true,
          is_featured: Boolean(candidate.is_featured),
          is_available: true,
          source_url: candidate.source_url || null,
          last_checked_at: new Date().toISOString(),
        });

        if (result.action === 'added') gamesAdded++;
        else if (result.action === 'updated') gamesUpdated++;
        else gamesSkipped++;
      } catch (err) {
        gamesSkipped++;
        errors.push({
          provider_game_id: providerGameId,
          title,
          reason: err instanceof Error ? err.message : 'Database upsert error.',
        });
      }
    }

    if (fetchResult.completeSnapshot && seenProviderIds.size > 0) {
      gamesDeactivated = await store.markMissingProviderGamesUnavailable(providerId, seenProviderIds);
    }

    const totalFound = fetchResult.games.length;
    const status: GameImportLogRecord['status'] =
      totalFound === 0 && errors.length > 0 ? 'failed' : errors.length > 0 ? 'partial' : 'success';

    const completedAt = new Date().toISOString();
    const updatedLog = await store.updateImportLog(logEntry.id, {
      status,
      games_found: totalFound,
      games_added: gamesAdded,
      games_updated: gamesUpdated,
      games_skipped: gamesSkipped,
      games_deactivated: gamesDeactivated,
      errors: errors.slice(0, 50),
      completed_at: completedAt,
    });

    const nextOffset =
      !options.simulated && mode === 'manual' && fetchResult.games.length > 0
        ? fetchResult.totalAvailable > 0 && effectiveOffset + fetchResult.games.length >= fetchResult.totalAvailable
          ? 0
          : effectiveOffset + fetchResult.games.length
        : savedOffset;

    const updatedConfig =
      !options.simulated && mode === 'manual' && fetchResult.games.length > 0
        ? { ...(providerConfig?.config || {}), nextOffset }
        : providerConfig?.config;

    await store.updateProvider(providerId, {
      last_synced_at: completedAt,
      last_status: status,
      last_error: status === 'failed' ? errors[0]?.reason || 'Import failed' : null,
      ...(updatedConfig ? { config: updatedConfig } : {}),
    });

    await store.addAuditLog({
      actor: options.actor || 'system',
      action: `provider_sync_${mode}`,
      target_type: 'provider',
      target_id: providerId,
      details: { status, gamesFound: totalFound, gamesAdded, gamesUpdated, gamesSkipped, gamesDeactivated },
    });

    invalidateCatalogCache();
    return updatedLog || logEntry;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected importer failure.';
    const failedLog = await store.updateImportLog(logEntry.id, {
      status: 'failed',
      errors: [{ reason: message }],
      completed_at: new Date().toISOString(),
    });
    await store.updateProvider(providerId, {
      last_status: 'failed',
      last_error: message,
    });
    return failedLog || logEntry;
  } finally {
    activeSyncLocks.delete(providerId);
  }
}

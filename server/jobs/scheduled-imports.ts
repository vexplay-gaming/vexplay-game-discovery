import { appConfig } from '../config.ts';
import { getStore } from '../db/store.ts';
import { runProviderImport } from '../services/game-importer.ts';

let timer: NodeJS.Timeout | null = null;
let isRunningCycle = false;

export async function runScheduledSyncCycle(): Promise<void> {
  if (isRunningCycle) return;
  isRunningCycle = true;
  try {
    const providers = await getStore().listProviders();
    for (const p of providers) {
      if (!p.is_enabled || p.provider === 'developer_submission') continue;
      if (p.provider === 'playkovo' && !appConfig.playKovoFeedUrl) continue;
      try {
        await runProviderImport(p.provider, { mode: 'scheduled', actor: 'scheduler' });
      } catch (err) {
        console.error(`[VEXPLAY Scheduler] Sync failed for ${p.provider}:`, err instanceof Error ? err.message : err);
      }
    }
  } finally {
    isRunningCycle = false;
  }
}

export function startScheduledImports(): void {
  if (!appConfig.cronEnabled || timer) return;
  const intervalMs = appConfig.cronIntervalMinutes * 60_000;
  timer = setInterval(() => {
    void runScheduledSyncCycle();
  }, intervalMs);
  timer.unref();
  console.log(`[VEXPLAY] Scheduled catalog imports enabled (every ${appConfig.cronIntervalMinutes} min).`);
}

export function stopScheduledImports(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

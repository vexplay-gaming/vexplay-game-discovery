import { NormalizedGameInput } from '../types.ts';

export interface ProviderFetchOptions {
  limit?: number;
  offset?: number;
  simulated?: boolean;
  customJsonItems?: unknown[];
}

export interface ProviderFetchResult {
  games: NormalizedGameInput[];
  totalAvailable: number;
  completeSnapshot: boolean;
  errors: Array<{ provider_game_id?: string; title?: string; reason: string }>;
  mode: 'live' | 'simulated' | 'json_upload';
}

export interface GameProvider {
  readonly id: string;
  readonly displayName: string;
  readonly permissionBasis: string;
  fetchGames(options?: ProviderFetchOptions): Promise<ProviderFetchResult>;
}

import type {
  AdminOverview,
  AuthStatus,
  Category,
  Game,
  GameSubmission,
  HomeShowcase,
  ImportLog,
  PaginatedResponse,
  ProviderConfig,
} from '../types';
import { apiUrl } from './config';

// Strictly held in JS memory only (never stored in localStorage / sessionStorage)
let adminToken: string | null = null;

export function setAdminToken(token: string | null): void {
  adminToken = token;
}

export function getAdminToken(): string | null {
  return adminToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}, auth = false): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string>),
  };

  if (auth && adminToken) {
    headers.Authorization = `Bearer ${adminToken}`;
  }

  const res = await fetch(apiUrl(path), { ...init, headers, mode: 'cors' });
  const text = await res.text();
  let json: unknown = {};
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { error: 'Unexpected response format from server.' };
    }
  }

  if (!res.ok) {
    const errObj = json as { error?: string };
    throw new ApiError(errObj.error || `Request failed (${res.status})`, res.status);
  }
  return json as T;
}

// Public Catalog API
export const api = {
  getHomeShowcase: () => request<HomeShowcase>('/api/games/home'),
  getCategories: () => request<{ items: Category[] }>('/api/categories'),
  getGames: (params: {
    q?: string;
    category?: string;
    tag?: string;
    featured?: boolean;
    sort?: 'recent' | 'popular' | 'alpha' | 'featured';
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.tag) qs.set('tag', params.tag);
    if (params.featured) qs.set('featured', 'true');
    if (params.sort) qs.set('sort', params.sort);
    qs.set('page', String(params.page || 1));
    qs.set('limit', String(params.limit || 12));
    return request<PaginatedResponse<Game>>(`/api/games?${qs.toString()}`);
  },
  getGameBySlug: (slug: string) =>
    request<{ game: Game; related: Game[] }>(`/api/games/${encodeURIComponent(slug)}`),

  // Analytics (privacy-preserving)
  trackEvent: (slug: string, event: 'page_view' | 'play_click' | 'game_launch') =>
    request<{ recorded: boolean }>('/api/analytics/event', {
      method: 'POST',
      body: JSON.stringify({ slug, event }),
    }).catch(() => ({ recorded: false })),

  // Developer Submissions
  submitGame: (payload: {
    developer_name: string;
    developer_email: string;
    game_title: string;
    game_description: string;
    category_slug: string;
    tags: string;
    thumbnail_url: string;
    embed_url: string;
    permission_confirmation: boolean;
  }) =>
    request<{
      submission: {
        tracking_code: string;
        game_title: string;
        status: string;
        origin_allowlisted: boolean;
        submitted_at: string;
      };
      message: string;
    }>('/api/submissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  lookupSubmission: (code: string) =>
    request<{
      tracking_code: string;
      game_title: string;
      developer_name: string;
      status: string;
      review_notes: string | null;
      submitted_at: string;
      reviewed_at: string | null;
    }>(`/api/submissions/status?code=${encodeURIComponent(code)}`),

  // Auth
  getAuthStatus: () => request<AuthStatus>('/api/auth/status'),
  setupAdmin: (email: string, password: string) =>
    request<{ token: string; actor: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  loginAdmin: (password: string) =>
    request<{ token: string; actor: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  getAdminMe: () => request<{ actor: string; role: string }>('/api/auth/me', {}, true),

  // Protected Admin Endpoints
  getAdminOverview: () => request<AdminOverview>('/api/admin/overview', {}, true),
  getAdminGames: (params: {
    q?: string;
    status?: string;
    provider?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.provider && params.provider !== 'all') qs.set('provider', params.provider);
    qs.set('page', String(params.page || 1));
    qs.set('limit', String(params.limit || 20));
    return request<PaginatedResponse<Game>>(`/api/admin/games?${qs.toString()}`, {}, true);
  },
  updateAdminGame: (id: string, patch: Record<string, unknown>) =>
    request<{ game: Game }>(`/api/admin/games/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }, true),
  deleteAdminGame: (id: string) =>
    request<{ deleted: boolean }>(`/api/admin/games/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }, true),

  getAdminSubmissions: (status = 'all') =>
    request<{ items: GameSubmission[] }>(
      `/api/admin/submissions?status=${encodeURIComponent(status)}`,
      {},
      true
    ),
  reviewSubmission: (
    id: string,
    decision: 'approved' | 'rejected' | 'needs_changes',
    review_notes: string,
    override_allowlist = false
  ) =>
    request<{ submission: GameSubmission; publishedGameId: string | null }>(
      `/api/admin/submissions/${encodeURIComponent(id)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, review_notes, override_allowlist }),
      },
      true
    ),

  getAdminProviders: () =>
    request<{ providers: ProviderConfig[]; importLogs: ImportLog[] }>('/api/admin/providers', {}, true),
  updateProvider: (
    provider: string,
    patch: { is_enabled?: boolean; auto_approve?: boolean; sync_interval_minutes?: number }
  ) =>
    request<{ provider: ProviderConfig }>(`/api/admin/providers/${encodeURIComponent(provider)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }, true),
  triggerProviderSync: (provider: string, options: { simulated?: boolean; limit?: number; offset?: number }) =>
    request<{ importLog: ImportLog }>(`/api/admin/providers/${encodeURIComponent(provider)}/sync`, {
      method: 'POST',
      body: JSON.stringify(options),
    }, true),
  importPlayKovoJson: (games: unknown[]) =>
    request<{ importLog: ImportLog }>('/api/admin/providers/playkovo/import-json', {
      method: 'POST',
      body: JSON.stringify({ games }),
    }, true),

  // Remote HTML5 Game Storage (Supabase Storage)
  getStorageOverview: () =>
    request<import('../types').StorageOverview>('/api/admin/storage/overview', {}, true),
  runStorageDiagnostics: () =>
    request<import('../types').StorageDiagnostics>(
      '/api/admin/storage/diagnostics',
      { method: 'POST' },
      true
    ),
  getSignedPreviewUrl: (gameId: string, versionId: string) =>
    request<{ previewUrl: string; sandbox: string; expiresAt: string }>(
      '/api/admin/storage/preview-url',
      {
        method: 'POST',
        body: JSON.stringify({ gameId, versionId }),
      },
      true
    ),
  uploadGameZip: async (formData: FormData) => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
    const res = await fetch(apiUrl('/api/admin/storage/upload'), {
      method: 'POST',
      headers,
      body: formData,
      mode: 'cors',
    });
    const json = (await res.json().catch(() => ({}))) as {
      job?: import('../types').UploadJob;
      game?: Game;
      error?: string;
    };
    if (!res.ok) throw new ApiError(json.error || `Upload failed (${res.status})`, res.status);
    return json as { job: import('../types').UploadJob; game: Game };
  },
  uploadGameVersionZip: async (gameId: string, formData: FormData) => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
    const res = await fetch(apiUrl(`/api/admin/storage/games/${encodeURIComponent(gameId)}/versions`), {
      method: 'POST',
      headers,
      body: formData,
      mode: 'cors',
    });
    const json = (await res.json().catch(() => ({}))) as {
      job?: import('../types').UploadJob;
      nextVersion?: number;
      error?: string;
    };
    if (!res.ok) throw new ApiError(json.error || `Version upload failed (${res.status})`, res.status);
    return json as { job: import('../types').UploadJob; nextVersion: number };
  },
  getUploadJob: (jobId: string) =>
    request<{ job: import('../types').UploadJob }>(
      `/api/admin/storage/jobs/${encodeURIComponent(jobId)}`,
      {},
      true
    ),
  getGameVersions: (gameId: string) =>
    request<{ game: Game; items: import('../types').GameVersion[] }>(
      `/api/admin/storage/games/${encodeURIComponent(gameId)}/versions`,
      {},
      true
    ),
  rollbackGameVersion: (gameId: string, versionId: string) =>
    request<{ game: Game; activeVersion: import('../types').GameVersion }>(
      `/api/admin/storage/games/${encodeURIComponent(gameId)}/versions/${encodeURIComponent(versionId)}/rollback`,
      { method: 'POST' },
      true
    ),
  deleteGameVersion: (gameId: string, versionId: string) =>
    request<{ deleted: boolean; deletedObjects: number }>(
      `/api/admin/storage/games/${encodeURIComponent(gameId)}/versions/${encodeURIComponent(versionId)}`,
      { method: 'DELETE' },
      true
    ),
  deleteHostedGame: (gameId: string) =>
    request<{ deleted: boolean; deletedObjects: number }>(
      `/api/admin/storage/games/${encodeURIComponent(gameId)}`,
      { method: 'DELETE' },
      true
    ),
};

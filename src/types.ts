export type DistributionPermission =
  | 'authorized_api'
  | 'authorized_feed'
  | 'developer_granted'
  | 'internal_preview'
  | 'supabase_hosted'
  | 'pending_verification'
  | 'revoked';

export type GameStatus = 'pending' | 'approved' | 'rejected' | 'disabled';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
  game_count?: number;
}

export interface Game {
  id: string;
  provider_id: string;
  provider_game_id: string;
  title: string;
  slug: string;
  description: string;
  controls: string;
  thumbnail_url: string;
  embed_url: string;
  category_id: string | null;
  category?: Category | null;
  tags: string[];
  provider: string;
  developer_name: string;
  distribution_permission: DistributionPermission;
  platforms: { desktop: boolean; mobile: boolean };
  allow_fullscreen: boolean;
  sandbox_policy: string;
  is_approved: boolean;
  is_active: boolean;
  is_featured: boolean;
  is_available: boolean;
  status?: GameStatus;
  storage_prefix?: string | null;
  entry_file?: string | null;
  current_version_id?: string | null;
  current_version?: number;
  source_url: string | null;
  page_views: number;
  play_clicks: number;
  game_launches: number;
  created_at: string;
  updated_at: string;
  last_checked_at: string;
}

export interface GameVersion {
  id: string;
  game_id: string;
  version_number: number;
  storage_prefix: string;
  entry_file: string;
  total_files: number;
  extracted_size: number;
  notes: string;
  checksum_sha256: string | null;
  created_by: string;
  created_at: string;
  playback_url?: string;
}

export type UploadJobStatus =
  | 'queued'
  | 'validating'
  | 'extracting'
  | 'uploading'
  | 'completed'
  | 'failed';

export interface UploadJob {
  id: string;
  game_id: string | null;
  version_id: string | null;
  game_title?: string;
  uploaded_by: string;
  original_filename: string;
  status: UploadJobStatus;
  progress: number;
  total_files: number;
  extracted_size: number;
  compressed_size: number;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface StorageOverview {
  supabaseConfigured: boolean;
  bucketName: string;
  gamesHostOrigin: string;
  totalHostedGames: number;
  totalStoredFiles: number;
  totalStorageBytes: number;
  totalVersions: number;
  failedUploads: number;
  activeJobs: number;
  limits: {
    maxZipBytes: number;
    maxExtractedBytes: number;
    maxFiles: number;
    maxConcurrency: number;
  };
  noconfigBackendUrl?: string;
  hostedGames?: Game[];
  recentJobs?: UploadJob[];
}

export interface RemoteBackendCheck {
  checkedUrl: string;
  reachable: boolean;
  healthOk: boolean;
  serviceName: string | null;
  statusLabel: string | null;
  browserConnected: boolean | null;
  apiHealthStatus: number | null;
  storageOverviewStatus: number | null;
  storageRoutesDeployed: boolean;
  supabaseStorageConfigured: boolean | null;
  message: string;
}

export interface StorageDiagnostics {
  checkedAt: string;
  supabaseConfigured: boolean;
  bucketName: string;
  databaseConnected: boolean;
  databaseMessage: string;
  bucketAvailable: boolean;
  bucketMessage: string;
  uploadTestPassed: boolean;
  uploadTestMessage: string;
  downloadTestPassed: boolean;
  downloadTestMessage: string;
  gameHostNote: string;
  remoteBackend?: RemoteBackendCheck;
  limits: {
    maxZipBytes: number;
    maxExtractedBytes: number;
    maxFiles: number;
    maxConcurrency: number;
  };
  recentErrors: Array<{
    id: string;
    original_filename: string;
    error_message: string;
    created_at: string;
  }>;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface HomeShowcase {
  featured: Game[];
  trending: Game[];
  recent: Game[];
  categories: Category[];
  totalApproved: number;
  storageMode: 'supabase' | 'local_preview';
}

export interface GameSubmission {
  id: string;
  tracking_code: string;
  developer_name: string;
  developer_email: string;
  game_title: string;
  game_description: string;
  category_id: string | null;
  category_name?: string;
  tags: string[];
  thumbnail_url: string;
  embed_url: string;
  permission_confirmation: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'needs_changes';
  review_notes: string | null;
  published_game_id: string | null;
  submitted_at: string;
  reviewed_at: string | null;
}

export interface ImportError {
  provider_game_id?: string;
  title?: string;
  reason: string;
}

export interface ImportLog {
  id: string;
  provider: string;
  mode: 'manual' | 'scheduled' | 'simulated' | 'json_upload';
  status: 'running' | 'success' | 'partial' | 'failed';
  games_found: number;
  games_added: number;
  games_updated: number;
  games_skipped: number;
  games_deactivated: number;
  errors: ImportError[];
  started_at: string;
  completed_at: string | null;
}

export interface ProviderConfig {
  provider: string;
  display_name: string;
  is_enabled: boolean;
  auto_approve: boolean;
  sync_interval_minutes: number;
  last_synced_at: string | null;
  last_status: string;
  last_error: string | null;
  config?: Record<string, unknown>;
  game_count?: number;
  credentials_configured?: boolean;
  endpoint_summary?: string;
  permission_basis?: string;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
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

export interface AdminOverview {
  counts: {
    totalGames: number;
    approvedGames: number;
    pendingGames: number;
    disabledGames: number;
    featuredGames: number;
    pendingSubmissions: number;
    activeProviders: number;
    recentImportFailures: number;
  };
  recentGames: Game[];
  importLogs: ImportLog[];
  analytics: AnalyticsSummary;
  auditLogs: AuditLog[];
  environment: {
    storageMode: 'supabase' | 'local_preview';
    cronEnabled: boolean;
    allowedEmbedOrigins: string[];
  };
}

export interface AuthStatus {
  requiresSetup: boolean;
  envPasscodeConfigured: boolean;
  supabaseAuthEnabled: boolean;
  storageMode: 'supabase' | 'local_preview';
}

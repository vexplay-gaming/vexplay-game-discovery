export type DistributionPermission =
  | 'authorized_api'
  | 'authorized_feed'
  | 'developer_granted'
  | 'internal_preview'
  | 'supabase_hosted'
  | 'pending_verification'
  | 'revoked';

export type ProviderId =
  | 'gamearter'
  | 'playkovo'
  | 'developer_submission'
  | 'vexplay_originals'
  | 'supabase_hosted';

export type GameStatus = 'pending' | 'approved' | 'rejected' | 'disabled';

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
  game_count?: number;
  created_at: string;
}

export interface GamePlatforms {
  desktop: boolean;
  mobile: boolean;
}

export interface GameRecord {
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
  category?: CategoryRecord | null;
  tags: string[];
  provider: string;
  developer_name: string;
  distribution_permission: DistributionPermission;
  platforms: GamePlatforms;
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

export interface GameVersionRecord {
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

export interface UploadJobRecord {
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
}

export interface GameSubmissionRecord {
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

export interface GameImportError {
  provider_game_id?: string;
  title?: string;
  reason: string;
}

export interface GameImportLogRecord {
  id: string;
  provider: string;
  mode: 'manual' | 'scheduled' | 'simulated' | 'json_upload';
  status: 'running' | 'success' | 'partial' | 'failed';
  games_found: number;
  games_added: number;
  games_updated: number;
  games_skipped: number;
  games_deactivated: number;
  errors: GameImportError[];
  started_at: string;
  completed_at: string | null;
}

export interface ProviderConfigRecord {
  provider: string;
  display_name: string;
  is_enabled: boolean;
  auto_approve: boolean;
  sync_interval_minutes: number;
  last_synced_at: string | null;
  last_status: string;
  last_error: string | null;
  config: Record<string, unknown>;
  updated_at: string;
  game_count?: number;
  credentials_configured?: boolean;
  endpoint_summary?: string;
  permission_basis?: string;
}

export interface AnalyticsDailyRecord {
  game_id: string;
  category_id: string | null;
  event_date: string;
  page_views: number;
  play_clicks: number;
  game_launches: number;
}

export interface AdminAuditLogRecord {
  id: string;
  actor: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface GameQueryOptions {
  q?: string;
  category?: string;
  tag?: string;
  featured?: boolean;
  provider?: string;
  sort?: 'recent' | 'popular' | 'alpha' | 'featured';
  page?: number;
  limit?: number;
  includeUnapproved?: boolean;
  statusFilter?: 'all' | 'approved' | 'pending' | 'disabled' | 'featured';
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface NormalizedGameInput {
  provider_id: string;
  provider_game_id: string;
  title: string;
  description: string;
  controls?: string;
  thumbnail_url: string;
  embed_url: string;
  category_slug: string;
  tags: string[];
  provider: string;
  developer_name: string;
  distribution_permission: DistributionPermission;
  platforms?: GamePlatforms;
  allow_fullscreen?: boolean;
  sandbox_policy?: string;
  source_url?: string | null;
  is_featured?: boolean;
}

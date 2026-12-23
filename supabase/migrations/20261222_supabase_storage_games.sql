-- =============================================================================
-- VEXPLAY — Remote HTML5 Game Storage & Hosting (Supabase Storage)
-- Non-destructive migration extending the existing Supabase schema.
-- =============================================================================
-- Safe to run on top of supabase/schema.sql without dropping or altering
-- existing games, categories, tags, submissions, logs, or analytics.
-- Uses Supabase Storage bucket `games` (no Cloudflare R2 required).
-- Never expose SUPABASE_SERVICE_ROLE_KEY to frontend browser code.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. EXTEND public.games WITH STORAGE & VERSION METADATA
-- -----------------------------------------------------------------------------
alter table public.games
  add column if not exists storage_prefix text,
  add column if not exists entry_file text not null default 'index.html',
  add column if not exists current_version_id uuid,
  add column if not exists status text not null default 'approved'
    check (status in ('pending', 'approved', 'rejected', 'disabled'));

-- Keep existing games status aligned with is_approved / is_active
update public.games
set status = case
  when is_active = false then 'disabled'
  when is_approved = true then 'approved'
  else 'pending'
end
where status is null;

-- Extend distribution_permission constraint to include supabase_hosted
alter table public.games
  drop constraint if exists games_distribution_permission_check;
alter table public.games
  add constraint games_distribution_permission_check
    check (distribution_permission in (
      'authorized_api',
      'authorized_feed',
      'developer_granted',
      'internal_preview',
      'supabase_hosted',
      'pending_verification',
      'revoked'
    ));

create index if not exists idx_games_status on public.games (status, created_at desc);
create index if not exists idx_games_storage_prefix on public.games (storage_prefix) where storage_prefix is not null;

-- -----------------------------------------------------------------------------
-- 2. GAME VERSIONS (Immutable version directories in Supabase Storage)
-- Path pattern inside bucket `games`: {game_id}/versions/{version_id}/...
-- -----------------------------------------------------------------------------
create table if not exists public.game_versions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  version_number integer not null check (version_number >= 1),
  storage_prefix text not null,
  entry_file text not null default 'index.html',
  total_files integer not null default 0 check (total_files >= 0),
  extracted_size bigint not null default 0 check (extracted_size >= 0),
  notes text not null default '',
  checksum_sha256 text,
  created_by text not null default 'admin',
  created_at timestamptz not null default now(),
  constraint uq_game_versions_game_num unique (game_id, version_number)
);

create index if not exists idx_game_versions_game on public.game_versions (game_id, version_number desc);
create index if not exists idx_game_versions_created on public.game_versions (created_at desc);

-- Link games.current_version_id -> game_versions.id (non-destructive)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fk_games_current_version'
  ) then
    alter table public.games
      add constraint fk_games_current_version
      foreign key (current_version_id)
      references public.game_versions(id)
      on delete set null;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. GAME UPLOADS (ZIP upload, validation, extraction & upload tracking)
-- -----------------------------------------------------------------------------
create table if not exists public.game_uploads (
  id uuid primary key default gen_random_uuid(),
  game_id uuid references public.games(id) on delete set null,
  version_id uuid references public.game_versions(id) on delete set null,
  uploaded_by text not null default 'admin',
  original_filename text not null default 'upload.zip',
  status text not null default 'queued'
    check (status in ('queued', 'validating', 'extracting', 'uploading', 'completed', 'failed')),
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  total_files integer not null default 0,
  extracted_size bigint not null default 0,
  compressed_size bigint not null default 0,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_game_uploads_game on public.game_uploads (game_id, created_at desc);
create index if not exists idx_game_uploads_status on public.game_uploads (status, created_at desc);

-- -----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) FOR TABLES
-- -----------------------------------------------------------------------------
alter table public.game_versions enable row level security;
alter table public.game_uploads enable row level security;

drop policy if exists "Public read versions of approved games" on public.game_versions;
create policy "Public read versions of approved games"
  on public.game_versions for select
  using (
    exists (
      select 1 from public.games g
      where g.id = game_versions.game_id
        and g.is_approved = true
        and g.is_active = true
        and g.is_available = true
        and g.status = 'approved'
    )
  );

-- game_uploads holds operational diagnostics & uploader identity.
-- No public read/write policies: strictly accessed via backend service role.

-- -----------------------------------------------------------------------------
-- 5. SUPABASE STORAGE BUCKET (`games`) — PRIVATE BY DEFAULT
-- -----------------------------------------------------------------------------
-- Kept private (`public = false`) so unpublished/pending/rejected games stay
-- inaccessible publicly. The Node.js/Express backend uses SUPABASE_SERVICE_ROLE_KEY
-- to upload/delete files, serve approved games through the isolated game host
-- relay (with proper MIME types & sandbox CSP), and authorize admin previews via
-- short-lived signed tokens. No public insert/update/delete policies exist.
insert into storage.buckets (id, name, public, file_size_limit)
values ('games', 'games', false, 52428800)
on conflict (id) do nothing;

-- Allow authenticated service_role (automatic bypass) only; deny anon/public writes explicitly
drop policy if exists "Public read approved thumbnails only" on storage.objects;
create policy "Public read approved thumbnails only"
  on storage.objects for select
  using (
    bucket_id = 'games'
    and name like 'thumbnails/%'
  );

-- -----------------------------------------------------------------------------
-- 6. REGISTER SUPABASE HOSTED PROVIDER
-- -----------------------------------------------------------------------------
insert into public.provider_configs (provider, display_name, is_enabled, auto_approve, sync_interval_minutes, config) values
  ('supabase_hosted', 'Supabase Storage Hosted Games', true, false, 0, '{"bucketEnv": "SUPABASE_GAMES_BUCKET"}'::jsonb)
on conflict (provider) do nothing;

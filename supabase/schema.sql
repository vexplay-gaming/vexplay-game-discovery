-- =============================================================================
-- VEXPLAY — Automated Game Discovery & Distribution Platform
-- Supabase / PostgreSQL Schema Migration & Row Level Security (RLS)
-- =============================================================================
-- Run this script in your Supabase SQL Editor (or via Supabase CLI migrations).
-- Never expose SUPABASE_SERVICE_ROLE_KEY to frontend browser code.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. CATEGORIES
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  icon text not null default 'Gamepad2',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_categories_slug on public.categories (slug);
create index if not exists idx_categories_active_order on public.categories (is_active, sort_order);

-- -----------------------------------------------------------------------------
-- 2. GAMES
-- -----------------------------------------------------------------------------
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null,
  provider_game_id text not null,
  title text not null,
  slug text not null unique,
  description text not null default '',
  controls text not null default '',
  thumbnail_url text not null default '',
  embed_url text not null,
  category_id uuid references public.categories(id) on delete set null,
  provider text not null,
  developer_name text not null default 'Independent Studio',
  distribution_permission text not null default 'pending_verification'
    check (distribution_permission in (
      'authorized_api',
      'authorized_feed',
      'developer_granted',
      'internal_preview',
      'pending_verification',
      'revoked'
    )),
  platforms jsonb not null default '{"desktop": true, "mobile": true}'::jsonb,
  allow_fullscreen boolean not null default true,
  sandbox_policy text not null default 'allow-scripts',
  is_approved boolean not null default false,
  is_active boolean not null default true,
  is_featured boolean not null default false,
  is_available boolean not null default true,
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  constraint uq_games_provider_game unique (provider, provider_game_id)
);

-- Performance indexes for thousands of games
create index if not exists idx_games_slug on public.games (slug);
create index if not exists idx_games_public_listing on public.games (is_approved, is_active, is_available, created_at desc);
create index if not exists idx_games_featured on public.games (is_featured, is_approved, is_active) where is_featured = true;
create index if not exists idx_games_category on public.games (category_id, is_approved, is_active);
create index if not exists idx_games_provider on public.games (provider, provider_game_id);
create index if not exists idx_games_title_trgm on public.games using gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(developer_name, '')));

-- -----------------------------------------------------------------------------
-- 3. GAME TAGS
-- -----------------------------------------------------------------------------
create table if not exists public.game_tags (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  tag text not null,
  created_at timestamptz not null default now(),
  constraint uq_game_tags_pair unique (game_id, tag)
);

create index if not exists idx_game_tags_game on public.game_tags (game_id);
create index if not exists idx_game_tags_tag on public.game_tags (lower(tag));

-- -----------------------------------------------------------------------------
-- 4. GAME SUBMISSIONS (Independent Developers)
-- -----------------------------------------------------------------------------
create table if not exists public.game_submissions (
  id uuid primary key default gen_random_uuid(),
  tracking_code text not null unique default ('VP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  developer_name text not null,
  developer_email text not null,
  game_title text not null,
  game_description text not null,
  category_id uuid references public.categories(id) on delete set null,
  tags text[] not null default '{}',
  thumbnail_url text not null default '',
  embed_url text not null,
  permission_confirmation boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'needs_changes')),
  review_notes text,
  published_game_id uuid references public.games(id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_submissions_status on public.game_submissions (status, submitted_at desc);
create index if not exists idx_submissions_tracking on public.game_submissions (tracking_code);

-- -----------------------------------------------------------------------------
-- 5. GAME IMPORT LOGS
-- -----------------------------------------------------------------------------
create table if not exists public.game_import_logs (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  mode text not null default 'manual' check (mode in ('manual', 'scheduled', 'simulated', 'json_upload')),
  status text not null check (status in ('running', 'success', 'partial', 'failed')),
  games_found integer not null default 0,
  games_added integer not null default 0,
  games_updated integer not null default 0,
  games_skipped integer not null default 0,
  games_deactivated integer not null default 0,
  errors jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_import_logs_provider on public.game_import_logs (provider, started_at desc);

-- -----------------------------------------------------------------------------
-- 6. PROVIDER CONFIGURATIONS
-- -----------------------------------------------------------------------------
create table if not exists public.provider_configs (
  provider text primary key,
  display_name text not null,
  is_enabled boolean not null default true,
  auto_approve boolean not null default false,
  sync_interval_minutes integer not null default 360,
  last_synced_at timestamptz,
  last_status text not null default 'idle',
  last_error text,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 7. PRIVACY-PRESERVING AGGREGATED ANALYTICS
-- -----------------------------------------------------------------------------
create table if not exists public.game_analytics_daily (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  event_date date not null default current_date,
  page_views integer not null default 0,
  play_clicks integer not null default 0,
  game_launches integer not null default 0,
  constraint uq_analytics_daily_game_date unique (game_id, event_date)
);

create index if not exists idx_analytics_daily_date on public.game_analytics_daily (event_date desc);
create index if not exists idx_analytics_daily_game on public.game_analytics_daily (game_id, event_date desc);
create index if not exists idx_analytics_daily_category on public.game_analytics_daily (category_id, event_date desc);

-- Atomic increment RPC (safe, zero PII)
create or replace function public.increment_game_analytics(
  p_game_id uuid,
  p_category_id uuid,
  p_event_type text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.game_analytics_daily (game_id, category_id, event_date, page_views, play_clicks, game_launches)
  values (
    p_game_id,
    p_category_id,
    current_date,
    case when p_event_type = 'page_view' then 1 else 0 end,
    case when p_event_type = 'play_click' then 1 else 0 end,
    case when p_event_type = 'game_launch' then 1 else 0 end
  )
  on conflict (game_id, event_date) do update set
    page_views = public.game_analytics_daily.page_views + case when p_event_type = 'page_view' then 1 else 0 end,
    play_clicks = public.game_analytics_daily.play_clicks + case when p_event_type = 'play_click' then 1 else 0 end,
    game_launches = public.game_analytics_daily.game_launches + case when p_event_type = 'game_launch' then 1 else 0 end;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. ADMIN AUDIT LOGS & SERVER-SIDE SETTINGS
-- -----------------------------------------------------------------------------
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.admin_audit_logs (created_at desc);

create table if not exists public.admin_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 9. AUTOMATIC UPDATED_AT TRIGGER
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_games_updated_at on public.games;
create trigger trg_games_updated_at
  before update on public.games
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.games enable row level security;
alter table public.game_tags enable row level security;
alter table public.game_submissions enable row level security;
alter table public.game_import_logs enable row level security;
alter table public.provider_configs enable row level security;
alter table public.game_analytics_daily enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.admin_settings enable row level security;

-- Public read policies (approved & active records only)
create policy "Public read active categories"
  on public.categories for select
  using (is_active = true);

create policy "Public read approved active games"
  on public.games for select
  using (is_approved = true and is_active = true and is_available = true);

create policy "Public read tags of approved games"
  on public.game_tags for select
  using (
    exists (
      select 1 from public.games g
      where g.id = game_tags.game_id
        and g.is_approved = true
        and g.is_active = true
        and g.is_available = true
    )
  );

-- Public read aggregated analytics totals (zero PII)
create policy "Public read aggregated game analytics"
  on public.game_analytics_daily for select
  using (true);

-- Note: Writes to submissions, games, import_logs, provider_configs, audit_logs,
-- and admin_settings are performed exclusively via the Node.js Express backend
-- using SUPABASE_SERVICE_ROLE_KEY (never exposed to browsers), enforcing
-- server-side validation, rate limiting, URL/origin checks, and admin auth.

-- -----------------------------------------------------------------------------
-- 11. SEED INITIAL CATEGORIES
-- -----------------------------------------------------------------------------
insert into public.categories (name, slug, description, icon, sort_order, is_active) values
  ('Action', 'action', 'Fast-paced reflexes, combat, and tactical rooftop chases.', 'Zap', 1, true),
  ('Adventure', 'adventure', 'Atmospheric exploration, quests, and storied worlds.', 'Compass', 2, true),
  ('Arcade', 'arcade', 'Instant-play score chasers and modern cabinet classics.', 'Gamepad2', 3, true),
  ('Puzzle', 'puzzle', 'Logic boards, optical beams, and spatial brain teasers.', 'Puzzle', 4, true),
  ('Racing', 'racing', 'High-speed circuits, drift arenas, and time trials.', 'Gauge', 5, true),
  ('Sports', 'sports', 'Competitive court, field, and precision skill games.', 'Trophy', 6, true),
  ('Strategy', 'strategy', 'Resource management, coastal sieges, and turn-based tactics.', 'Castle', 7, true),
  ('Simulation', 'simulation', 'Sandbox builders, physics toys, and system management.', 'Sliders', 8, true),
  ('Platformer', 'platformer', 'Precision jumping, momentum runs, and handcrafted levels.', 'Layers', 9, true),
  ('Multiplayer', 'multiplayer', 'Competitive and cooperative rooms played in the browser.', 'Users', 10, true),
  ('Casual', 'casual', 'Relaxing sessions built for quick five-minute breaks.', 'Coffee', 11, true),
  ('Educational', 'educational', 'Interactive challenges covering math, logic, and science.', 'BookOpen', 12, true)
on conflict (slug) do nothing;

-- Seed default provider registry entries
insert into public.provider_configs (provider, display_name, is_enabled, auto_approve, sync_interval_minutes, config) values
  ('gamearter', 'GameArter Catalog API', true, false, 360, '{"baseUrl": "https://www.gamearter.com/api/v1/catalog", "pageSize": 25}'::jsonb),
  ('gamepix', 'GamePix Catalog Feed', true, false, 360, '{"feedUrl": "https://feeds.gamepix.com/v2/json", "pageSize": 24}'::jsonb),
  ('developer_submission', 'Independent Developers', true, false, 0, '{"requiresReview": true}'::jsonb)
on conflict (provider) do nothing;

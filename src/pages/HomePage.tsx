import { ChevronLeft, ChevronRight, Play, Search, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { GameCard } from '../components/GameCard';
import { api } from '../lib/api';
import { updatePageSeo } from '../lib/seo';
import type { Category, Game, HomeShowcase, PaginatedResponse } from '../types';

interface HomePageProps {
  initialQuery?: string;
  initialCategory?: string;
  initialTag?: string;
  onSelectGame: (slug: string) => void;
  onNavigate: (path: string) => void;
}

export function HomePage({
  initialQuery = '',
  initialCategory = 'all',
  initialTag = '',
  onSelectGame,
  onNavigate,
}: HomePageProps) {
  const [showcase, setShowcase] = useState<HomeShowcase | null>(null);
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory || 'all');
  const [tag, setTag] = useState(initialTag);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [sort, setSort] = useState<'recent' | 'popular' | 'alpha' | 'featured'>('recent');
  const [page, setPage] = useState(1);

  const [catalog, setCatalog] = useState<PaginatedResponse<Game> | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [homeError, setHomeError] = useState<string | null>(null);

  useEffect(() => {
    updatePageSeo({
      title: 'VEXPLAY – Discover & Play Curated Browser Games',
      description:
        'Discover instant-play browser games on VEXPLAY. Search by genre, play authorized HTML5 titles directly in your browser, or submit your indie game.',
      path: '/',
    });
  }, []);

  useEffect(() => {
    setSearchInput(initialQuery);
    setDebouncedQuery(initialQuery);
    setCategory(initialCategory || 'all');
    setTag(initialTag);
    setPage(1);
  }, [initialQuery, initialCategory, initialTag]);

  // Debounce search input for scalable server-side querying
  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    api
      .getHomeShowcase()
      .then((data) => {
        if (!cancelled) {
          setShowcase(data);
          setHomeError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setHomeError(err instanceof Error ? err.message : 'Unable to load featured games.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const data = await api.getGames({
        q: debouncedQuery,
        category,
        tag,
        featured: featuredOnly,
        sort,
        page,
        limit: 12,
      });
      setCatalog(data);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Failed to load catalog.');
    } finally {
      setCatalogLoading(false);
    }
  }, [debouncedQuery, category, tag, featuredOnly, sort, page]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const featuredGames = showcase?.featured || [];
  const heroGame = featuredGames[activeHeroIdx] || featuredGames[0];
  const categories: Category[] = showcase?.categories || [];
  const hasFilters = Boolean(debouncedQuery || (category && category !== 'all') || tag || featuredOnly);

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setCategory('all');
    setTag('');
    setFeaturedOnly(false);
    setSort('recent');
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Featured Hero Showcase */}
      {homeError ? (
        <div className="mb-10 rounded-lg border border-red-500/30 bg-red-950/30 p-5 text-sm text-red-200">
          {homeError}
        </div>
      ) : heroGame ? (
        <section aria-label="Featured game spotlight" className="mb-12">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
            <div className="relative overflow-hidden rounded-xl border border-[#232833] bg-[#13161C] lg:col-span-9">
              <div className="relative aspect-[16/9] w-full lg:aspect-auto lg:h-[440px]">
                {heroGame.thumbnail_url ? (
                  <img
                    src={heroGame.thumbnail_url}
                    alt={heroGame.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-[#151A22]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/95 via-[#0B0D10]/45 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D10]/85 via-[#0B0D10]/30 to-transparent" />

                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 lg:p-10">
                  <p className="text-xs font-medium tracking-wide text-[#FF7338]">
                    Featured Spotlight
                  </p>
                  <h1 className="mt-2 max-w-2xl font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
                    {heroGame.title}
                  </h1>
                  <p className="mt-3 line-clamp-2 max-w-xl text-sm leading-relaxed text-[#D0D5DF] sm:text-base">
                    {heroGame.description}
                  </p>
                  <div className="mt-3 flex items-center gap-2 text-xs text-[#A5ACB9]">
                    <span>{heroGame.category?.name || 'Arcade'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{heroGame.developer_name}</span>
                  </div>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectGame(heroGame.slug)}
                      className="inline-flex items-center gap-2 rounded-md bg-[#FF5E1A] px-6 py-2.5 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#FF7338] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5E1A]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Play Now
                    </button>
                    <a
                      href="#catalog"
                      className="rounded-md border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/10"
                    >
                      Browse Catalog
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Side spotlight selector */}
            <div className="flex flex-col gap-2.5 lg:col-span-3">
              {featuredGames.slice(0, 4).map((g, idx) => {
                const selected = idx === activeHeroIdx;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setActiveHeroIdx(idx)}
                    className={`flex flex-1 items-center gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                      selected
                        ? 'border-[#FF5E1A]/70 bg-[#1A1E26]'
                        : 'border-[#232833] bg-[#13161C] hover:border-[#343B4A] hover:bg-[#171B23]'
                    }`}
                  >
                    <div className="h-14 w-20 shrink-0 overflow-hidden rounded bg-[#0B0D10]">
                      {g.thumbnail_url ? (
                        <img
                          src={g.thumbnail_url}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full bg-[#1C222D]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-sm font-semibold text-[#F5F7FA]">
                        {g.title}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-[#949BA8]">
                        {g.category?.name || 'Arcade'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        <div className="mb-12 h-[380px] animate-pulse rounded-xl border border-[#232833] bg-[#13161C]" />
      )}

      {/* Search & Category Discovery Toolbar */}
      <section id="catalog" className="scroll-mt-24">
        <div className="flex flex-col gap-4 border-b border-[#232833] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#F5F7FA]">
              Game Library
            </h2>
            <p className="mt-1 text-sm text-[#949BA8]">
              Search by title, developer, category, or tag across{' '}
              <span className="tabular-nums text-[#D0D5DF]">
                {showcase?.totalApproved ?? '—'}
              </span>{' '}
              approved browser games.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center md:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#949BA8]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search games, studios, tags..."
                aria-label="Search games"
                className="w-full rounded-md border border-[#232833] bg-[#13161C] py-2 pr-8 pl-9 text-sm text-[#F5F7FA] placeholder:text-[#737B8B] focus:border-[#FF5E1A] focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#949BA8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as 'recent' | 'popular' | 'alpha' | 'featured');
                setPage(1);
              }}
              aria-label="Sort games"
              className="rounded-md border border-[#232833] bg-[#13161C] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
            >
              <option value="recent">Recently Added</option>
              <option value="popular">Most Popular</option>
              <option value="alpha">Alphabetical (A–Z)</option>
              <option value="featured">Featured First</option>
            </select>
          </div>
        </div>

        {/* Database-driven category filter buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              category === 'all'
                ? 'bg-[#FF5E1A] text-[#0B0D10]'
                : 'bg-[#13161C] text-[#949BA8] hover:bg-[#1A1E26] hover:text-[#F5F7FA]'
            }`}
          >
            All Games
          </button>
          <button
            type="button"
            onClick={() => {
              setFeaturedOnly((v) => !v);
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              featuredOnly
                ? 'bg-[#F5F7FA] text-[#0B0D10]'
                : 'bg-[#13161C] text-[#949BA8] hover:bg-[#1A1E26] hover:text-[#F5F7FA]'
            }`}
          >
            Featured
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.slug);
                setPage(1);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat.slug
                  ? 'bg-[#FF5E1A] text-[#0B0D10]'
                  : 'bg-[#13161C] text-[#949BA8] hover:bg-[#1A1E26] hover:text-[#F5F7FA]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {tag && (
          <div className="mt-3 flex items-center gap-2 text-xs text-[#949BA8]">
            <span>Filtering by tag:</span>
            <span className="font-medium text-[#F5F7FA]">{tag}</span>
            <button
              type="button"
              onClick={() => setTag('')}
              className="text-[#FF7338] hover:underline"
            >
              Clear tag
            </button>
          </div>
        )}

        {/* Paginated Grid */}
        <div className="mt-6">
          {catalogError ? (
            <div className="rounded-lg border border-red-500/30 bg-red-950/30 p-6 text-center text-sm text-red-200">
              <p>{catalogError}</p>
              <button
                type="button"
                onClick={loadCatalog}
                className="mt-3 rounded-md bg-[#1A1E26] px-4 py-2 text-xs font-medium text-white hover:bg-[#232833]"
              >
                Retry
              </button>
            </div>
          ) : catalogLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="overflow-hidden rounded-lg border border-[#232833] bg-[#13161C]"
                >
                  <div className="aspect-[4/3] animate-pulse bg-[#1A1E26]" />
                  <div className="space-y-2 p-3.5">
                    <div className="h-4 w-2/3 animate-pulse rounded bg-[#1A1E26]" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-[#1A1E26]" />
                  </div>
                </div>
              ))}
            </div>
          ) : catalog && catalog.items.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {catalog.items.map((game) => (
                  <GameCard key={game.id} game={game} onSelect={onSelectGame} />
                ))}
              </div>

              {catalog.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-between border-t border-[#232833] pt-5 text-sm text-[#949BA8]">
                  <span className="tabular-nums">
                    Page {catalog.page} of {catalog.totalPages} ({catalog.total} games)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={catalog.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-md border border-[#232833] bg-[#13161C] px-3 py-1.5 text-xs font-medium text-[#F5F7FA] disabled:opacity-40 hover:bg-[#1A1E26]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={catalog.page >= catalog.totalPages}
                      onClick={() => setPage((p) => Math.min(catalog.totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-md border border-[#232833] bg-[#13161C] px-3 py-1.5 text-xs font-medium text-[#F5F7FA] disabled:opacity-40 hover:bg-[#1A1E26]"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-lg border border-[#232833] bg-[#13161C] p-10 text-center">
              <h3 className="font-display text-lg font-semibold text-[#F5F7FA]">
                No games match your filters
              </h3>
              <p className="mt-1 text-sm text-[#949BA8]">
                Try a different keyword or clear the active category filter.
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-md bg-[#FF5E1A] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#FF7338]"
                >
                  Reset Filters
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Trending & Recently Added Highlights (only when browsing home without search) */}
      {!hasFilters && showcase && (
        <>
          <section className="mt-16" aria-label="Trending games">
            <div className="flex items-end justify-between border-b border-[#232833] pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F5F7FA]">
                  Trending Now
                </h2>
                <p className="mt-1 text-xs text-[#949BA8]">
                  Ranked by live player launches and page views.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSort('popular');
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="text-sm font-medium text-[#FF7338] hover:underline"
              >
                Sort by popularity
              </button>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {showcase.trending.slice(0, 4).map((g) => (
                <GameCard key={`trend-${g.id}`} game={g} onSelect={onSelectGame} />
              ))}
            </div>
          </section>

          <section className="mt-14" aria-label="Recently added games">
            <div className="flex items-end justify-between border-b border-[#232833] pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F5F7FA]">
                  Recently Added
                </h2>
                <p className="mt-1 text-xs text-[#949BA8]">
                  Newly approved titles from synced providers and indie developers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/submit')}
                className="text-sm font-medium text-[#FF7338] hover:underline"
              >
                Submit your game
              </button>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {showcase.recent.slice(0, 4).map((g) => (
                <GameCard key={`recent-${g.id}`} game={g} onSelect={onSelectGame} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

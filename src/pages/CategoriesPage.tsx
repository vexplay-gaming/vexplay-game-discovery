import {
  BookOpen,
  Castle,
  Coffee,
  Compass,
  Gamepad2,
  Gauge,
  Layers,
  Puzzle,
  Sliders,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { useEffect, useState } from 'react';
import { GameCard } from '../components/GameCard';
import { api } from '../lib/api';
import { updatePageSeo } from '../lib/seo';
import type { Category, Game } from '../types';

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  Zap,
  Compass,
  Gamepad2,
  Puzzle,
  Gauge,
  Trophy,
  Castle,
  Sliders,
  Layers,
  Users,
  Coffee,
  BookOpen,
};

interface CategoriesPageProps {
  selectedSlug?: string;
  onNavigate: (path: string) => void;
  onSelectGame: (slug: string) => void;
}

export function CategoriesPage({ selectedSlug, onNavigate, onSelectGame }: CategoriesPageProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      api.getCategories(),
      selectedSlug ? api.getGames({ category: selectedSlug, limit: 24, sort: 'recent' }) : Promise.resolve(null),
    ])
      .then(([catRes, gamesRes]) => {
        if (cancelled) return;
        setCategories(catRes.items);
        setGames(gamesRes ? gamesRes.items : []);
        const activeCat = catRes.items.find((c) => c.slug === selectedSlug);
        updatePageSeo({
          title: activeCat
            ? `${activeCat.name} Browser Games – VEXPLAY`
            : 'Browse Game Categories – VEXPLAY',
          description: activeCat
            ? activeCat.description
            : 'Explore all database-driven game categories on VEXPLAY.',
          path: selectedSlug ? `/categories/${selectedSlug}` : '/categories',
        });
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load categories.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSlug]);

  const activeCategory = categories.find((c) => c.slug === selectedSlug);

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-[#232833] pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl">
          {activeCategory ? activeCategory.name : 'Game Categories'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#949BA8] sm:text-base">
          {activeCategory
            ? activeCategory.description
            : 'Browse instant-play browser games grouped dynamically from the catalog database.'}
        </p>
        {activeCategory && (
          <button
            type="button"
            onClick={() => onNavigate('/categories')}
            className="mt-3 text-sm font-medium text-[#FF7338] hover:underline"
          >
            View all categories
          </button>
        )}
      </div>

      {error ? (
        <div className="mt-6 rounded-lg border border-red-500/30 bg-red-950/30 p-5 text-sm text-red-200">
          {error}
        </div>
      ) : loading ? (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg border border-[#232833] bg-[#13161C]" />
          ))}
        </div>
      ) : activeCategory ? (
        <div className="mt-8">
          {games.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {games.map((g) => (
                <GameCard key={g.id} game={g} onSelect={onSelectGame} />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-[#232833] bg-[#13161C] p-10 text-center text-sm text-[#949BA8]">
              No approved games are listed in {activeCategory.name} yet.
            </div>
          )}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => {
            const Icon = ICONS[cat.icon] || Gamepad2;
            return (
              <a
                key={cat.id}
                href={`/categories/${cat.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/categories/${cat.slug}`);
                }}
                className="group flex items-start gap-4 rounded-lg border border-[#232833] bg-[#13161C] p-5 transition-colors hover:border-[#343B4A] hover:bg-[#171B23]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#1A1E26] text-[#FF7338]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-[#F5F7FA] group-hover:text-[#FF7338]">
                      {cat.name}
                    </h2>
                    <span className="font-mono text-xs tabular-nums text-[#949BA8]">
                      {cat.game_count ?? 0}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#949BA8]">
                    {cat.description}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

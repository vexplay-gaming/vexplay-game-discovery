import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GameCard } from '../components/GameCard';
import { GamePlayer } from '../components/GamePlayer';
import { api } from '../lib/api';
import { updatePageSeo } from '../lib/seo';
import type { Game } from '../types';

interface GameDetailPageProps {
  slug: string;
  onSelectGame: (slug: string) => void;
  onNavigate: (path: string) => void;
  onFilterTag: (tag: string) => void;
}

const PERMISSION_LABELS: Record<Game['distribution_permission'], string> = {
  authorized_api: 'Authorized Publisher API',
  authorized_feed: 'Authorized JSON Feed',
  developer_granted: 'Verified Developer Rights',
  internal_preview: 'VEXPLAY Preview Sandbox',
  supabase_hosted: 'VEXPLAY Hosted (Supabase Storage)',
  pending_verification: 'Pending Verification',
  revoked: 'Revoked',
};

export function GameDetailPage({ slug, onSelectGame, onNavigate, onFilterTag }: GameDetailPageProps) {
  const [game, setGame] = useState<Game | null>(null);
  const [related, setRelated] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .getGameBySlug(slug)
      .then((res) => {
        if (cancelled) return;
        setGame(res.game);
        setRelated(res.related);
        updatePageSeo({
          title: `${res.game.title} – Play on VEXPLAY`,
          description: res.game.description.slice(0, 155),
          path: `/games/${res.game.slug}`,
          game: res.game,
        });
        void api.trackEvent(res.game.slug, 'page_view');
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Game not found.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-6 w-36 animate-pulse rounded bg-[#1A1E26]" />
        <div className="mt-5 aspect-[16/9] w-full animate-pulse rounded-xl border border-[#232833] bg-[#13161C]" />
      </div>
    );
  }

  if (error || !game) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-20 text-center sm:px-6 lg:px-8">
        <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Game Unavailable</h1>
        <p className="mt-2 text-sm text-[#949BA8]">{error || 'This game could not be found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mt-6 rounded-md bg-[#FF5E1A] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#FF7338]"
        >
          Back to Library
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#949BA8] transition-colors hover:text-[#F5F7FA]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to library
      </button>

      <div className="mt-5">
        <GamePlayer
          game={game}
          onPlayClick={() => void api.trackEvent(game.slug, 'play_click')}
          onLaunch={() => void api.trackEvent(game.slug, 'game_launch')}
        />
      </div>

      {/* Game Info Grid */}
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#949BA8]">
            {game.category && (
              <a
                href={`/categories/${game.category.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/categories/${game.category!.slug}`);
                }}
                className="font-medium text-[#FF7338] hover:underline"
              >
                {game.category.name}
              </a>
            )}
            <span aria-hidden="true">·</span>
            <span>{game.developer_name}</span>
            <span aria-hidden="true">·</span>
            <span>{PERMISSION_LABELS[game.distribution_permission]}</span>
          </div>

          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl">
            {game.title}
          </h1>

          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#D0D5DF]">
            {game.description}
          </p>

          {game.controls && (
            <div className="mt-6 border-t border-[#232833] pt-5">
              <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">Controls</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#949BA8]">{game.controls}</p>
            </div>
          )}

          {game.tags.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#232833] pt-5">
              <span className="text-xs text-[#949BA8]">Tags:</span>
              {game.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onFilterTag(tag)}
                  className="text-xs font-medium text-[#D0D5DF] transition-colors hover:text-[#FF7338] hover:underline"
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Clean Specification Column */}
        <aside className="lg:col-span-4">
          <dl className="divide-y divide-[#232833] rounded-lg border border-[#232833] bg-[#13161C] text-sm">
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-[#949BA8]">Developer</dt>
              <dd className="text-right font-medium text-[#F5F7FA]">{game.developer_name}</dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-[#949BA8]">Category</dt>
              <dd className="text-right font-medium text-[#F5F7FA]">
                {game.category?.name || 'Arcade'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-[#949BA8]">Platforms</dt>
              <dd className="text-right font-medium text-[#F5F7FA]">
                {[game.platforms.desktop ? 'Desktop' : null, game.platforms.mobile ? 'Mobile' : null]
                  .filter(Boolean)
                  .join(', ') || 'Web'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-[#949BA8]">Provider</dt>
              <dd className="text-right font-mono text-xs text-[#D0D5DF]">{game.provider}</dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-[#949BA8]">Page views</dt>
              <dd className="text-right font-mono tabular-nums text-[#F5F7FA]">
                {game.page_views}
              </dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-[#949BA8]">Game launches</dt>
              <dd className="text-right font-mono tabular-nums text-[#F5F7FA]">
                {game.game_launches}
              </dd>
            </div>
          </dl>
        </aside>
      </div>

      {/* Related Games */}
      {related.length > 0 && (
        <section className="mt-16 border-t border-[#232833] pt-8">
          <h2 className="font-display text-xl font-bold text-[#F5F7FA]">Related Games</h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((r) => (
              <GameCard key={r.id} game={r} onSelect={onSelectGame} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

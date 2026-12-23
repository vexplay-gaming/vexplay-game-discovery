import { AlertTriangle, Maximize2, Minimize2, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { resolveBackendUrl } from '../lib/config';
import type { Game } from '../types';
import { GameCoverFallback } from './GameCoverFallback';

interface GamePlayerProps {
  game: Game;
  onPlayClick: () => void;
  onLaunch: () => void;
}

export function GamePlayer({ game, onPlayClick, onLaunch }: GamePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [launched, setLaunched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setLaunched(false);
    setLoading(false);
    setError(null);
    setThumbFailed(false);
  }, [game.id]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const isSafeEmbed = (() => {
    if (!game.is_available) return false;
    if (/^\/play\/[a-z0-9-]+$/.test(game.embed_url)) return true;
    if (/^\/game-host\/[a-zA-Z0-9_-]+\/versions\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9/_\-.]+$/.test(game.embed_url) && !game.embed_url.includes('..')) {
      return true;
    }
    try {
      const u = new URL(game.embed_url);
      return u.protocol === 'https:';
    } catch {
      return false;
    }
  })();

  const handleLaunch = () => {
    onPlayClick();
    if (!isSafeEmbed) {
      setError('This game is temporarily unavailable or its embed source failed verification.');
      return;
    }
    setError(null);
    setLoading(true);
    setLaunched(true);
    onLaunch();
  };

  const toggleFullscreen = async () => {
    if (!game.allow_fullscreen || !containerRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Fullscreen may be restricted in nested iframes
    }
  };

  const embedOriginLabel = game.embed_url.startsWith('/play/')
    ? 'VEXPLAY Sandbox'
    : game.embed_url.startsWith('/game-host/')
    ? `Supabase Storage${game.current_version ? ` (v${game.current_version})` : ''}`
    : (() => {
        try {
          const host = new URL(game.embed_url).hostname;
          return game.current_version ? `${host} (v${game.current_version})` : host;
        } catch {
          return 'Unverified origin';
        }
      })();

  return (
    <div className="overflow-hidden rounded-xl border border-[#232833] bg-[#0F1218]">
      <div
        ref={containerRef}
        className="relative aspect-[16/9] w-full bg-[#0B0D10]"
      >
        {!launched ? (
          <div className="relative flex h-full w-full items-center justify-center">
            {game.thumbnail_url && !thumbFailed ? (
              <img
                src={game.thumbnail_url}
                alt={game.title}
                referrerPolicy="no-referrer"
                onError={() => setThumbFailed(true)}
                className={`h-full w-full object-cover opacity-55 ${game.slug === 'iron-fjord' ? 'scale-[1.16]' : ''}`}
              />
            ) : (
              <div className="h-full w-full opacity-75">
                <GameCoverFallback
                  title={game.title}
                  categorySlug={game.category?.slug}
                  seed={game.slug}
                />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/90 via-[#0B0D10]/45 to-[#0B0D10]/30" />

            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                {game.title}
              </h2>
              {error ? (
                <div className="flex max-w-md items-center gap-2 rounded-md border border-red-500/40 bg-red-950/70 px-4 py-2.5 text-sm text-red-100">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleLaunch}
                  className="inline-flex items-center gap-2.5 rounded-md bg-[#FF5E1A] px-7 py-3 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#FF7338] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5E1A]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Play Now
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {loading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0B0D10]/95">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#232833] border-t-[#FF5E1A]" />
                <span className="text-sm text-[#949BA8]">Loading game runtime...</span>
              </div>
            )}
            <iframe
              key={reloadKey}
              src={resolveBackendUrl(game.embed_url)}
              title={game.title}
              sandbox={game.sandbox_policy || 'allow-scripts'}
              allow={game.allow_fullscreen ? 'fullscreen; gamepad' : 'gamepad'}
              allowFullScreen={game.allow_fullscreen}
              referrerPolicy="no-referrer"
              onLoad={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setError('The embedded game failed to load from its source.');
                setLaunched(false);
              }}
              className="h-full w-full border-0 bg-[#0B0D10]"
            />
          </>
        )}
      </div>

      {/* Player Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#232833] bg-[#13161C] px-4 py-2.5 text-xs text-[#949BA8]">
        <div className="flex items-center gap-2 truncate">
          <span>Source: {embedOriginLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px]">sandbox=&quot;{game.sandbox_policy || 'allow-scripts'}&quot;</span>
        </div>

        <div className="flex items-center gap-2">
          {launched && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setReloadKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-[#F5F7FA] transition-colors hover:bg-[#1E2430]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload
            </button>
          )}
          {game.allow_fullscreen && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-[#F5F7FA] transition-colors hover:bg-[#1E2430]"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  Exit Fullscreen
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  Fullscreen
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import type { Game } from '../types';
import { GameCoverFallback } from './GameCoverFallback';

interface GameCardProps {
  game: Game;
  onSelect: (slug: string) => void;
}

const isNewGame = (iso: string) => Date.now() - new Date(iso).getTime() < 1000 * 60 * 60 * 24 * 5;

export function GameCard({ game, onSelect }: GameCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(game.thumbnail_url) && !imgFailed;
  const fresh = isNewGame(game.created_at);
  // Slight edge crop specifically for generated asset with subtle outer frame
  const cropScale = game.slug === 'iron-fjord' ? 'scale-[1.18]' : 'group-hover:scale-[1.03]';

  return (
    <a
      href={`/games/${game.slug}`}
      onClick={(e) => {
        e.preventDefault();
        onSelect(game.slug);
      }}
      className="group flex flex-col overflow-hidden rounded-lg border border-[#232833] bg-[#13161C] transition-colors hover:border-[#343B4A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5E1A]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0F1218]">
        {showImage ? (
          <img
            src={game.thumbnail_url}
            alt={game.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`h-full w-full object-cover transition-transform duration-300 ease-out ${cropScale}`}
          />
        ) : (
          <GameCoverFallback
            title={game.title}
            categorySlug={game.category?.slug}
            seed={game.slug}
          />
        )}

        {(game.is_featured || fresh) && (
          <div className="pointer-events-none absolute top-2.5 left-2.5">
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-semibold tracking-wide ${
                game.is_featured
                  ? 'bg-[#FF5E1A] text-[#0B0D10]'
                  : 'bg-[#0B0D10]/85 text-[#F5F7FA] border border-white/15'
              }`}
            >
              {game.is_featured ? 'Featured' : 'New'}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-3.5">
        <h3 className="truncate font-display text-[15px] font-semibold text-[#F5F7FA] transition-colors group-hover:text-[#FF7338]">
          {game.title}
        </h3>
        <div className="mt-1 flex items-center gap-1.5 truncate text-xs text-[#949BA8]">
          <span className="truncate">{game.category?.name || 'Arcade'}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{game.developer_name}</span>
        </div>
      </div>
    </a>
  );
}

interface GameCoverFallbackProps {
  title: string;
  categorySlug?: string;
  seed?: string;
}

const PALETTES: Record<string, { bg1: string; bg2: string; accent: string; line: string }> = {
  action: { bg1: '#17131D', bg2: '#0D1117', accent: '#FF5E1A', line: '#31263B' },
  adventure: { bg1: '#131A17', bg2: '#0D1210', accent: '#D4A359', line: '#27352D' },
  arcade: { bg1: '#14171F', bg2: '#0B0D12', accent: '#FF6B2C', line: '#262D3B' },
  puzzle: { bg1: '#16161A', bg2: '#0C0D10', accent: '#F59E0B', line: '#2A2B33' },
  racing: { bg1: '#1B1412', bg2: '#0E0D0D', accent: '#FF5E1A', line: '#362721' },
  sports: { bg1: '#121820', bg2: '#0B0F14', accent: '#E5E9F0', line: '#253140' },
  strategy: { bg1: '#121821', bg2: '#0C1016', accent: '#64A2C9', line: '#253244' },
  simulation: { bg1: '#191712', bg2: '#0E0E0B', accent: '#EAB308', line: '#342F22' },
  platformer: { bg1: '#1A1418', bg2: '#0E0C10', accent: '#FF7338', line: '#352630' },
  multiplayer: { bg1: '#1A1315', bg2: '#0D0B0C', accent: '#F97316', line: '#382529' },
  casual: { bg1: '#171619', bg2: '#0E0E11', accent: '#E07A5F', line: '#312A2F' },
  educational: { bg1: '#111920', bg2: '#0B1015', accent: '#38BDF8', line: '#203342' },
};

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Architectural geometric SVG cover artwork used for games without external
 * thumbnails or if a remote image fails to load. Guarantees zero broken frames.
 */
export function GameCoverFallback({ title, categorySlug = 'arcade', seed }: GameCoverFallbackProps) {
  const palette = PALETTES[categorySlug] || PALETTES.arcade;
  const h = hashSeed(seed || title);
  const pattern = h % 3;
  const initials = title
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className="relative flex h-full w-full items-end overflow-hidden p-4 select-none"
      style={{
        background: `linear-gradient(135deg, ${palette.bg1} 0%, ${palette.bg2} 100%)`,
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 400 300"
        className="absolute inset-0 h-full w-full opacity-90"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id={`g-${h}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette.accent} stopOpacity="0.28" />
            <stop offset="100%" stopColor={palette.accent} stopOpacity="0" />
          </linearGradient>
        </defs>

        {pattern === 0 && (
          <>
            <line x1="0" y1="220" x2="400" y2="60" stroke={palette.line} strokeWidth="1.5" />
            <line x1="0" y1="260" x2="400" y2="100" stroke={palette.line} strokeWidth="1.5" />
            <circle cx="290" cy="115" r="78" fill={`url(#g-${h})`} />
            <circle cx="290" cy="115" r="52" fill="none" stroke={palette.accent} strokeOpacity="0.6" strokeWidth="2" />
            <rect x="64" y="64" width="110" height="110" fill="none" stroke={palette.line} strokeWidth="1.5" transform="rotate(15 119 119)" />
          </>
        )}

        {pattern === 1 && (
          <>
            {Array.from({ length: 6 }).map((_, i) => (
              <rect
                key={i}
                x={40 + i * 56}
                y={40 + (i % 2) * 32}
                width="42"
                height="160"
                rx="3"
                fill={i === h % 6 ? palette.accent : palette.line}
                fillOpacity={i === h % 6 ? '0.28' : '0.35'}
              />
            ))}
            <line x1="20" y1="180" x2="380" y2="180" stroke={palette.accent} strokeOpacity="0.7" strokeWidth="2" />
          </>
        )}

        {pattern === 2 && (
          <>
            <polygon points="200,34 345,150 200,266 55,150" fill="none" stroke={palette.line} strokeWidth="1.5" />
            <polygon points="200,72 302,150 200,228 98,150" fill={`url(#g-${h})`} stroke={palette.accent} strokeOpacity="0.55" strokeWidth="1.5" />
            <circle cx="200" cy="150" r="14" fill={palette.accent} fillOpacity="0.8" />
          </>
        )}
      </svg>

      <div className="relative z-10 flex w-full items-end justify-between gap-2">
        <span className="font-display text-3xl font-bold tracking-tight text-white/90">
          {initials || 'VX'}
        </span>
      </div>
    </div>
  );
}

import { Menu, X } from 'lucide-react';
import { useState } from 'react';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onPlayFeatured: () => void;
}

const NAV_LINKS = [
  { label: 'Discover', path: '/' },
  { label: 'Categories', path: '/categories' },
  { label: 'Submit Game', path: '/submit' },
  { label: 'Admin', path: '/admin' },
];

export function Header({ currentPath, onNavigate, onPlayFeatured }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) => {
    if (path === '/') return currentPath === '/' || currentPath.startsWith('/games/');
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  const go = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#232833] bg-[#0B0D10]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            go('/');
          }}
          className="font-display text-xl font-bold tracking-tight text-[#F5F7FA] transition-colors hover:text-white whitespace-nowrap shrink-0"
        >
          VEXPLAY
        </a>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
          {NAV_LINKS.map((link) => {
            const active = isActive(link.path);
            return (
              <a
                key={link.path}
                href={link.path}
                onClick={(e) => {
                  e.preventDefault();
                  go(link.path);
                }}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#F5F7FA]' : 'text-[#949BA8] hover:text-[#F5F7FA]'
                }`}
              >
                {link.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#FF5E1A]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onPlayFeatured}
            className="hidden rounded-md bg-[#FF5E1A] px-4 py-2 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#FF7338] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5E1A] sm:inline-flex whitespace-nowrap shrink-0"
          >
            Play Featured
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#232833] text-[#F5F7FA] hover:bg-[#1A1E26] md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className="border-t border-[#232833] bg-[#0F1217] px-4 py-3 md:hidden"
          aria-label="Mobile navigation"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.path}
                href={link.path}
                onClick={(e) => {
                  e.preventDefault();
                  go(link.path);
                }}
                className={`rounded-md px-3 py-2.5 text-sm font-medium ${
                  isActive(link.path)
                    ? 'bg-[#1A1E26] text-[#F5F7FA]'
                    : 'text-[#949BA8] hover:bg-[#151921] hover:text-[#F5F7FA]'
                }`}
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onPlayFeatured();
              }}
              className="mt-2 rounded-md bg-[#FF5E1A] px-4 py-2.5 text-sm font-semibold text-[#0B0D10]"
            >
              Play Featured
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}

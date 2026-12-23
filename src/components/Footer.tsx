interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const link = (label: string, path: string) => (
    <a
      href={path}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(path);
      }}
      className="text-sm text-[#949BA8] transition-colors hover:text-[#F5F7FA]"
    >
      {label}
    </a>
  );

  return (
    <footer className="mt-20 border-t border-[#232833] bg-[#0B0D10]">
      <div className="mx-auto flex max-w-[1360px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <span className="font-display text-base font-bold tracking-tight text-[#F5F7FA]">
            VEXPLAY
          </span>
          <p className="mt-1 text-xs text-[#949BA8]">
            Authorized browser game discovery and distribution platform.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          {link('Discover', '/')}
          {link('Categories', '/categories')}
          {link('Submit Game', '/submit')}
          {link('Admin', '/admin')}
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-[#949BA8] transition-colors hover:text-[#F5F7FA]"
          >
            Sitemap
          </a>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-[#949BA8] transition-colors hover:text-[#F5F7FA]"
          >
            Robots
          </a>
        </div>
      </div>
    </footer>
  );
}

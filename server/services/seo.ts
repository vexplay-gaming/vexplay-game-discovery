import { appConfig } from '../config.ts';
import { getStore } from '../db/store.ts';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildRobotsTxt(baseUrl?: string): string {
  const origin = (baseUrl || appConfig.appUrl).replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export async function buildSitemapXml(baseUrl?: string): Promise<string> {
  const origin = (baseUrl || appConfig.appUrl).replace(/\/+$/, '');
  const store = getStore();
  const [categories, gamesResult] = await Promise.all([
    store.listCategories(false),
    store.queryGames({ page: 1, limit: 1000, includeUnapproved: false, sort: 'recent' }),
  ]);

  const urls: Array<{ loc: string; lastmod?: string; priority: string }> = [
    { loc: `${origin}/`, priority: '1.0' },
    { loc: `${origin}/categories`, priority: '0.8' },
    { loc: `${origin}/submit`, priority: '0.6' },
  ];

  for (const cat of categories) {
    urls.push({ loc: `${origin}/categories/${encodeURIComponent(cat.slug)}`, priority: '0.7' });
  }

  for (const game of gamesResult.items) {
    // Only index approved, available games with meaningful descriptions
    if (game.is_approved && game.is_active && game.is_available && game.description.trim().length >= 20) {
      urls.push({
        loc: `${origin}/games/${encodeURIComponent(game.slug)}`,
        lastmod: game.updated_at.slice(0, 10),
        priority: game.is_featured ? '0.9' : '0.8',
      });
    }
  }

  const body = urls
    .map(
      (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''}
    <priority>${u.priority}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/**
 * Injects game-specific SEO metadata, canonical link, OpenGraph, and Schema.org
 * VideoGame JSON-LD when serving `/games/:slug` from Express in production.
 */
export async function injectGameSeoMeta(html: string, slug: string, origin: string): Promise<string> {
  const game = await getStore().getGameBySlug(slug, false);
  if (!game) return html;

  const title = `${game.title} – Play Free on VEXPLAY`;
  const description = game.description.slice(0, 155);
  const canonical = `${origin.replace(/\/+$/, '')}/games/${encodeURIComponent(game.slug)}`;

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: game.title,
    description,
    url: canonical,
    genre: game.category?.name || 'Browser Game',
    playMode: game.category?.slug === 'multiplayer' ? 'MultiPlayer' : 'SinglePlayer',
    applicationCategory: 'Game',
    operatingSystem: 'Web Browser',
    author: {
      '@type': 'Organization',
      name: game.developer_name,
    },
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  }).replace(/</g, '\\u003c');

  return html
    .replace(/<title>.*?<\/title>/, `<title>${escapeHtmlAttr(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${escapeHtmlAttr(description)}" />\n    <link rel="canonical" href="${escapeHtmlAttr(canonical)}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${escapeHtmlAttr(title)}" />\n    <meta property="og:url" content="${escapeHtmlAttr(canonical)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`
    )
    .replace(
      '</head>',
      `    <script type="application/ld+json">${jsonLd}</script>\n  </head>`
    );
}

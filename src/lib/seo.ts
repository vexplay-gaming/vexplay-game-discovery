import type { Game } from '../types';

function setMeta(selector: string, attribute: string, value: string, createTag?: () => HTMLElement) {
  let el = document.head.querySelector(selector) as HTMLElement | null;
  if (!el && createTag) {
    el = createTag();
    document.head.appendChild(el);
  }
  if (el) el.setAttribute(attribute, value);
}

export function updatePageSeo(params: {
  title: string;
  description: string;
  path?: string;
  game?: Game | null;
}) {
  const origin = window.location.origin;
  const fullPath = params.path || window.location.pathname;
  const canonicalUrl = `${origin}${fullPath}`;

  document.title = params.title;
  setMeta('meta[name="description"]', 'content', params.description);
  setMeta('meta[property="og:title"]', 'content', params.title);
  setMeta('meta[property="og:description"]', 'content', params.description);
  setMeta('meta[property="og:url"]', 'content', canonicalUrl, () => {
    const m = document.createElement('meta');
    m.setAttribute('property', 'og:url');
    return m;
  });
  setMeta('meta[name="twitter:title"]', 'content', params.title);
  setMeta('meta[name="twitter:description"]', 'content', params.description);
  setMeta('link[rel="canonical"]', 'href', canonicalUrl, () => {
    const l = document.createElement('link');
    l.setAttribute('rel', 'canonical');
    return l;
  });

  // Update dynamic VideoGame JSON-LD cleanly
  const existingLd = document.head.querySelector('#vexplay-dynamic-jsonld');
  if (existingLd) existingLd.remove();

  if (params.game) {
    const script = document.createElement('script');
    script.id = 'vexplay-dynamic-jsonld';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      name: params.game.title,
      description: params.game.description.slice(0, 160),
      url: canonicalUrl,
      genre: params.game.category?.name || 'Browser Game',
      applicationCategory: 'Game',
      operatingSystem: 'Web Browser',
      author: {
        '@type': 'Organization',
        name: params.game.developer_name,
      },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    });
    document.head.appendChild(script);
  }
}

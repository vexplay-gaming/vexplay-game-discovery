declare global {
  interface Window {
    __VEXPLAY_CONFIG__?: {
      API_BASE_URL?: string;
    };
  }
}

function normalizeApiBaseUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    // Preserve optional subpath (e.g. https://api.example.com/vexplay) without trailing slash
    const path = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${path === '/' ? '' : path}`;
  } catch {
    return '';
  }
}

/**
 * Configurable backend API base URL (noconfig Express backend).
 * Resolution order:
 * 1. Runtime config injected at container startup via /config.js (Cloud Run env var `API_BASE_URL`)
 * 2. Build-time Vite env var `VITE_API_BASE_URL`
 * 3. Empty string (same-origin fallback for local dev / AI Studio preview)
 */
export const API_BASE_URL: string = normalizeApiBaseUrl(
  (typeof window !== 'undefined' ? window.__VEXPLAY_CONFIG__?.API_BASE_URL : undefined) ||
    import.meta.env.VITE_API_BASE_URL
);

/**
 * Builds a full API request URL targeting the configured backend origin.
 */
export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

/**
 * Resolves backend-hosted playback paths (`/play/...`, `/game-host/...`) against
 * `API_BASE_URL` when the frontend and backend run on separate origins.
 * External HTTPS URLs and frontend asset paths (`/src/assets/...`) pass through unchanged.
 */
export function resolveBackendUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('/play/') || url.startsWith('/game-host/') || url.startsWith('/api/')) {
    return API_BASE_URL ? `${API_BASE_URL}${url}` : url;
  }
  return url;
}

import { NextFunction, Request, Response } from 'express';
import { appConfig } from '../config.ts';

const ALLOWED_METHODS = 'GET, POST, PATCH, PUT, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type, Authorization, Accept, X-Requested-With';

function normalizeOrigin(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function isOriginAllowed(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  const normalized = normalizeOrigin(originHeader);
  if (!normalized) return false;
  return appConfig.corsAllowedOrigins.includes(normalized);
}

/**
 * Exact-origin CORS allowlist middleware for cross-origin Cloud Run frontend -> noconfig backend requests.
 * - Never emits wildcard Access-Control-Allow-Origin: * on authenticated routes.
 * - Always adds Vary: Origin for safe CDN/proxy caching.
 * - Short-circuits OPTIONS preflight with 204 before auth & rate-limiting middleware.
 */
export function apiCorsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const originHeader = req.headers.origin;
  res.append('Vary', 'Origin');

  if (originHeader && isOriginAllowed(originHeader)) {
    res.setHeader('Access-Control-Allow-Origin', originHeader);
    res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
    res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    if (originHeader && !isOriginAllowed(originHeader)) {
      res.status(403).json({ error: 'Origin is not allowed by CORS policy.' });
      return;
    }
    res.status(204).end();
    return;
  }

  next();
}

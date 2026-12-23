import net from 'net';
import { appConfig } from '../config.ts';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
  '169.254.169.254',
]);

export function sanitizePlainText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    // Strip HTML tags & script blocks safely without executing anything
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    // Strip null bytes & control chars except basic whitespace
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeMultilineText(input: unknown, maxLength = 3000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function slugify(input: string): string {
  const cleaned = sanitizePlainText(input, 120)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || 'untitled-game';
}

export function isPrivateOrReservedIp(hostname: string): boolean {
  const bare = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (BLOCKED_HOSTNAMES.has(bare)) return true;

  const ipVersion = net.isIP(bare);
  if (ipVersion === 4) {
    const parts = bare.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (bare === '::1' || bare === '::') return true;
    if (bare.startsWith('fe80:') || bare.startsWith('fc') || bare.startsWith('fd')) return true;
    if (bare.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(bare.slice(7));
    }
  }

  return false;
}

export interface UrlValidationResult {
  valid: boolean;
  normalized?: string;
  origin?: string;
  reason?: string;
}

/**
 * Validates thumbnail URLs (allows local `/src/assets/...` or safe public `https://` / `http://`).
 */
export function validateThumbnailUrl(raw: unknown): UrlValidationResult {
  if (typeof raw !== 'string') return { valid: false, reason: 'Thumbnail URL must be a string.' };
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, normalized: '' };

  // Allow safe root-relative app asset paths (no protocol-relative //)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    if (/^\/[a-zA-Z0-9/_\-.]+$/.test(trimmed)) {
      return { valid: true, normalized: trimmed, origin: 'same-origin' };
    }
    return { valid: false, reason: 'Invalid relative asset path.' };
  }

  return validatePublicHttpUrl(trimmed, 'Thumbnail URL');
}

/**
 * Validates an external public HTTP/HTTPS URL and blocks SSRF targets.
 */
export function validatePublicHttpUrl(raw: unknown, label = 'URL'): UrlValidationResult {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { valid: false, reason: `${label} is required.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 2048) {
    return { valid: false, reason: `${label} exceeds maximum length.` };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: `${label} is not a valid URL.` };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: `${label} must use https:// or http://.` };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: `${label} must not contain embedded credentials.` };
  }

  if (isPrivateOrReservedIp(parsed.hostname)) {
    return { valid: false, reason: `${label} cannot point to a private or loopback host.` };
  }

  return { valid: true, normalized: parsed.toString(), origin: parsed.origin.toLowerCase() };
}

/**
 * Validates a game embed URL against the authorized embed origin allowlist.
 * Also allows same-origin built-in sandboxed games under `/play/<slug>`.
 */
export function validateEmbedUrl(
  raw: unknown,
  options?: { allowUnlistedForPendingSubmission?: boolean }
): UrlValidationResult & { isAllowlisted?: boolean } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { valid: false, reason: 'Embed URL is required.' };
  }
  const trimmed = raw.trim();

  // Built-in same-origin sandboxed game route or Supabase Storage game-host relay (strictly NO allow-same-origin)
  if (/^\/play\/[a-z0-9-]+$/.test(trimmed)) {
    return { valid: true, normalized: trimmed, origin: 'same-origin', isAllowlisted: true };
  }
  if (/^\/game-host\/[a-zA-Z0-9_-]+\/versions\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9/_\-.]+$/.test(trimmed) && !trimmed.includes('..')) {
    return { valid: true, normalized: trimmed, origin: 'same-origin', isAllowlisted: true };
  }

  const baseCheck = validatePublicHttpUrl(trimmed, 'Embed URL');
  if (!baseCheck.valid || !baseCheck.origin || !baseCheck.normalized) {
    return baseCheck;
  }

  const parsed = new URL(baseCheck.normalized);
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'External game embed URLs must use HTTPS.' };
  }

  const allowed = [...appConfig.allowedEmbedOrigins];
  if (appConfig.gamesHostOrigin) {
    allowed.push(appConfig.gamesHostOrigin);
  }
  const isAllowlisted = allowed.some((allowedOrigin) => {
    try {
      const target = new URL(allowedOrigin);
      return baseCheck.origin === target.origin.toLowerCase();
    } catch {
      return false;
    }
  });

  if (!isAllowlisted && !options?.allowUnlistedForPendingSubmission) {
    return {
      valid: false,
      isAllowlisted: false,
      reason: `Embed origin "${baseCheck.origin}" is not in the authorized allowlist.`,
    };
  }

  return {
    valid: true,
    normalized: baseCheck.normalized,
    origin: baseCheck.origin,
    isAllowlisted,
  };
}

/**
 * Returns the minimal required iframe sandbox policy for a game embed URL.
 * Same-origin procedural games and /game-host/ relay frames ONLY receive
 * `allow-scripts allow-pointer-lock` (never `allow-same-origin`, preventing
 * uploaded games from reading VEXPLAY cookies, admin tokens, or localStorage).
 */
export function deriveSandboxPolicy(embedUrl: string, requested?: string): string {
  if (embedUrl.startsWith('/play/') || embedUrl.startsWith('/game-host/')) {
    return 'allow-scripts allow-pointer-lock';
  }
  const allowedTokens = new Set([
    'allow-scripts',
    'allow-same-origin',
    'allow-pointer-lock',
    'allow-forms',
    'allow-popups',
    'allow-popups-to-escape-sandbox',
  ]);
  if (requested && requested.trim()) {
    const tokens = requested
      .split(/\s+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => allowedTokens.has(t));
    if (tokens.length > 0) {
      return Array.from(new Set(tokens)).join(' ');
    }
  }
  return 'allow-scripts allow-same-origin allow-pointer-lock';
}

export function sanitizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    if (typeof raw === 'string') {
      return sanitizeTags(raw.split(','));
    }
    return [];
  }
  const unique = new Set<string>();
  for (const item of raw) {
    const cleaned = sanitizePlainText(item, 32).toLowerCase();
    if (cleaned && /^[a-z0-9][a-z0-9 -]*$/.test(cleaned)) {
      unique.add(cleaned);
    }
    if (unique.size >= 8) break;
  }
  return Array.from(unique);
}

export function mapCategoryAlias(raw: string): string {
  const s = raw.toLowerCase().trim();
  const map: Record<string, string> = {
    action: 'action',
    shooter: 'action',
    fighting: 'action',
    battle: 'action',
    airplane: 'action',
    tanks: 'action',
    zombie: 'action',
    fps: 'action',
    adventure: 'adventure',
    rpg: 'adventure',
    exploration: 'adventure',
    arcade: 'arcade',
    retro: 'arcade',
    classic: 'arcade',
    puzzle: 'puzzle',
    logic: 'puzzle',
    match3: 'puzzle',
    'match-3': 'puzzle',
    mahjong: 'puzzle',
    memory: 'puzzle',
    '2048': 'puzzle',
    'bubble-shooter': 'arcade',
    breakout: 'arcade',
    skill: 'arcade',
    racing: 'racing',
    driving: 'racing',
    cars: 'racing',
    sports: 'sports',
    football: 'sports',
    soccer: 'sports',
    basketball: 'sports',
    strategy: 'strategy',
    'time-management-and-strategy': 'strategy',
    tower: 'strategy',
    'tower-defense': 'strategy',
    board: 'strategy',
    card: 'strategy',
    cards: 'strategy',
    simulation: 'simulation',
    sim: 'simulation',
    management: 'simulation',
    farming: 'simulation',
    building: 'simulation',
    idle: 'simulation',
    tamagotchi: 'simulation',
    cooking: 'simulation',
    platformer: 'platformer',
    'jump-and-run': 'platformer',
    jump: 'platformer',
    runner: 'platformer',
    multiplayer: 'multiplayer',
    io: 'multiplayer',
    '.io': 'multiplayer',
    casual: 'casual',
    hypercasual: 'casual',
    'hyper-casual': 'casual',
    cats: 'casual',
    girls: 'casual',
    'make-up': 'casual',
    'dress-up': 'casual',
    educational: 'educational',
    quiz: 'educational',
    trivia: 'educational',
    math: 'educational',
    word: 'educational',
  };
  return map[s] || 'arcade';
}

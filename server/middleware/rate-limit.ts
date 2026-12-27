import type { RequestHandler } from 'express';

const noopLimiter: RequestHandler = (_req, _res, next) => next();

export const publicApiLimiter: RequestHandler = noopLimiter;
export const analyticsLimiter: RequestHandler = noopLimiter;
export const submissionLimiter: RequestHandler = noopLimiter;
export const adminActionLimiter: RequestHandler = noopLimiter;
export const uploadLimiter: RequestHandler = noopLimiter;

// Lightweight in-memory brute-force safeguard on admin login/setup (no external package dependency)
const AUTH_WINDOW_MS = 15 * 60_000;
const AUTH_MAX_ATTEMPTS = 100;
const authAttempts = new Map<string, { count: number; resetAt: number }>();

export const authLimiter: RequestHandler = (req, res, next) => {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const entry = authAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    if (authAttempts.size > 5000) {
      for (const [k, v] of authAttempts) {
        if (now > v.resetAt) authAttempts.delete(k);
      }
    }
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > AUTH_MAX_ATTEMPTS) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait and try again.' });
    return;
  }
  next();
};



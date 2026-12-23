import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';

const noopLimiter: RequestHandler = (_req, _res, next) => next();

export const publicApiLimiter: RequestHandler = noopLimiter;
export const analyticsLimiter: RequestHandler = noopLimiter;
export const submissionLimiter: RequestHandler = noopLimiter;
export const adminActionLimiter: RequestHandler = noopLimiter;
export const uploadLimiter: RequestHandler = noopLimiter;

// Keep a light brute-force safeguard on admin login and first-run setup only
export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: { error: 'Too many sign-in attempts. Please wait and try again.' },
});


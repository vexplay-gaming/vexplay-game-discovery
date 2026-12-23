import { Router } from 'express';
import { z } from 'zod';
import {
  AuthedRequest,
  claimInitialAdmin,
  getAuthStatus,
  loginAdmin,
  requireAdmin,
} from '../middleware/admin-auth.ts';
import { authLimiter } from '../middleware/rate-limit.ts';

const router = Router();

const setupSchema = z.object({
  email: z.string().email('Enter a valid admin email address.').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const loginSchema = z.object({
  password: z.string().min(1, 'Password or passcode is required.').max(128),
});

router.get('/status', async (_req, res) => {
  const status = await getAuthStatus();
  res.json(status);
});

router.post('/setup', authLimiter, async (req, res) => {
  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup input.' });
    return;
  }
  try {
    const result = await claimInitialAdmin(parsed.data.password, parsed.data.email);
    res.status(201).json(result);
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Setup already completed.' });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login input.' });
    return;
  }
  const result = await loginAdmin(parsed.data.password);
  if (!result) {
    res.status(401).json({ error: 'Incorrect administrator passcode or password.' });
    return;
  }
  res.json(result);
});

router.get('/me', requireAdmin, (req: AuthedRequest, res) => {
  res.json({ actor: req.adminActor, role: 'admin' });
});

router.post('/logout', (_req, res) => {
  res.json({ ok: true });
});

export default router;

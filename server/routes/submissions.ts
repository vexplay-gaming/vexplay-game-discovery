import { Router } from 'express';
import { z } from 'zod';
import { getStore } from '../db/store.ts';
import { submissionLimiter } from '../middleware/rate-limit.ts';
import {
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeTags,
  validateEmbedUrl,
  validateThumbnailUrl,
} from '../services/game-validation.ts';

const router = Router();

const submissionSchema = z.object({
  developer_name: z.string().trim().min(2, 'Developer or studio name is required.').max(100),
  developer_email: z.string().trim().email('Please provide a valid contact email.').max(160),
  game_title: z.string().trim().min(2, 'Game title is required.').max(120),
  game_description: z.string().trim().min(20, 'Description must be at least 20 characters.').max(2000),
  category_slug: z.string().trim().min(1, 'Please select a category.').max(60),
  tags: z.string().max(240).optional().default(''),
  thumbnail_url: z.string().trim().max(1000).optional().default(''),
  embed_url: z.string().trim().min(1, 'An authorized HTTPS embed URL is required.').max(1000),
  permission_confirmation: z.literal(true, {
    error: 'You must confirm ownership or authorized distribution rights.',
  }),
});

router.post('/', submissionLimiter, async (req, res) => {
  const parsed = submissionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid submission fields.' });
    return;
  }

  const embedCheck = validateEmbedUrl(parsed.data.embed_url, {
    allowUnlistedForPendingSubmission: true,
  });
  if (!embedCheck.valid || !embedCheck.normalized) {
    res.status(400).json({ error: embedCheck.reason || 'Embed URL must be a valid public HTTPS URL.' });
    return;
  }

  const thumbCheck = validateThumbnailUrl(parsed.data.thumbnail_url);
  if (!thumbCheck.valid) {
    res.status(400).json({ error: thumbCheck.reason || 'Invalid thumbnail URL.' });
    return;
  }

  try {
    const store = getStore();
    const category = await store.getCategoryBySlug(parsed.data.category_slug.toLowerCase());
    if (!category) {
      res.status(400).json({ error: 'Selected category was not found.' });
      return;
    }

    const created = await store.createSubmission({
      developer_name: sanitizePlainText(parsed.data.developer_name, 100),
      developer_email: sanitizePlainText(parsed.data.developer_email, 160).toLowerCase(),
      game_title: sanitizePlainText(parsed.data.game_title, 120),
      game_description: sanitizeMultilineText(parsed.data.game_description, 2000),
      category_id: category.id,
      tags: sanitizeTags(parsed.data.tags),
      thumbnail_url: thumbCheck.normalized || '',
      embed_url: embedCheck.normalized,
      permission_confirmation: true,
    });

    res.status(201).json({
      submission: {
        tracking_code: created.tracking_code,
        game_title: created.game_title,
        status: created.status,
        origin_allowlisted: Boolean(embedCheck.isAllowlisted),
        submitted_at: created.submitted_at,
      },
      message:
        'Submission received and added to the review queue. Games are published only after admin verification.',
    });
  } catch (err) {
    console.error('[POST /api/submissions]', err);
    res.status(500).json({ error: 'Failed to save your submission.' });
  }
});

router.get('/status', async (req, res) => {
  const code = sanitizePlainText(req.query.code, 24).toUpperCase();
  if (!code || !/^VP-[A-Z0-9]{4,12}$/.test(code)) {
    res.status(400).json({ error: 'Enter a valid tracking code (example: VP-1A2B3C4D).' });
    return;
  }

  try {
    const sub = await getStore().getSubmissionByTrackingCode(code);
    if (!sub) {
      res.status(404).json({ error: 'No submission found for that tracking code.' });
      return;
    }
    // Never expose developer email publicly on status lookup
    res.json({
      tracking_code: sub.tracking_code,
      game_title: sub.game_title,
      developer_name: sub.developer_name,
      status: sub.status,
      review_notes: sub.review_notes,
      submitted_at: sub.submitted_at,
      reviewed_at: sub.reviewed_at,
    });
  } catch (err) {
    console.error('[GET /api/submissions/status]', err);
    res.status(500).json({ error: 'Unable to check submission status.' });
  }
});

export default router;

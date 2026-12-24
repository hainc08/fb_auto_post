import { Router, Response } from 'express';
import { z } from 'zod';
import { AuthRequest, authenticate } from '../middleware/auth.middleware';
import { asyncHandler, createError } from '../middleware/error.middleware';
import { getSettings } from '../lib/settings';
import { briefSchema } from '../lib/prompt-suggest';
import { generateWithFormat } from '../services/ai.service';
import { applyPrompt, COMMON_FORMAT, countWrittenPosts, restorePrompt, suggestPrompt } from '../services/prompt-suggest.service';
import { domainFields, domainView, expectedUpdatedAt, formatFields, ownedDomain, refuseStale } from './domains.routes';

/** "AI gợi ý prompt" (mounted at /api/domains). Suggesting and trying save nothing; only apply and restore write. */
const router = Router();
router.use(authenticate);

const bundleFields = {
  writingPrompt: domainFields.writingPrompt.unwrap(),
  imageGuide: domainFields.imageGuide.unwrap(),
  defaultHashtags: domainFields.defaultHashtags.unwrap(),
  instructions: formatFields.instructions,
  example: z.string().trim().max(4000, 'Bài mẫu tối đa 4.000 ký tự.').default(''),
};

async function geminiOf(userId: string) {
  const settings = await getSettings(userId);
  if (!settings.geminiApiKey) throw createError(400, 'Chưa có Gemini API key — nhập trong Cài đặt.', { code: 'NO_GEMINI_KEY' });
  return { apiKey: settings.geminiApiKey, model: settings.geminiModel };
}

router.post(
  '/prompt-suggestion',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { name, brief } = z.object({ name: domainFields.name, brief: briefSchema }).parse(req.body);
    res.json({ success: true, data: await suggestPrompt(await geminiOf(req.user!.id), name, brief) });
  })
);

router.post(
  '/prompt-trial',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { name, idea, instructions, example, ...domain } = z
      .object({ name: domainFields.name, idea: z.string().trim().min(1, 'Nhập ý tưởng để thử.').max(500), ...bundleFields })
      .parse(req.body);
    const { caption, hashtags } = await generateWithFormat({
      gemini: await geminiOf(req.user!.id),
      domain: { name, ...domain },
      format: { name: COMMON_FORMAT, instructions, example, length: 'MEDIUM', withImage: false, legacyPrompt: false },
      idea,
    });
    res.json({ success: true, data: { post: caption, hashtags } });
  })
);

router.post(
  '/:id/prompt-apply',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { brief, expectedUpdatedAt: expected, ...bundle } = z.object({ ...bundleFields, brief: briefSchema, expectedUpdatedAt }).parse(req.body);
    const domain = await ownedDomain(req.params.id, req.user!.id);
    refuseStale(domain, expected);
    const updated = await applyPrompt(domain, bundle, brief);
    res.json({ success: true, data: { domain: domainView(updated), writtenPosts: await countWrittenPosts(domain.id) } });
  })
);

router.post(
  '/:id/prompt-restore',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { domain, formatRestored } = await restorePrompt(await ownedDomain(req.params.id, req.user!.id));
    res.json({ success: true, data: { domain: domainView(domain), formatRestored } });
  })
);

export default router;

import express, { Router } from 'express';
import cors from 'cors';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { config } from './config';
import { logger } from './utils/logger';
import { asyncHandler, createError, errorHandler, notFoundHandler } from './middleware/error.middleware';
import { csrfGuard } from './middleware/auth.middleware';
import { safeEqual } from './lib/crypto';
import { cronStatus } from './lib/cron-status';
import { APP_VERSION } from './lib/version';
import * as reelCheck from './lib/reel/self-check';
import authRoutes from './routes/auth.routes';
import adminRoutes from './routes/admin.routes';
import pagesRoutes from './routes/pages.routes';
import templatesRoutes from './routes/templates.routes';
import domainsRoutes from './routes/domains.routes';
import domainPromptsRoutes from './routes/domain-prompts.routes';
import productsRoutes from './routes/products.routes';
import telegramRoutes from './routes/telegram.routes';
import telegramWebhookRoutes from './routes/telegram-webhook.routes';
import formatsRoutes from './routes/formats.routes';
import postsRoutes from './routes/posts.routes';
import commentsRoutes from './routes/comments.routes';
import commentsHubRoutes from './routes/comments-hub.routes';
import reelRoutes from './routes/reel.routes';
import firstCommentRoutes from './routes/first-comment.routes';
import schedulesRoutes from './routes/schedules.routes';
import analyticsRoutes from './routes/analytics.routes';
import settingsRoutes from './routes/settings.routes';
import imagesRoutes from './routes/images.routes';
import videosRoutes from './routes/videos.routes';
import { getWorker } from './services/scheduler.service';
import { countDueJobs, workerStatus } from './lib/job-queue';

/** Every API router and its mount path (the isolation test walks this list). */
export const API_ROUTERS: ReadonlyArray<readonly [string, Router]> = [
  ['/api/auth', authRoutes],
  ['/api/admin', adminRoutes],
  ['/api/pages', pagesRoutes],
  ['/api/templates', templatesRoutes],
  ['/api/domains', domainsRoutes],
  ['/api/domains', domainPromptsRoutes],
  ['/api/products', productsRoutes],
  ['/api/telegram', telegramRoutes],
  ['/api/formats', formatsRoutes],
  ['/api/posts', postsRoutes],
  ['/api/posts', commentsRoutes],
  ['/api/posts', reelRoutes],
  ['/api/posts', firstCommentRoutes],
  ['/api/comments', commentsHubRoutes],
  ['/api/schedules', schedulesRoutes],
  ['/api/analytics', analyticsRoutes],
  ['/api/settings', settingsRoutes],
  ['/api/images', imagesRoutes],
  ['/api/videos', videosRoutes],
];

export function createApp() {
  const app = express();

  // Behind the hosting proxy (HTTPS terminated upstream)
  app.set('trust proxy', 1);

  app.use(cors({ origin: [config.clientUrl, 'http://localhost:5173', 'http://localhost:3000'], credentials: true }));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Request logging
  app.use((req, _res, next) => {
    logger.debug(`${req.method} ${req.path}`, { ip: req.ip, userAgent: req.headers['user-agent']?.substring(0, 50) });
    next();
  });

  app.get(
    '/health',
    asyncHandler(async (_req, res) => {
      res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        version: APP_VERSION,
        env: config.env,
        // Is the background worker alive? A growing dueJobs count means it is not.
        worker: workerStatus,
        dueJobs: await countDueJobs().catch(() => null),
      });
    })
  );

  /** /cron/* routes are opened with CRON_SECRET (header x-cron-secret or ?key=) */
  const assertCronKey = (req: express.Request) => {
    const secret = process.env.CRON_SECRET;
    if (!secret) throw createError(404, 'Cron routes are disabled (CRON_SECRET not set)');
    const given = String(req.get('x-cron-secret') ?? req.query.key ?? '');
    if (!given || !safeEqual(given, secret)) throw createError(401, 'Invalid cron key');
  };

  // Hostinger may put the app to sleep when nobody visits it; a cron job calling
  // this every minute wakes it and runs whatever is due (scheduled posts…).
  //   curl -fsS "https://<domain>/cron/tick?key=<CRON_SECRET>"
  app.all(
    '/cron/tick',
    asyncHandler(async (req, res) => {
      assertCronKey(req);
      cronStatus.lastTickAt = new Date();

      const worker = getWorker();
      if (!worker) throw createError(503, 'Worker not running');
      const processed = await worker.drain(45_000);
      res.json({ ok: true, processed, dueJobs: await countDueJobs() });
    })
  );

  // After a deploy: can this host make Reels? Renders one sample with the real voice service and FFmpeg.
  //   curl -fsS "https://<domain>/cron/reel-check?key=<CRON_SECRET>"            → JSON report
  //   open "https://<domain>/cron/reel-check?key=<CRON_SECRET>&video=1"         → the sample video
  app.get(
    '/cron/reel-check',
    asyncHandler(async (req, res) => {
      assertCronKey(req);
      const { file, ...report } = await reelCheck.reelSelfCheck();
      res.set('Cache-Control', 'no-store');
      if (req.query.video === '1' && file) return void res.type('video/mp4').send(file);
      // Always 200: `curl -f` and hosting proxies hide the body of a 5xx, and the body is the point
      res.json(report);
    })
  );

  // Telegram delivers a member's bot updates here; the secret header is the only key (see the router)
  app.use('/telegram', telegramWebhookRoutes);

  app.use('/api', csrfGuard);
  for (const [mount, router] of API_ROUTERS) app.use(mount, router);

  app.get('/api', (_req, res) => {
    res.json({ name: 'Auto Post Facebook API', version: APP_VERSION, routes: API_ROUTERS.map(([mount]) => mount) });
  });

  // Web client (production build): same origin as the API, one Node app on the host.
  const clientDist = path.resolve(process.cwd(), 'client', 'dist');
  if (existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
    // SPA fallback: any non-API GET returns index.html (React Router handles the path)
    app.get(/^\/(?!api\/|api$|health$|cron\/).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

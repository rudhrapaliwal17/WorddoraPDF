import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  PdfProcessingError,
  inspectPdfBuffer,
  processPdfJob,
  type UploadedInputFile,
} from './server/pdfProcessor.ts';
import {
  getAdminOverview,
  getCatalogAndSettings,
  getPublicSupabaseConfig,
  listAuditLogsAdmin,
  listFeedbackAdmin,
  recordToolUsage,
  submitFeedback,
  updateAppSettingsAdmin,
  updateFeedbackStatusAdmin,
  updateToolSettingAdmin,
  verifyAdminUser,
  verifyAuthenticatedUser,
} from './server/supabaseAdmin.ts';

interface EphemeralResult {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  expiresAt: number;
}

// Short-lived in-memory output store; deleted immediately upon download or 5-minute expiry
const ephemeralOutputs = new Map<string, EphemeralResult>();
const RESULT_TTL_MS = 5 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [token, item] of ephemeralOutputs.entries()) {
    if (item.expiresAt <= now) {
      ephemeralOutputs.delete(token);
    }
  }
}, 60 * 1000).unref();

// Recent feedback fingerprints for duplicate/spam guard (no PII stored)
const recentFeedbackFingerprints = new Map<string, number>();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Rate limits for PDF processing and feedback submission
  const pdfRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: async () => {
      const { settings } = await getCatalogAndSettings();
      return settings.rateLimitPerMin || 20;
    },
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many PDF requests from this client. Please wait a minute and try again.' },
  });

  const feedbackRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 6,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many feedback submissions. Please wait a few minutes before sending another.' },
  });

  // Public runtime configuration (never returns service-role keys or secrets)
  app.get('/api/config/public', (_req: Request, res: Response) => {
    res.json(getPublicSupabaseConfig());
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, temporaryActiveJobs: ephemeralOutputs.size });
  });

  app.get('/api/catalog', async (_req: Request, res: Response) => {
    const data = await getCatalogAndSettings();
    res.json(data);
  });

  // Upload middleware using memory storage (zero permanent disk storage)
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 25 * 1024 * 1024, // Hard cap 25MB; per-tool & global limits enforced right after
      files: 12,
    },
  });

  // Inspect PDF metadata in memory (no retention)
  app.post('/api/pdf/inspect', pdfRateLimiter, upload.single('file'), async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No file provided.' });
        return;
      }
      const info = await inspectPdfBuffer(req.file.buffer);
      res.json(info);
    } catch (err) {
      if (err instanceof PdfProcessingError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(400).json({ error: 'Unable to inspect this PDF file.' });
    }
  });

  // Process a PDF tool job
  app.post('/api/pdf/process/:slug', pdfRateLimiter, upload.array('files', 12), async (req: Request, res: Response) => {
    const slug = String(req.params.slug || '');
    const uploaded = (req.files as Express.Multer.File[]) || [];

    try {
      const { tools, settings } = await getCatalogAndSettings();
      const tool = tools.find((t) => t.slug === slug);
      if (!tool) {
        res.status(404).json({ error: 'Requested PDF tool was not found.' });
        return;
      }
      if (!tool.enabled) {
        res.status(503).json({ error: `${tool.title} is currently disabled by the site administrator.` });
        return;
      }
      if (settings.maintenanceEnabled) {
        res.status(503).json({
          error: settings.maintenanceNotice || 'PDF processing is temporarily paused for maintenance. Please retry shortly.',
        });
        return;
      }

      if (uploaded.length < tool.minFiles) {
        res.status(400).json({ error: `Please upload at least ${tool.minFiles} file(s) for ${tool.title}.` });
        return;
      }
      if (uploaded.length > Math.min(tool.maxFiles, settings.maxBatchFiles)) {
        res.status(400).json({ error: `Batch limit exceeded. Maximum ${Math.min(tool.maxFiles, settings.maxBatchFiles)} file(s) allowed.` });
        return;
      }

      const effectiveMaxMb = Math.min(tool.maxFileSizeMb, settings.maxFileSizeMb);
      const effectiveMaxBytes = effectiveMaxMb * 1024 * 1024;
      let totalInputBytes = 0;

      for (const f of uploaded) {
        const ext = path.extname(f.originalname).toLowerCase();
        if (!tool.acceptedExtensions.includes(ext)) {
          res.status(400).json({
            error: `Unsupported file type "${ext || 'unknown'}". Accepted formats: ${tool.acceptedExtensions.join(', ')}.`,
          });
          return;
        }
        if (f.size > effectiveMaxBytes) {
          res.status(413).json({
            error: `File exceeds the ${effectiveMaxMb} MB size limit for free-tier processing.`,
          });
          return;
        }
        totalInputBytes += f.size;
      }

      const rawOptions = typeof req.body?.options === 'string' ? JSON.parse(req.body.options) : req.body || {};
      const safeOptions: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawOptions)) {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          safeOptions[k] = String(v);
        }
      }

      const inputFiles: UploadedInputFile[] = uploaded.map((f) => ({
        originalname: f.originalname,
        mimetype: f.mimetype,
        buffer: f.buffer,
        size: f.size,
      }));

      const result = await processPdfJob(slug, inputFiles, safeOptions, {
        maxPages: Math.min(tool.maxPages, settings.maxPages),
        maxBatchFiles: settings.maxBatchFiles,
      });

      const downloadToken = crypto.randomBytes(24).toString('hex');
      ephemeralOutputs.set(downloadToken, {
        buffer: result.buffer,
        filename: result.outputFilename,
        mimeType: result.mimeType,
        expiresAt: Date.now() + RESULT_TTL_MS,
      });

      await recordToolUsage(slug, true);

      res.json({
        downloadToken,
        outputFilename: result.outputFilename,
        mimeType: result.mimeType,
        outputSizeBytes: result.buffer.length,
        inputSizeBytes: totalInputBytes,
        pageCount: result.pageCount,
        expiresInSeconds: Math.floor(RESULT_TTL_MS / 1000),
        summary: result.summary,
        extractedTextPreview: result.extractedTextPreview,
      });
    } catch (err) {
      await recordToolUsage(slug, false);
      if (err instanceof PdfProcessingError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Processing failed due to an unexpected document error.' });
    }
  });

  // Short-lived download endpoint; deletes temporary output immediately after delivery
  app.get('/api/pdf/download/:token', (req: Request, res: Response) => {
    const token = String(req.params.token || '');
    if (!/^[a-f0-9]{48}$/.test(token)) {
      res.status(400).json({ error: 'Invalid download token.' });
      return;
    }
    const item = ephemeralOutputs.get(token);
    if (!item || item.expiresAt <= Date.now()) {
      ephemeralOutputs.delete(token);
      res.status(410).json({ error: 'This temporary output has expired and was automatically deleted.' });
      return;
    }

    ephemeralOutputs.delete(token);
    res.setHeader('Content-Type', item.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${item.filename}"`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send(item.buffer);
  });

  // Feedback endpoint with validation and duplicate guard
  app.post('/api/feedback', feedbackRateLimiter, async (req: Request, res: Response) => {
    try {
      const rating = Number(req.body?.rating);
      const category = String(req.body?.category || '');
      const message = String(req.body?.message || '').trim();
      const allowedCategories = ['Suggestion', 'Bug Report', 'Conversion Problem', 'General Feedback'];

      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Rating must be between 1 and 5.' });
        return;
      }
      if (!allowedCategories.includes(category)) {
        res.status(400).json({ error: 'Invalid feedback category.' });
        return;
      }
      if (message.length < 5 || message.length > 2000) {
        res.status(400).json({ error: 'Feedback message must be between 5 and 2000 characters.' });
        return;
      }

      const fingerprint = crypto
        .createHash('sha256')
        .update(`${category}|${message.toLowerCase()}`)
        .digest('hex');

      const lastSeen = recentFeedbackFingerprints.get(fingerprint);
      if (lastSeen && Date.now() - lastSeen < 5 * 60 * 1000) {
        res.status(429).json({ error: 'Duplicate feedback detected. Your previous submission was already received.' });
        return;
      }
      recentFeedbackFingerprints.set(fingerprint, Date.now());

      const user = await verifyAuthenticatedUser(req.headers.authorization);
      const saved = await submitFeedback(
        {
          rating,
          category: category as 'Suggestion' | 'Bug Report' | 'Conversion Problem' | 'General Feedback',
          message,
          fingerprint,
        },
        user?.id
      );

      res.status(201).json({ feedback: saved });
    } catch {
      res.status(500).json({ error: 'Could not save feedback right now.' });
    }
  });

  // Auth status endpoint (checks server-side admin verification without leaking secrets)
  app.get('/api/auth/me', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req.headers.authorization);
    if (!user) {
      res.json({ authenticated: false, isAdmin: false });
      return;
    }
    const admin = await verifyAdminUser(req.headers.authorization);
    res.json({
      authenticated: true,
      email: user.email,
      emailVerified: Boolean(user.email_confirmed_at || user.user_metadata?.email_verified),
      isAdmin: Boolean(admin),
    });
  });

  // Protected Admin Endpoints (strict server-side verified owner/admin check)
  app.get('/api/admin/overview', async (req: Request, res: Response) => {
    const admin = await verifyAdminUser(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Admin access denied. Verified owner authentication is required.' });
      return;
    }
    const overview = await getAdminOverview(admin.token, ephemeralOutputs.size);
    const catalog = await getCatalogAndSettings();
    const feedback = await listFeedbackAdmin(admin.token);
    const auditLogs = await listAuditLogsAdmin(admin.token);
    res.json({ overview, tools: catalog.tools, settings: catalog.settings, feedback, auditLogs });
  });

  app.patch('/api/admin/tools/:slug', async (req: Request, res: Response) => {
    const admin = await verifyAdminUser(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Admin access denied.' });
      return;
    }
    try {
      const slug = String(req.params.slug || '');
      const patch: Record<string, unknown> = {};
      if (typeof req.body?.title === 'string' && req.body.title.trim()) patch.title = req.body.title.trim().slice(0, 60);
      if (typeof req.body?.shortDescription === 'string') patch.shortDescription = req.body.shortDescription.trim().slice(0, 240);
      if (typeof req.body?.enabled === 'boolean') patch.enabled = req.body.enabled;
      if (typeof req.body?.sortOrder === 'number') patch.sortOrder = Math.max(1, Math.min(99, req.body.sortOrder));
      if (typeof req.body?.maxFileSizeMb === 'number') patch.maxFileSizeMb = Math.max(1, Math.min(25, req.body.maxFileSizeMb));
      if (typeof req.body?.maxPages === 'number') patch.maxPages = Math.max(1, Math.min(100, req.body.maxPages));
      if (typeof req.body?.limitationNote === 'string') patch.limitationNote = req.body.limitationNote.trim().slice(0, 300);

      await updateToolSettingAdmin(admin.token, admin.user, slug, patch);
      const updated = await getCatalogAndSettings();
      res.json({ tools: updated.tools });
    } catch {
      res.status(400).json({ error: 'Could not update tool settings.' });
    }
  });

  app.patch('/api/admin/settings', async (req: Request, res: Response) => {
    const admin = await verifyAdminUser(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Admin access denied.' });
      return;
    }
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.maxFileSizeMb === 'number') patch.maxFileSizeMb = Math.max(1, Math.min(25, req.body.maxFileSizeMb));
    if (typeof req.body?.maxPages === 'number') patch.maxPages = Math.max(1, Math.min(100, req.body.maxPages));
    if (typeof req.body?.maxBatchFiles === 'number') patch.maxBatchFiles = Math.max(1, Math.min(15, req.body.maxBatchFiles));
    if (typeof req.body?.rateLimitPerMin === 'number') patch.rateLimitPerMin = Math.max(5, Math.min(120, req.body.rateLimitPerMin));
    if (typeof req.body?.maintenanceEnabled === 'boolean') patch.maintenanceEnabled = req.body.maintenanceEnabled;
    if (typeof req.body?.maintenanceNotice === 'string') patch.maintenanceNotice = req.body.maintenanceNotice.trim().slice(0, 300);

    const settings = await updateAppSettingsAdmin(admin.token, admin.user, patch);
    res.json({ settings });
  });

  app.patch('/api/admin/feedback/:id', async (req: Request, res: Response) => {
    const admin = await verifyAdminUser(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Admin access denied.' });
      return;
    }
    const status = String(req.body?.status || '');
    if (!['Pending', 'Reviewed', 'Resolved'].includes(status)) {
      res.status(400).json({ error: 'Invalid feedback status.' });
      return;
    }
    await updateFeedbackStatusAdmin(
      admin.token,
      admin.user,
      String(req.params.id || ''),
      status as 'Pending' | 'Reviewed' | 'Resolved'
    );
    const feedback = await listFeedbackAdmin(admin.token);
    res.json({ feedback });
  });

  // Multer error handler
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Uploaded file exceeds the maximum server upload size (25 MB).' });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    next(err);
  });

  // Vite dev middleware or static production serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WordDora PDF server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

import crypto from 'crypto';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { createGuestWorkspace, requireAuth, signPayload, verifySignedPayload } from './auth.js';
import { runPipelineStep } from './agents/pipelineRunner.js';
import { generateDocumentBuffer } from './services/documentGenerator.js';
import { isGeminiConfigured } from './services/geminiClient.js';
import { getStore, isServerlessRuntime } from './store/index.js';
import type { StoredTask } from './store/types.js';
import type {
  CitationStyle,
  DocumentPreview,
  JobType,
  OutputFormat,
  TaskDetailPayload,
} from '../src/types/company.js';

export interface CreateApiAppOptions {
  enableBackgroundQueue?: boolean;
  onTaskEnqueued?: (taskId: string, userId: string) => void;
}

const VALID_JOB_TYPES = new Set<JobType>([
  'Pengerjaan soal',
  'Laporan',
  'Makalah',
  'Proposal',
  'PowerPoint',
  'Penelitian',
  'Analisis data',
  'Artikel ilmiah',
  'Lainnya',
]);
const VALID_FORMATS = new Set<OutputFormat>(['DOCX', 'PDF', 'PPTX', 'XLSX', 'TXT']);
const VALID_CITATIONS = new Set<CitationStyle>(['APA 7', 'IEEE', 'Harvard', 'Vancouver']);
const ALLOWED_UPLOAD_EXT = new Set(['.txt', '.md', '.csv', '.json', '.pdf', '.docx']);

export function createApiApp(options: CreateApiAppOptions = {}): express.Express {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Security headers & explicit CORS allowlist for separated frontend/backend hosting
  const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Basic sliding-window rate limiter
  const rateMap = new Map<string, number[]>();
  function rateLimit(maxRequests: number, windowMs: number) {
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const key = `${req.ip || 'unknown'}:${req.path}`;
      const now = Date.now();
      const recent = (rateMap.get(key) ?? []).filter((ts) => now - ts < windowMs);
      if (recent.length >= maxRequests) {
        res.status(429).json({ error: 'Terlalu banyak permintaan. Silakan tunggu sebentar.' });
        return;
      }
      recent.push(now);
      rateMap.set(key, recent);
      next();
    };
  }

  // Keep uploads <= 4MB to fit comfortably within Vercel Serverless 4.5MB request payload cap
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 4 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!ALLOWED_UPLOAD_EXT.has(ext)) {
        cb(
          new Error(
            `Format file ${ext || 'tidak dikenal'} tidak didukung. Gunakan TXT, MD, CSV, JSON, PDF, atau DOCX.`,
          ),
        );
        return;
      }
      cb(null, true);
    },
  });

  function extractUploadedText(file?: Express.Multer.File): string | null {
    if (!file) return null;
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.txt' || ext === '.md' || ext === '.csv' || ext === '.json') {
      return file.buffer.toString('utf8').slice(0, 12000);
    }
    const printable = file.buffer
      .toString('utf8')
      .replace(/[^\x20-\x7E\n\r\t\u00C0-\u024F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return `[Uploaded file: ${path.basename(file.originalname)}, ${file.size} bytes]\n${printable.slice(0, 6000)}`;
  }

  const executionMode =
    options.enableBackgroundQueue && !isServerlessRuntime() ? 'queue' : 'stepped';

  // Public health check (exposes zero internal secrets or server paths)
  app.get('/api/health', async (_req, res) => {
    const store = await getStore();
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      executionMode,
      persistenceMode: store.mode,
      timestamp: new Date().toISOString(),
    });
  });

  // Temporary Workspace Session endpoints (no permanent database auth yet)
  app.post('/api/auth/guest', rateLimit(20, 60_000), async (_req, res) => {
    try {
      const session = await createGuestWorkspace();
      res.json({ session });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Gagal membuat workspace sementara.' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // Company status
  app.get('/api/company/status', requireAuth, async (req, res) => {
    const store = await getStore();
    const [agents, stats] = await Promise.all([
      store.getAgents(),
      store.getUserStats(req.user!.id),
    ]);
    res.json({
      agents,
      stats,
      geminiConfigured: isGeminiConfigured(),
      executionMode,
      persistenceMode: store.mode,
    });
  });

  // Tasks list
  app.get('/api/tasks', requireAuth, async (req, res) => {
    const store = await getStore();
    const [tasks, stats] = await Promise.all([
      store.getUserTasks(req.user!.id),
      store.getUserStats(req.user!.id),
    ]);
    res.json({ tasks, stats });
  });

  // Create task
  app.post(
    '/api/tasks',
    requireAuth,
    rateLimit(12, 60_000),
    upload.fields([
      { name: 'templateFile', maxCount: 1 },
      { name: 'referenceFile', maxCount: 1 },
    ]),
    async (req, res) => {
      const body = req.body as Record<string, string | undefined>;
      const title = (body.title ?? '').trim();
      const jobType = (body.jobType ?? 'Laporan').trim() as JobType;
      const description = (body.description ?? '').trim();
      const instructions = (body.instructions ?? '').trim();
      const outputFormat = (body.outputFormat ?? 'DOCX').trim().toUpperCase() as OutputFormat;
      const citationStyle = (body.citationStyle ?? 'APA 7').trim() as CitationStyle;

      if (!title || title.length < 3 || title.length > 160) {
        res.status(400).json({ error: 'Nama tugas wajib diisi (3–160 karakter).' });
        return;
      }
      if (!description || description.length < 10) {
        res.status(400).json({ error: 'Deskripsi kebutuhan wajib diisi minimal 10 karakter.' });
        return;
      }
      if (!VALID_JOB_TYPES.has(jobType)) {
        res.status(400).json({ error: 'Jenis pekerjaan tidak valid.' });
        return;
      }
      if (!VALID_FORMATS.has(outputFormat)) {
        res.status(400).json({ error: 'Format hasil tidak valid.' });
        return;
      }
      if (!VALID_CITATIONS.has(citationStyle)) {
        res.status(400).json({ error: 'Gaya sitasi tidak valid.' });
        return;
      }

      const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
      const templateFile = files.templateFile?.[0];
      const referenceFile = files.referenceFile?.[0];

      const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const jobId = `JOB-${dateTag}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const createdAt = new Date().toISOString();

      const store = await getStore();
      await store.createTask({
        id: jobId,
        user_id: req.user!.id,
        title,
        job_type: jobType,
        description,
        instructions,
        output_format: outputFormat,
        citation_style: citationStyle,
        template_filename: templateFile ? path.basename(templateFile.originalname) : null,
        template_text: extractUploadedText(templateFile),
        reference_filename: referenceFile ? path.basename(referenceFile.originalname) : null,
        reference_text: extractUploadedText(referenceFile),
        created_at: createdAt,
      });

      await store.appendLog({
        task_id: jobId,
        agent_id: 'system',
        agent_name: 'SYSTEM',
        stage: 'pending',
        message: `Tugas "${title}" masuk antrean sementara perusahaan dengan Job ID ${jobId}.`,
        level: 'info',
      });

      if (executionMode === 'queue' && options.onTaskEnqueued) {
        options.onTaskEnqueued(jobId, req.user!.id);
      }

      const stored = await store.getTaskById(jobId, req.user!.id);
      const detail = await store.getTaskDetailForUser(jobId, req.user!.id);
      const stateToken =
        detail && stored
          ? signPayload({
              task: stored,
              logs: detail.logs,
              references: detail.references,
              revisions: detail.revisions,
            })
          : undefined;
      res.status(201).json({ ...detail, executionMode, stateToken });
    },
  );

  // Serverless-friendly single-stage execution endpoint (Azril Al -> Mansuer -> Andik -> Azril Muz)
  app.post('/api/tasks/:id/step', requireAuth, rateLimit(30, 60_000), async (req, res) => {
    const taskId = String(req.params.id);
    const store = await getStore();
    try {
      const existing = await store.getTaskById(taskId, req.user!.id);
      if (!existing && typeof req.body?.stateToken === 'string') {
        const snapshot = verifySignedPayload<{
          task: StoredTask;
          logs: TaskDetailPayload['logs'];
          references: TaskDetailPayload['references'];
          revisions: TaskDetailPayload['revisions'];
        }>(req.body.stateToken);
        if (snapshot && snapshot.task?.id === taskId && snapshot.task?.user_id === req.user!.id) {
          await store.restoreTaskSnapshot(snapshot);
        }
      }

      const result = await runPipelineStep(taskId, req.user!.id, undefined, false);
      const [agents, stored] = await Promise.all([
        store.getAgents(),
        store.getTaskById(taskId, req.user!.id),
      ]);
      const stateToken =
        result.detail && stored
          ? signPayload({
              task: stored,
              logs: result.detail.logs,
              references: result.detail.references,
              revisions: result.detail.revisions,
            })
          : undefined;

      res.json({
        done: result.done,
        detail: result.detail,
        agents,
        stateToken,
      });
    } catch (err) {
      const detail = await store.getTaskDetailForUser(taskId, req.user!.id).catch(() => null);
      const agents = await store.getAgents().catch(() => []);
      const status = detail ? 500 : 404;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Gagal menjalankan tahap agen AI.',
        done: true,
        detail,
        agents,
      });
    }
  });

  // Task detail
  app.get('/api/tasks/:id', requireAuth, async (req, res) => {
    const store = await getStore();
    const detail = await store.getTaskDetailForUser(String(req.params.id), req.user!.id);
    if (!detail) {
      res.status(404).json({
        error: 'Tugas sementara tidak ditemukan atau sesi penyimpanan serverless telah direset.',
      });
      return;
    }
    res.json(detail);
  });

  // Document download (ownership-verified)
  app.get('/api/tasks/:id/download/:docId', requireAuth, async (req, res) => {
    const store = await getStore();
    const fileData = await store.getDocumentForDownload(
      String(req.params.docId),
      String(req.params.id),
      req.user!.id,
    );
    if (!fileData) {
      res.status(404).json({
        error: 'Dokumen sementara tidak ditemukan atau telah kedaluwarsa karena instance server direset.',
      });
      return;
    }
    res.setHeader('Content-Type', fileData.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${path.basename(fileData.filename)}"`,
    );
    res.send(fileData.buffer);
  });

  // Stateless binary export fallback when serverless instance rotated before download
  app.post('/api/documents/render', requireAuth, rateLimit(20, 60_000), async (req, res) => {
    try {
      const body = req.body as {
        format?: OutputFormat;
        document?: DocumentPreview;
        version?: number;
      };
      const format = String(body.format ?? '').toUpperCase() as OutputFormat;
      if (!VALID_FORMATS.has(format) || !body.document || !body.document.title) {
        res.status(400).json({ error: 'Data pratinjau dokumen tidak valid untuk diekspor.' });
        return;
      }
      const generated = await generateDocumentBuffer({
        format,
        document: body.document,
        version: Number(body.version) || 1,
      });
      res.setHeader('Content-Type', generated.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${path.basename(generated.filename)}"`,
      );
      res.send(generated.buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal merender file dokumen.',
      });
    }
  });

  // Clean JSON error handler without leaking internal stack traces
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada permintaan.';
      res.status(400).json({ error: message });
    },
  );

  return app;
}

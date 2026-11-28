import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app.js';
import { requireAuth } from './server/auth.js';
import { enqueueTask, registerSseClient, unregisterSseClient } from './server/queue/jobQueue.js';
import { getStore } from './server/store/index.js';

const PORT = Number(process.env.PORT) || 3000;

const app = createApiApp({
  enableBackgroundQueue: true,
  onTaskEnqueued: (taskId, userId) => enqueueTask(taskId, userId),
});

// Persistent SSE real-time stream (available when running dedicated Express backend)
app.get('/api/company/stream', requireAuth, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const store = await getStore();
  const agents = await store.getAgents();
  const clientId = registerSseClient(req.user!.id, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ agents })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(`: heartbeat\n\n`);
    } catch {
      clearInterval(keepAlive);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unregisterSseClient(clientId);
  });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AZRIEL STARTUP persistent server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

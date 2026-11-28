import type { IncomingMessage, ServerResponse } from 'http';
import type express from 'express';

let cachedApp: express.Express | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    if (!cachedApp) {
      const { createApiApp } = await import('../server/app.js');
      cachedApp = createApiApp({
        enableBackgroundQueue: false,
      });
    }
    return await new Promise<void>((resolve) => {
      res.on('finish', resolve);
      res.on('close', resolve);
      cachedApp!(req as express.Request, res as express.Response);
    });
  } catch (err) {
    console.error('Vercel serverless handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error:
            err instanceof Error
              ? err.message
              : 'Serverless function gagal diinisialisasi di Vercel.',
        }),
      );
    }
  }
}

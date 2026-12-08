import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LocalAuthStore,
  SlidingWindowRateLimiter,
  extractBearerToken,
  resolveRuntimeSupabasePublicConfig,
} from './server/authStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const authStore = new LocalAuthStore({
  dataFilePath: path.resolve(__dirname, '.cdbpro-data', 'users.json'),
  signingSecret: process.env.AUTH_SESSION_SECRET,
});

const authRateLimiter = new SlidingWindowRateLimiter(30, 60_000);

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: (e?: unknown) => void) => {
    if (err && typeof err === 'object' && 'status' in err) {
      const status = Number((err as { status?: unknown }).status) || 400;
      setNoStore(res);
      res.status(status).json({ ok: false, error: 'Invalid request payload' });
      return;
    }
    next(err);
  });

  // Exposes only public Supabase runtime config (never service role keys)
  // or indicates built-in server-side studio authentication is active.
  app.get('/api/auth/config', (_req, res) => {
    setNoStore(res);
    const runtime = resolveRuntimeSupabasePublicConfig(process.env);
    res.json(runtime);
  });

  app.post('/api/auth/signup', async (req, res) => {
    setNoStore(res);
    if (!authRateLimiter.allow(`signup:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const body = (req.body ?? {}) as { email?: unknown; password?: unknown };
    const result = await authStore.signUp(body.email, body.password);
    if (!result.ok || !result.session) {
      res.status(result.status).json({ ok: false, error: result.error ?? 'Authentication failed' });
      return;
    }
    res.status(result.status).json({ ok: true, session: result.session });
  });

  app.post('/api/auth/login', async (req, res) => {
    setNoStore(res);
    if (!authRateLimiter.allow(`login:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const body = (req.body ?? {}) as { email?: unknown; password?: unknown };
    const result = await authStore.signIn(body.email, body.password);
    if (!result.ok || !result.session) {
      res.status(result.status).json({ ok: false, error: result.error ?? 'Authentication failed' });
      return;
    }
    res.status(result.status).json({ ok: true, session: result.session });
  });

  app.get('/api/auth/me', (req, res) => {
    setNoStore(res);
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const user = authStore.verifyAccessToken(token);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    res.json({ ok: true, user });
  });

  app.post('/api/auth/logout', (req, res) => {
    setNoStore(res);
    const token = extractBearerToken(req.headers.authorization);
    if (token) {
      authStore.revokeAccessToken(token);
    }
    res.json({ ok: true });
  });

  // Never serve unknown /api/* routes as index.html
  app.use('/api', (_req, res) => {
    setNoStore(res);
    res.status(404).json({ ok: false, error: 'Not found' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CDBPRO server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

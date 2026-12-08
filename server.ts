import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LocalAdminStore } from './server/adminStore.ts';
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

const DEFAULT_SUPER_ADMIN_EMAIL = 'tarekbahri706@gmail.com';
const configuredAdminRaw = (
  process.env.SUPER_ADMIN_EMAIL ||
  process.env.VITE_SUPER_ADMIN_EMAIL ||
  ''
)
  .trim()
  .toLowerCase();
const SUPER_ADMIN_EMAIL =
  configuredAdminRaw && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(configuredAdminRaw)
    ? configuredAdminRaw
    : DEFAULT_SUPER_ADMIN_EMAIL;

const authStore = new LocalAuthStore({
  dataFilePath: path.resolve(__dirname, '.cdbpro-data', 'users.json'),
  signingSecret: process.env.AUTH_SESSION_SECRET,
});

const adminStore = new LocalAdminStore({
  dataFilePath: path.resolve(__dirname, '.cdbpro-data', 'admin-state.json'),
});

const authRateLimiter = new SlidingWindowRateLimiter(30, 60_000);
const apiRateLimiter = new SlidingWindowRateLimiter(90, 60_000);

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

function requireActiveUser(req: Request, res: Response) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ ok: false, error: 'Unauthorized' });
    return null;
  }
  const user = authStore.verifyAccessToken(token, { superAdminEmail: SUPER_ADMIN_EMAIL });
  if (!user) {
    const maybeBanned = authStore.verifyAccessToken(token, {
      allowBanned: true,
      superAdminEmail: SUPER_ADMIN_EMAIL,
    });
    if (maybeBanned) {
      res.status(403).json({ ok: false, error: 'account_banned' });
      return null;
    }
    res.status(401).json({ ok: false, error: 'Unauthorized' });
    return null;
  }
  return user;
}

function requireSuperAdmin(req: Request, res: Response) {
  const user = requireActiveUser(req, res);
  if (!user) return null;
  if (user.email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) {
    res.status(403).json({ ok: false, error: 'Forbidden' });
    return null;
  }
  return user;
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
    res.json({ ...runtime, superAdminEmail: SUPER_ADMIN_EMAIL });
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
    const result = await authStore.signIn(body.email, body.password, SUPER_ADMIN_EMAIL);
    if (!result.ok || !result.session) {
      res.status(result.status).json({ ok: false, error: result.error ?? 'Authentication failed' });
      return;
    }
    res.status(result.status).json({ ok: true, session: result.session });
  });

  app.get('/api/auth/me', (req, res) => {
    setNoStore(res);
    const user = requireActiveUser(req, res);
    if (!user) return;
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

  // Public non-sensitive app settings (announcement banner & maintenance mode)
  app.get('/api/app-settings', (_req, res) => {
    setNoStore(res);
    res.json({ ok: true, settings: adminStore.getSettings() });
  });

  // Authenticated profile status check (allows inspecting own is_banned flag)
  app.get('/api/profile/me', (req, res) => {
    setNoStore(res);
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const user = authStore.verifyAccessToken(token, {
      allowBanned: true,
      superAdminEmail: SUPER_ADMIN_EMAIL,
    });
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const profile = authStore.getProfileById(user.id);
    if (!profile) {
      res.status(404).json({ ok: false, error: 'Profile not found' });
      return;
    }
    const isAdmin = profile.email === SUPER_ADMIN_EMAIL;
    res.json({
      ok: true,
      profile: { ...profile, is_banned: isAdmin ? false : profile.is_banned },
      isAdmin,
    });
  });

  // Authenticated user submits a support complaint or suggestion
  app.post('/api/complaints', (req, res) => {
    setNoStore(res);
    if (!apiRateLimiter.allow(`complaint:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const user = requireActiveUser(req, res);
    if (!user) return;
    const body = (req.body ?? {}) as {
      subject?: unknown;
      message?: unknown;
      category?: unknown;
    };
    const created = adminStore.createComplaint({
      userId: user.id,
      userEmail: user.email,
      subject: body.subject,
      message: body.message,
      category: body.category,
    });
    if (!created.ok) {
      res.status(created.status).json({ ok: false, error: created.error });
      return;
    }
    res.status(201).json({ ok: true, complaint: created.complaint });
  });

  // --- Super Admin Protected Routes ---
  app.get('/api/admin/users', (req, res) => {
    setNoStore(res);
    if (!apiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    res.json({ ok: true, profiles: authStore.listProfiles() });
  });

  app.patch('/api/admin/users/:id/ban', (req, res) => {
    setNoStore(res);
    if (!apiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const targetId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const body = (req.body ?? {}) as { is_banned?: unknown };
    if (!targetId || typeof body.is_banned !== 'boolean') {
      res.status(400).json({ ok: false, error: 'Invalid ban request' });
      return;
    }
    const updated = authStore.setUserBanned(targetId, body.is_banned, SUPER_ADMIN_EMAIL);
    if (!updated.ok) {
      res.status(updated.status).json({ ok: false, error: updated.error });
      return;
    }
    res.json({ ok: true, profile: updated.profile });
  });

  app.get('/api/admin/complaints', (req, res) => {
    setNoStore(res);
    if (!apiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    res.json({ ok: true, complaints: adminStore.listComplaints() });
  });

  app.patch('/api/admin/complaints/:id', (req, res) => {
    setNoStore(res);
    if (!apiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const body = (req.body ?? {}) as { status?: unknown };
    if (!id) {
      res.status(400).json({ ok: false, error: 'Invalid complaint id' });
      return;
    }
    const updated = adminStore.updateComplaintStatus(id, body.status);
    if (!updated.ok) {
      res.status(updated.status).json({ ok: false, error: updated.error });
      return;
    }
    res.json({ ok: true, complaint: updated.complaint });
  });

  app.delete('/api/admin/complaints/:id', (req, res) => {
    setNoStore(res);
    if (!apiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!id) {
      res.status(400).json({ ok: false, error: 'Invalid complaint id' });
      return;
    }
    const deleted = adminStore.deleteComplaint(id);
    if (!deleted.ok) {
      res.status(deleted.status).json({ ok: false, error: deleted.error ?? 'Delete failed' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/settings', (req, res) => {
    setNoStore(res);
    if (!apiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const body = (req.body ?? {}) as { announcement?: unknown; maintenance_mode?: unknown };
    const updated = adminStore.updateSettings({
      announcement: body.announcement,
      maintenance_mode: body.maintenance_mode,
    });
    if (!updated.ok) {
      res.status(updated.status).json({ ok: false, error: updated.error });
      return;
    }
    res.json({ ok: true, settings: updated.settings });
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

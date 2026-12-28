import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getCloudflareConfig() {
  const workerUrl = (process.env.CLOUDFLARE_WORKER_URL || '').trim().replace(/\/$/, '');
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const d1DatabaseId = (process.env.CLOUDFLARE_D1_DATABASE_ID || '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const licenseUrl = (process.env.CLOUDFLARE_LICENSE_URL || '').trim().replace(/\/$/, '');
  const licenseKey = (process.env.BIZNAKA_LICENSE_KEY || '').trim();

  const cloudConfigured = Boolean(workerUrl || (accountId && d1DatabaseId && apiToken));
  const licenseConfigured = Boolean((licenseUrl || workerUrl) && licenseKey);

  return {
    workerUrl,
    accountId,
    d1DatabaseId,
    apiToken,
    licenseUrl: licenseUrl || (workerUrl ? `${workerUrl}/license/verify` : ''),
    licenseKey,
    cloudConfigured,
    licenseConfigured,
  };
}

function buildAuthHeaders(apiToken: string, licenseKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiToken) {
    headers['Authorization'] = `Bearer ${apiToken}`;
  }
  if (licenseKey) {
    headers['X-License-Key'] = licenseKey;
  }
  return headers;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Public non-sensitive connection summary (never exposes tokens or keys)
  app.get('/api/config/status', (_req: Request, res: Response) => {
    const cfg = getCloudflareConfig();
    res.json({
      provider: 'cloudflare',
      cloudConfigured: cfg.cloudConfigured,
      licenseConfigured: cfg.licenseConfigured,
      mode: cfg.cloudConfigured ? 'cloudflare' : 'local',
      configuredVars: {
        CLOUDFLARE_WORKER_URL: Boolean(cfg.workerUrl),
        CLOUDFLARE_ACCOUNT_ID: Boolean(cfg.accountId),
        CLOUDFLARE_D1_DATABASE_ID: Boolean(cfg.d1DatabaseId),
        CLOUDFLARE_API_TOKEN: Boolean(cfg.apiToken),
        CLOUDFLARE_LICENSE_URL: Boolean(cfg.licenseUrl),
        BIZNAKA_LICENSE_KEY: Boolean(cfg.licenseKey),
      },
    });
  });

  // Verify merchant license against configured Cloudflare License endpoint
  app.post('/api/license/verify', async (req: Request, res: Response) => {
    const cfg = getCloudflareConfig();
    if (!cfg.licenseConfigured || !cfg.licenseUrl) {
      res.status(200).json({
        configured: false,
        valid: false,
        message:
          'Variables serveur Cloudflare Licence non renseignées. L’application fonctionne actuellement en mode local sécurisé.',
      });
      return;
    }

    const shopName = typeof req.body?.shopName === 'string' ? req.body.shopName.slice(0, 120) : '';

    try {
      const upstream = await fetch(cfg.licenseUrl, {
        method: 'POST',
        headers: buildAuthHeaders(cfg.apiToken, cfg.licenseKey),
        body: JSON.stringify({
          product: 'BIZNAKA',
          shopName,
          licenseKey: cfg.licenseKey,
          checkedAt: new Date().toISOString(),
        }),
      });

      const contentType = upstream.headers.get('content-type') || '';
      const payload = contentType.includes('application/json') ? await upstream.json() : {};

      if (!upstream.ok) {
        res.status(upstream.status).json({
          configured: true,
          valid: false,
          message:
            (typeof payload?.message === 'string' && payload.message) ||
            `Réponse du serveur de licence (${upstream.status}).`,
        });
        return;
      }

      res.json({
        configured: true,
        valid: Boolean(payload?.valid ?? true),
        plan: typeof payload?.plan === 'string' ? payload.plan : undefined,
        expiresAt: typeof payload?.expiresAt === 'string' ? payload.expiresAt : undefined,
        message:
          typeof payload?.message === 'string'
            ? payload.message
            : 'Licence vérifiée auprès de Cloudflare.',
      });
    } catch {
      res.status(502).json({
        configured: true,
        valid: false,
        message: 'Impossible de joindre le serveur de licence Cloudflare configuré.',
      });
    }
  });

  // Push store snapshot to Cloudflare Worker endpoint
  app.post('/api/sync/push', async (req: Request, res: Response) => {
    const cfg = getCloudflareConfig();
    if (!cfg.workerUrl) {
      res.status(200).json({
        configured: false,
        synced: false,
        message:
          'Aucun CLOUDFLARE_WORKER_URL configuré côté serveur. Sauvegarde locale conservée.',
      });
      return;
    }

    try {
      const upstream = await fetch(`${cfg.workerUrl}/biznaka/sync`, {
        method: 'POST',
        headers: buildAuthHeaders(cfg.apiToken, cfg.licenseKey),
        body: JSON.stringify({
          product: 'BIZNAKA',
          pushedAt: new Date().toISOString(),
          snapshot: req.body?.snapshot ?? {},
        }),
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({
          configured: true,
          synced: false,
          message: `Échec de synchronisation Cloudflare (${upstream.status}).`,
        });
        return;
      }

      res.json({
        configured: true,
        synced: true,
        syncedAt: new Date().toISOString(),
        message: 'Données synchronisées vers Cloudflare.',
      });
    } catch {
      res.status(502).json({
        configured: true,
        synced: false,
        message: 'Erreur réseau lors de la synchronisation vers Cloudflare.',
      });
    }
  });

  // Pull store snapshot from Cloudflare Worker endpoint
  app.get('/api/sync/pull', async (_req: Request, res: Response) => {
    const cfg = getCloudflareConfig();
    if (!cfg.workerUrl) {
      res.status(200).json({
        configured: false,
        snapshot: null,
        message: 'Aucun CLOUDFLARE_WORKER_URL configuré côté serveur.',
      });
      return;
    }

    try {
      const upstream = await fetch(`${cfg.workerUrl}/biznaka/sync`, {
        method: 'GET',
        headers: buildAuthHeaders(cfg.apiToken, cfg.licenseKey),
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({
          configured: true,
          snapshot: null,
          message: `Impossible de récupérer les données Cloudflare (${upstream.status}).`,
        });
        return;
      }

      const payload = await upstream.json();
      res.json({
        configured: true,
        snapshot: payload?.snapshot ?? null,
        syncedAt: payload?.pushedAt || new Date().toISOString(),
        message: 'Données récupérées depuis Cloudflare.',
      });
    } catch {
      res.status(502).json({
        configured: true,
        snapshot: null,
        message: 'Erreur réseau lors de la lecture depuis Cloudflare.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BIZNAKA server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

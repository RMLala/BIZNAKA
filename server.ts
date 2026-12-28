import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const DEFAULT_APPFORGE_WORKER_URL = 'https://appforge-license-api.lalainaadclick.workers.dev';
const DEFAULT_PRODUCT_ID = 'BIZNAKA';
const MAX_SNAPSHOT_BYTES = 450_000;
const MAX_R2_FILE_BYTES = 10 * 1024 * 1024;
const VALID_FILE_ID = /^[A-Za-z0-9_-]{1,80}$/;

function getAppForgeConfig() {
  const workerUrl = (
    process.env.APPFORGE_LICENSE_API_URL ||
    process.env.CLOUDFLARE_WORKER_URL ||
    DEFAULT_APPFORGE_WORKER_URL
  )
    .trim()
    .replace(/\/$/, '');

  const productId = (process.env.APPFORGE_PRODUCT_ID || DEFAULT_PRODUCT_ID)
    .trim()
    .toUpperCase();

  const serverLicenseCode = (
    process.env.APPFORGE_LICENSE_CODE ||
    process.env.BIZNAKA_LICENSE_KEY ||
    ''
  )
    .trim()
    .toUpperCase();

  return { workerUrl, productId, serverLicenseCode };
}

function validInstallationId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length < 16 || trimmed.length > 120) return null;
  return trimmed;
}

function extractBearer(req: Request): string {
  const authHeader = req.headers.authorization || '';
  return authHeader.replace(/^Bearer\s+/i, '').trim();
}

async function safeReadJson(res: globalThis.Response): Promise<Record<string, unknown>> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return {};
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Non-sensitive public status for the UI
  app.get('/api/config/status', (_req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    res.json({
      provider: 'appforge-cloudflare-v3',
      workerUrl: cfg.workerUrl,
      productId: cfg.productId,
      cloudConfigured: Boolean(cfg.workerUrl),
      licenseConfigured: Boolean(cfg.serverLicenseCode),
      r2Supported: true,
      mode: 'cloudflare',
      protocol: 'appforge-license-v1',
      trialHours: 168,
    });
  });

  // Live health check against AppForge Cloudflare Worker
  app.get('/api/cloud/health', async (_req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    try {
      const upstream = await fetch(`${cfg.workerUrl}/health`, { method: 'GET' });
      const data = await safeReadJson(upstream);
      res.status(upstream.ok ? 200 : upstream.status).json({
        ok: Boolean(upstream.ok && data.ok),
        workerUrl: cfg.workerUrl,
        productId: cfg.productId,
        service: typeof data.service === 'string' ? data.service : 'AppForge License API',
        time: typeof data.time === 'string' ? data.time : new Date().toISOString(),
      });
    } catch {
      res.status(502).json({
        ok: false,
        workerUrl: cfg.workerUrl,
        productId: cfg.productId,
        message: 'Impossible de joindre le Worker Cloudflare AppForge.',
      });
    }
  });

  // Start 168h (7-day) trial on AppForge Worker (/v1/trial)
  app.post('/api/license/trial', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const installationId = validInstallationId(req.body?.installationId);
    if (!installationId) {
      res.status(400).json({ ok: false, message: 'Identifiant d’installation invalide.' });
      return;
    }

    try {
      const upstream = await fetch(`${cfg.workerUrl}/v1/trial`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: cfg.productId, installationId }),
      });
      const data = await safeReadJson(upstream);
      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          message:
            (typeof data.error === 'string' && data.error) ||
            `Impossible de démarrer l’essai pour le produit ${cfg.productId}. Vérifiez qu’il est actif dans Business Manager.`,
        });
        return;
      }
      res.json({
        ok: true,
        active: Boolean(data.active),
        token: typeof data.token === 'string' ? data.token : '',
        cloudAccess: data.cloudAccess ?? null,
        startedAt: typeof data.startedAt === 'string' ? data.startedAt : undefined,
        expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
        message: 'Essai gratuit 168 h (7 jours) activé via AppForge Cloudflare.',
      });
    } catch {
      res.status(502).json({
        ok: false,
        message: 'Erreur réseau lors de la connexion au Worker AppForge.',
      });
    }
  });

  // Activate a commercial license code (/v1/activate)
  app.post('/api/license/activate', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const installationId = validInstallationId(req.body?.installationId);
    const providedCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const code = providedCode || cfg.serverLicenseCode;

    if (!installationId || code.length < 12 || code.length > 80) {
      res.status(400).json({
        ok: false,
        message: 'Renseignez un code de licence valide (12 à 80 caractères).',
      });
      return;
    }

    try {
      const upstream = await fetch(`${cfg.workerUrl}/v1/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: cfg.productId, code, installationId }),
      });
      const data = await safeReadJson(upstream);
      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          message:
            (typeof data.error === 'string' && data.error) ||
            `Activation refusée (${upstream.status}).`,
        });
        return;
      }
      res.json({
        ok: true,
        active: true,
        token: typeof data.token === 'string' ? data.token : '',
        licenseMode: typeof data.licenseMode === 'string' ? data.licenseMode : 'individual',
        ownerMaster: Boolean(data.ownerMaster),
        cloudAccess: data.cloudAccess ?? null,
        message: 'Licence BIZNAKA activée sur AppForge Cloudflare.',
      });
    } catch {
      res.status(502).json({
        ok: false,
        message: 'Impossible de joindre le serveur d’activation Cloudflare.',
      });
    }
  });

  // Check active license proof (/v1/status)
  app.post('/api/license/verify', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const installationId = validInstallationId(req.body?.installationId);
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';

    if (!installationId || !token) {
      try {
        const health = await fetch(`${cfg.workerUrl}/health`);
        const hData = await safeReadJson(health);
        res.json({
          configured: true,
          valid: false,
          reachable: Boolean(health.ok && hData.ok),
          message: health.ok
            ? `Worker AppForge joignable. Activez un essai 168 h ou une licence pour le produit ${cfg.productId}.`
            : 'Worker AppForge temporairement indisponible.',
        });
      } catch {
        res.status(502).json({
          configured: true,
          valid: false,
          reachable: false,
          message: 'Impossible de joindre le Worker Cloudflare AppForge.',
        });
      }
      return;
    }

    try {
      const upstream = await fetch(`${cfg.workerUrl}/v1/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: cfg.productId, token, installationId }),
      });
      const data = await safeReadJson(upstream);
      if (!upstream.ok || !data.active) {
        res.status(upstream.ok ? 200 : upstream.status).json({
          configured: true,
          valid: false,
          expired: Boolean(data.expired),
          revoked: Boolean(data.revoked),
          message:
            (typeof data.error === 'string' && data.error) || 'Licence inactive ou expirée.',
        });
        return;
      }
      res.json({
        configured: true,
        valid: true,
        kind: typeof data.kind === 'string' ? data.kind : undefined,
        licenseMode: typeof data.licenseMode === 'string' ? data.licenseMode : undefined,
        expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
        cloudEnabled: Boolean(data.cloudEnabled ?? data.kind === 'trial'),
        message:
          data.kind === 'trial'
            ? 'Essai gratuit AppForge actif.'
            : 'Licence commerciale AppForge active.',
      });
    } catch {
      res.status(502).json({
        configured: true,
        valid: false,
        message: 'Erreur réseau lors de la vérification AppForge.',
      });
    }
  });

  // Real D1 + R2 quota check (/v1/cloud/quota)
  app.get('/api/cloud/quota', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const cloudToken = extractBearer(req);
    if (!cloudToken) {
      res.status(401).json({ ok: false, message: 'Jeton Cloud manquant.' });
      return;
    }
    try {
      const upstream = await fetch(`${cfg.workerUrl}/v1/cloud/quota`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${cloudToken}` },
      });
      const data = await safeReadJson(upstream);
      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          message:
            (typeof data.error === 'string' && data.error) ||
            `Impossible de lire les quotas D1/R2 (${upstream.status}).`,
        });
        return;
      }
      res.json(data);
    } catch {
      res.status(502).json({ ok: false, message: 'Erreur réseau lors de la lecture des quotas.' });
    }
  });

  // List R2 binary files (/v1/cloud/files)
  app.get('/api/cloud/files', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const cloudToken = extractBearer(req);
    if (!cloudToken) {
      res.status(401).json({ ok: false, items: [], message: 'Jeton Cloud manquant.' });
      return;
    }
    try {
      const upstream = await fetch(`${cfg.workerUrl}/v1/cloud/files`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${cloudToken}` },
      });
      const data = await safeReadJson(upstream);
      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          items: [],
          message:
            (typeof data.error === 'string' && data.error) ||
            `Impossible de lister les fichiers R2 (${upstream.status}).`,
        });
        return;
      }
      res.json(data);
    } catch {
      res.status(502).json({ ok: false, items: [], message: 'Erreur réseau R2.' });
    }
  });

  // Upload a full backup or binary asset to Cloudflare R2 (/v1/cloud/file?fileId=...)
  app.put('/api/cloud/file', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const cloudToken = extractBearer(req);
    const fileId = typeof req.body?.fileId === 'string' ? req.body.fileId.trim() : '';
    const expectedRevision = Number.isInteger(req.body?.expectedRevision)
      ? Number(req.body.expectedRevision)
      : 0;
    const contentBase64 =
      typeof req.body?.contentBase64 === 'string' ? req.body.contentBase64 : '';

    if (!cloudToken) {
      res.status(401).json({ ok: false, message: 'Activez une licence ou un essai pour utiliser R2.' });
      return;
    }
    if (!VALID_FILE_ID.test(fileId) || !contentBase64) {
      res.status(400).json({ ok: false, message: 'Paramètres de fichier R2 invalides.' });
      return;
    }

    const bytes = Buffer.from(contentBase64, 'base64');
    if (bytes.length === 0 || bytes.length > MAX_R2_FILE_BYTES) {
      res.status(413).json({ ok: false, message: 'Taille de fichier hors limite R2 (max 10 Mo).' });
      return;
    }

    try {
      const upstream = await fetch(
        `${cfg.workerUrl}/v1/cloud/file?fileId=${encodeURIComponent(fileId)}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${cloudToken}`,
            'Content-Type': 'application/octet-stream',
            'X-AppForge-Expected-Revision': String(expectedRevision),
          },
          body: bytes,
        },
      );
      const data = await safeReadJson(upstream);
      if (upstream.status === 409) {
        res.status(409).json({
          ok: false,
          conflict: true,
          revision: typeof data.revision === 'number' ? data.revision : expectedRevision,
          message: 'Conflit de révision R2 (HTTP 409). Actualisez la liste des sauvegardes R2.',
        });
        return;
      }
      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          message:
            (typeof data.error === 'string' && data.error) ||
            `Échec d’envoi sur Cloudflare R2 (${upstream.status}).`,
        });
        return;
      }
      res.json({
        ok: true,
        fileId,
        revision: typeof data.revision === 'number' ? data.revision : expectedRevision + 1,
        sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : bytes.length,
        sha256: typeof data.sha256 === 'string' ? data.sha256 : undefined,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
        message: 'Sauvegarde complète envoyée sur Cloudflare R2.',
      });
    } catch {
      res.status(502).json({ ok: false, message: 'Erreur réseau lors de l’envoi vers R2.' });
    }
  });

  // Download a binary backup or file from Cloudflare R2 (/v1/cloud/file?fileId=...)
  app.get('/api/cloud/file', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const cloudToken = extractBearer(req);
    const fileId = typeof req.query.fileId === 'string' ? req.query.fileId.trim() : '';

    if (!cloudToken) {
      res.status(401).json({ ok: false, message: 'Jeton Cloud manquant.' });
      return;
    }
    if (!VALID_FILE_ID.test(fileId)) {
      res.status(400).json({ ok: false, message: 'Identifiant de fichier invalide.' });
      return;
    }

    try {
      const upstream = await fetch(
        `${cfg.workerUrl}/v1/cloud/file?fileId=${encodeURIComponent(fileId)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${cloudToken}` },
        },
      );
      if (!upstream.ok) {
        const data = await safeReadJson(upstream);
        res.status(upstream.status).json({
          ok: false,
          message:
            (typeof data.error === 'string' && data.error) ||
            `Fichier R2 introuvable (${upstream.status}).`,
        });
        return;
      }
      const arrayBuf = await upstream.arrayBuffer();
      const revisionHeader = Number(upstream.headers.get('X-AppForge-Revision') || 0);
      res.json({
        ok: true,
        fileId,
        revision: revisionHeader,
        sizeBytes: arrayBuf.byteLength,
        sha256: upstream.headers.get('X-AppForge-SHA256') || undefined,
        contentBase64: Buffer.from(arrayBuf).toString('base64'),
      });
    } catch {
      res.status(502).json({ ok: false, message: 'Erreur réseau lors du téléchargement R2.' });
    }
  });

  // Push versioned snapshot to AppForge D1 (/v1/cloud/snapshot)
  app.post('/api/sync/push', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const cloudToken = typeof req.body?.cloudToken === 'string' ? req.body.cloudToken.trim() : '';
    const expectedRevision = Number.isInteger(req.body?.expectedRevision)
      ? Number(req.body.expectedRevision)
      : 0;
    const snapshot = req.body?.snapshot;

    if (!cloudToken) {
      res.status(200).json({
        configured: true,
        synced: false,
        message: 'Activez d’abord une licence ou un essai 168 h pour obtenir un jeton Cloud signé.',
      });
      return;
    }

    if (!snapshot || typeof snapshot !== 'object') {
      res.status(400).json({ configured: true, synced: false, message: 'Instantané manquant.' });
      return;
    }

    const bodyText = JSON.stringify({ expectedRevision, snapshot });
    if (Buffer.byteLength(bodyText, 'utf8') > MAX_SNAPSHOT_BYTES) {
      res.status(413).json({
        configured: true,
        synced: false,
        tooLarge: true,
        message:
          'La sauvegarde dépasse 450 Ko sur D1. Utilisez l’option « Instantané D1 allégé (sans photos) » ou sauvegardez l’archive complète sur Cloudflare R2 (20–100 Mo).',
      });
      return;
    }

    try {
      const upstream = await fetch(`${cfg.workerUrl}/v1/cloud/snapshot?resource=default`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cloudToken}`,
        },
        body: bodyText,
      });
      const data = await safeReadJson(upstream);

      if (upstream.status === 409) {
        res.status(409).json({
          configured: true,
          synced: false,
          conflict: true,
          revision: typeof data.revision === 'number' ? data.revision : undefined,
          message: 'Conflit de révision détecté (HTTP 409). Choisissez entre charger la version Cloud ou renvoyer votre copie locale.',
        });
        return;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({
          configured: true,
          synced: false,
          message:
            (typeof data.error === 'string' && data.error) ||
            `Échec de synchronisation Cloudflare (${upstream.status}).`,
        });
        return;
      }

      res.json({
        configured: true,
        synced: true,
        revision: typeof data.revision === 'number' ? data.revision : expectedRevision + 1,
        syncedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
        message: 'Instantané synchronisé sur Cloudflare D1.',
      });
    } catch {
      res.status(502).json({
        configured: true,
        synced: false,
        message: 'Erreur réseau lors de l’envoi vers Cloudflare D1.',
      });
    }
  });

  // Pull versioned snapshot from AppForge D1 (/v1/cloud/snapshot)
  app.get('/api/sync/pull', async (req: Request, res: Response) => {
    const cfg = getAppForgeConfig();
    const cloudToken = extractBearer(req);

    if (!cloudToken) {
      res.status(200).json({
        configured: true,
        snapshot: null,
        message: 'Activez d’abord une licence ou un essai 168 h pour accéder à la sauvegarde Cloud.',
      });
      return;
    }

    try {
      const upstream = await fetch(`${cfg.workerUrl}/v1/cloud/snapshot?resource=default`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${cloudToken}` },
      });
      const data = await safeReadJson(upstream);
      if (!upstream.ok) {
        res.status(upstream.status).json({
          configured: true,
          snapshot: null,
          message:
            (typeof data.error === 'string' && data.error) ||
            `Impossible de récupérer la sauvegarde Cloud (${upstream.status}).`,
        });
        return;
      }
      res.json({
        configured: true,
        revision: typeof data.revision === 'number' ? data.revision : 0,
        snapshot: data.snapshot ?? null,
        syncedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
        message:
          data.snapshot
            ? `Sauvegarde Cloud récupérée (révision ${String(data.revision ?? 0)}).`
            : 'Aucune sauvegarde Cloud enregistrée pour cette licence.',
      });
    } catch {
      res.status(502).json({
        configured: true,
        snapshot: null,
        message: 'Erreur réseau lors de la lecture Cloudflare D1.',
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

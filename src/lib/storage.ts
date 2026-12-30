import { INITIAL_STATE } from '../data/seed';
import type {
  BiznakaState,
  CloudConfigStatus,
  CloudFileMeta,
  CloudQuotaInfo,
  LicenseSession,
  Order,
} from '../types/biznaka';

const STORAGE_KEY = 'biznaka_workspace_state_v2';
const LEGACY_STORAGE_KEY = 'biznaka_workspace_state_v1';
const LICENSE_KEY = 'biznaka_appforge_session_v1';

function generateInstallationId(): string {
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return `bz-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export function normalizeOrder(raw: Partial<Order>): Order {
  const items = Array.isArray(raw.items) ? raw.items : [];
  const subtotal = items.reduce((s, i) => s + (i.qty || 0) * (i.unitPriceAr || 0), 0);
  const total = Math.max(0, subtotal + (raw.deliveryFeeAr || 0) - (raw.discountAr || 0));
  const paid =
    typeof raw.amountPaidAr === 'number'
      ? raw.amountPaidAr
      : raw.paymentStatus === 'verifie'
        ? total
        : 0;

  return {
    id: raw.id || `o-${Date.now()}`,
    reference: raw.reference || 'BZ-000',
    createdAt: raw.createdAt || new Date().toISOString(),
    channel: raw.channel || 'facebook',
    saleType: raw.saleType === 'gros' ? 'gros' : 'detail',
    status: raw.status || 'nouvelle',
    customerId: raw.customerId || '',
    customerName: raw.customerName || 'Client',
    customerPhone: raw.customerPhone || '',
    city: raw.city || 'Antananarivo',
    district: raw.district || '',
    addressNote: raw.addressNote || '',
    deliveryMode: raw.deliveryMode || 'motard_tana',
    courierId: raw.courierId,
    courierName: raw.courierName || '',
    courierSettled: Boolean(raw.courierSettled ?? raw.paymentStatus === 'verifie'),
    deliveryFeeAr: Number(raw.deliveryFeeAr) || 0,
    discountAr: Number(raw.discountAr) || 0,
    paymentMethod: raw.paymentMethod || 'mvola',
    paymentStatus: raw.paymentStatus || 'en_attente',
    amountPaidAr: paid,
    paymentReference: raw.paymentReference || '',
    dueDate: raw.dueDate,
    items,
    note: raw.note || '',
  };
}

export function normalizeState(parsed: Partial<BiznakaState>): BiznakaState {
  return {
    categories:
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : INITIAL_STATE.categories,
    products: Array.isArray(parsed.products) ? parsed.products : INITIAL_STATE.products,
    orders: Array.isArray(parsed.orders)
      ? parsed.orders.map((o) => normalizeOrder(o))
      : INITIAL_STATE.orders,
    customers: Array.isArray(parsed.customers) ? parsed.customers : INITIAL_STATE.customers,
    suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : INITIAL_STATE.suppliers,
    purchases: Array.isArray(parsed.purchases) ? parsed.purchases : INITIAL_STATE.purchases,
    couriers: Array.isArray(parsed.couriers) ? parsed.couriers : INITIAL_STATE.couriers,
    transactions: Array.isArray(parsed.transactions)
      ? parsed.transactions
      : INITIAL_STATE.transactions,
    manualDebts: Array.isArray(parsed.manualDebts)
      ? parsed.manualDebts
      : INITIAL_STATE.manualDebts,
    zones: Array.isArray(parsed.zones) ? parsed.zones : INITIAL_STATE.zones,
    settings: parsed.settings
      ? { ...INITIAL_STATE.settings, ...parsed.settings }
      : INITIAL_STATE.settings,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
  };
}

export function loadLocalState(): BiznakaState {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<BiznakaState>;
    if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) {
      return INITIAL_STATE;
    }
    return normalizeState(parsed);
  } catch {
    return INITIAL_STATE;
  }
}

export function saveLocalState(state: BiznakaState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues safely
  }
}

/**
 * Removes inline base64 data URLs before pushing to D1 (450 KB cap),
 * while preserving external/static asset paths. Full images stay in R2 backups.
 */
export function buildLightSnapshotForD1(state: BiznakaState): BiznakaState {
  return {
    ...state,
    settings: {
      ...state.settings,
      ownerAvatarUrl:
        state.settings.ownerAvatarUrl?.startsWith('data:')
          ? undefined
          : state.settings.ownerAvatarUrl,
    },
    products: state.products.map((p) =>
      p.imageUrl?.startsWith('data:') ? { ...p, imageUrl: undefined } : p,
    ),
  };
}

const DEFAULT_APPFORGE_WORKER_URL = 'https://appforge-license-api.lalainaadclick.workers.dev';
const DEFAULT_APPFORGE_PRODUCT_ID = 'BIZNAKA';
const MAX_SNAPSHOT_BYTES = 450_000;
const MAX_R2_FILE_BYTES = 10 * 1024 * 1024;
const VALID_FILE_ID = /^[A-Za-z0-9_-]{1,80}$/;

function getWorkerConfig() {
  const envUrl =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_APPFORGE_LICENSE_API_URL) || '';
  const envProd =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_APPFORGE_PRODUCT_ID) || '';
  return {
    workerUrl: String(envUrl || DEFAULT_APPFORGE_WORKER_URL)
      .trim()
      .replace(/\/$/, ''),
    productId: String(envProd || DEFAULT_APPFORGE_PRODUCT_ID)
      .trim()
      .toUpperCase(),
  };
}

async function safeJson(res: Response): Promise<Record<string, unknown>> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return {};
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function isLicenseSessionActive(session: LicenseSession): boolean {
  if (!session.token) return false;
  if (session.expired || session.revoked) return false;
  if (session.expiresAt) {
    const expMs = new Date(session.expiresAt).getTime();
    if (Number.isFinite(expMs) && expMs <= Date.now()) {
      return false;
    }
  }
  return true;
}

export function isLicenseSessionExpired(session: LicenseSession): boolean {
  if (session.expired || session.revoked) return true;
  if (session.token && session.expiresAt) {
    const expMs = new Date(session.expiresAt).getTime();
    if (Number.isFinite(expMs) && expMs <= Date.now()) {
      return true;
    }
  }
  return false;
}

export interface LicenseExpiryInfo {
  hasToken: boolean;
  hasExpiry: boolean;
  isPerpetual: boolean;
  isExpired: boolean;
  isRevoked: boolean;
  expiresAt?: string;
  msRemaining: number | null;
  daysRemaining: number | null;
  hoursRemaining: number | null;
  isExpiringSoon: boolean;
}

export function getLicenseExpiryInfo(
  session: LicenseSession,
  reminderThresholdDays = 7,
): LicenseExpiryInfo {
  const hasToken = Boolean(session.token);
  const isRevoked = Boolean(session.revoked);
  const hasExpiry = Boolean(session.expiresAt);
  const expMs = session.expiresAt ? new Date(session.expiresAt).getTime() : NaN;
  const validExpMs = Number.isFinite(expMs) ? expMs : null;
  const msRemaining = validExpMs !== null ? validExpMs - Date.now() : null;
  const isExpired =
    Boolean(session.expired) ||
    isRevoked ||
    (hasToken && msRemaining !== null && msRemaining <= 0);
  const isPerpetual = hasToken && !hasExpiry && !isExpired && !isRevoked;

  const hoursRemaining =
    msRemaining !== null ? Math.max(0, Math.ceil(msRemaining / (1000 * 60 * 60))) : null;
  const daysRemaining =
    msRemaining !== null ? Math.max(0, Math.ceil(msRemaining / (1000 * 60 * 60 * 24))) : null;
  const isExpiringSoon =
    hasToken &&
    !isExpired &&
    !isRevoked &&
    daysRemaining !== null &&
    daysRemaining <= reminderThresholdDays;

  return {
    hasToken,
    hasExpiry,
    isPerpetual,
    isExpired,
    isRevoked,
    expiresAt: session.expiresAt,
    msRemaining,
    daysRemaining,
    hoursRemaining,
    isExpiringSoon,
  };
}

export function loadLicenseSession(): LicenseSession {
  try {
    const raw = window.localStorage.getItem(LICENSE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LicenseSession>;
      if (parsed && typeof parsed.installationId === 'string' && parsed.installationId.length >= 16) {
        return {
          installationId: parsed.installationId,
          token: typeof parsed.token === 'string' ? parsed.token : '',
          cloudToken: typeof parsed.cloudToken === 'string' ? parsed.cloudToken : '',
          cloudExpiresAt:
            typeof parsed.cloudExpiresAt === 'string' ? parsed.cloudExpiresAt : undefined,
          cloudEnabled:
            typeof parsed.cloudEnabled === 'boolean' ? parsed.cloudEnabled : undefined,
          kind: typeof parsed.kind === 'string' ? parsed.kind : undefined,
          licenseMode: typeof parsed.licenseMode === 'string' ? parsed.licenseMode : undefined,
          expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : undefined,
          expired: Boolean(parsed.expired),
          revoked: Boolean(parsed.revoked),
          lastVerifiedAt:
            typeof parsed.lastVerifiedAt === 'string' ? parsed.lastVerifiedAt : undefined,
          revision: Number.isInteger(parsed.revision) ? Number(parsed.revision) : 0,
          lastCloudSyncAt:
            typeof parsed.lastCloudSyncAt === 'string' ? parsed.lastCloudSyncAt : undefined,
          lastLocalBackupAt:
            typeof parsed.lastLocalBackupAt === 'string' ? parsed.lastLocalBackupAt : undefined,
          backupRevision: Number.isInteger(parsed.backupRevision)
            ? Number(parsed.backupRevision)
            : 0,
        };
      }
    }
  } catch {
    // fallback below
  }
  const fresh: LicenseSession = {
    installationId: generateInstallationId(),
    token: '',
    cloudToken: '',
    revision: 0,
    backupRevision: 0,
  };
  saveLicenseSession(fresh);
  return fresh;
}

export function saveLicenseSession(session: LicenseSession): void {
  try {
    window.localStorage.setItem(LICENSE_KEY, JSON.stringify(session));
  } catch {
    // Ignore safely
  }
}

export function isCloudTokenExpiringSoon(session: LicenseSession, skewMs = 60_000): boolean {
  if (!session.cloudToken) return true;
  if (!session.cloudExpiresAt) return false;
  const expMs = new Date(session.cloudExpiresAt).getTime();
  return Number.isFinite(expMs) && expMs <= Date.now() + skewMs;
}

function formatCloudHttpError(
  status: number,
  data: Record<string, unknown>,
  fallback: string,
): string {
  const apiError = typeof data.error === 'string' ? data.error : '';
  if (status === 429) {
    return apiError || 'Quota journalier de requêtes Cloud atteint. Réessayez demain.';
  }
  if (status === 413) {
    return apiError || 'Quota de stockage Cloud ou taille maximale dépassée.';
  }
  if (status === 403) {
    return apiError || 'Accès Cloud désactivé ou licence suspendue pour cet appareil.';
  }
  if (status === 401) {
    return apiError || 'Jeton Cloud expiré ou invalide.';
  }
  return apiError || fallback;
}

export async function fetchCloudConfigStatus(): Promise<CloudConfigStatus | null> {
  const cfg = getWorkerConfig();
  return {
    provider: 'appforge-cloudflare-v3',
    workerUrl: cfg.workerUrl,
    productId: cfg.productId,
    cloudConfigured: Boolean(cfg.workerUrl),
    licenseConfigured: true,
    r2Supported: true,
    mode: 'cloudflare',
    protocol: 'appforge-license-v1',
    trialHours: 168,
  };
}

export async function checkWorkerHealth(): Promise<{
  ok: boolean;
  service?: string;
  time?: string;
  message?: string;
}> {
  const cfg = getWorkerConfig();
  try {
    const res = await fetch(`${cfg.workerUrl}/health`, { method: 'GET' });
    const data = await safeJson(res);
    return {
      ok: Boolean(res.ok && data.ok),
      service: typeof data.service === 'string' ? data.service : 'AppForge License API',
      time: typeof data.time === 'string' ? data.time : new Date().toISOString(),
    };
  } catch {
    return {
      ok: false,
      message: 'Impossible de joindre le Worker Cloudflare AppForge. Vérifiez votre connexion internet.',
    };
  }
}

export async function startAppForgeTrial(installationId: string): Promise<{
  ok: boolean;
  token?: string;
  cloudAccess?: { enabled: boolean; token: string; expiresAt?: string } | null;
  expiresAt?: string;
  message: string;
}> {
  const cfg = getWorkerConfig();
  if (!installationId || installationId.trim().length < 16 || installationId.trim().length > 120) {
    return { ok: false, message: 'Identifiant d’installation invalide.' };
  }
  try {
    const res = await fetch(`${cfg.workerUrl}/v1/trial`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: cfg.productId, installationId: installationId.trim() }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      return {
        ok: false,
        message: formatCloudHttpError(
          res.status,
          data,
          `Impossible de démarrer l’essai pour ${cfg.productId} (code ${res.status}). Vérifiez que le produit est actif dans AppForge.`,
        ),
      };
    }
    const rawCloud = data.cloudAccess as
      | { enabled?: unknown; token?: unknown; expiresAt?: unknown }
      | undefined;
    const cloudToken = rawCloud && typeof rawCloud.token === 'string' ? rawCloud.token : '';
    const cloudEnabled = rawCloud
      ? Boolean(rawCloud.enabled ?? Boolean(cloudToken))
      : Boolean(cloudToken);
    const cloudExpiresAt =
      rawCloud && typeof rawCloud.expiresAt === 'string' ? rawCloud.expiresAt : undefined;
    return {
      ok: true,
      token: typeof data.token === 'string' ? data.token : '',
      cloudAccess: {
        enabled: cloudEnabled,
        token: cloudToken,
        expiresAt: cloudExpiresAt,
      },
      expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
      message: 'Essai gratuit 168 h (7 jours) activé via AppForge Cloudflare.',
    };
  } catch {
    return {
      ok: false,
      message: 'Connexion impossible au serveur de licence AppForge. Vérifiez internet et réessayez.',
    };
  }
}

export async function activateAppForgeLicense(
  installationId: string,
  code: string,
): Promise<{
  ok: boolean;
  token?: string;
  licenseMode?: string;
  cloudAccess?: { enabled: boolean; token: string; expiresAt?: string } | null;
  expiresAt?: string;
  message: string;
}> {
  const cfg = getWorkerConfig();
  const normalizedCode = code.trim().toUpperCase();
  if (!installationId || installationId.trim().length < 16 || installationId.trim().length > 120) {
    return { ok: false, message: 'Identifiant d’installation invalide.' };
  }
  if (normalizedCode.length < 12 || normalizedCode.length > 80) {
    return {
      ok: false,
      message: 'Renseignez un code de licence complet (12 à 80 caractères, ex. APF-XXXXX-XXXXX-XXXXX-XXXXX).',
    };
  }
  try {
    const res = await fetch(`${cfg.workerUrl}/v1/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: cfg.productId,
        code: normalizedCode,
        installationId: installationId.trim(),
      }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      return {
        ok: false,
        message: formatCloudHttpError(
          res.status,
          data,
          `Activation refusée par le serveur (code ${res.status}).`,
        ),
      };
    }
    const rawCloud = data.cloudAccess as
      | { enabled?: unknown; token?: unknown; expiresAt?: unknown }
      | undefined;
    const cloudToken = rawCloud && typeof rawCloud.token === 'string' ? rawCloud.token : '';
    const cloudEnabled = rawCloud
      ? Boolean(rawCloud.enabled ?? Boolean(cloudToken))
      : false;
    const cloudExpiresAt =
      rawCloud && typeof rawCloud.expiresAt === 'string' ? rawCloud.expiresAt : undefined;
    return {
      ok: true,
      token: typeof data.token === 'string' ? data.token : '',
      licenseMode: typeof data.licenseMode === 'string' ? data.licenseMode : 'individual',
      cloudAccess: {
        enabled: cloudEnabled,
        token: cloudToken,
        expiresAt: cloudExpiresAt,
      },
      expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
      message: cloudEnabled
        ? 'Licence BIZNAKA activée avec accès Cloud sur AppForge.'
        : 'Licence BIZNAKA activée (Cloud D1/R2 non inclus sur cette clé).',
    };
  } catch {
    return {
      ok: false,
      message: 'Impossible de joindre le serveur d’activation Cloudflare. Vérifiez votre connexion.',
    };
  }
}

export async function verifyCloudLicense(
  installationId: string,
  token: string,
): Promise<{
  configured: boolean;
  valid: boolean;
  expired?: boolean;
  revoked?: boolean;
  invalid?: boolean;
  kind?: string;
  licenseMode?: string;
  expiresAt?: string;
  cloudEnabled?: boolean;
  offline?: boolean;
  message: string;
}> {
  const cfg = getWorkerConfig();
  if (!installationId || !token) {
    const health = await checkWorkerHealth();
    return {
      configured: true,
      valid: false,
      offline: !health.ok,
      message: health.ok
        ? `Worker AppForge joignable. Activez un essai 168 h ou une licence pour le produit ${cfg.productId}.`
        : 'Impossible de joindre le Worker Cloudflare AppForge.',
    };
  }

  try {
    const res = await fetch(`${cfg.workerUrl}/v1/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: cfg.productId,
        token: token.trim(),
        installationId: installationId.trim(),
      }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.active) {
      return {
        configured: true,
        valid: false,
        expired: Boolean(data.expired),
        revoked: Boolean(data.revoked),
        invalid: Boolean(data.invalid || res.status === 401 || res.status === 403),
        message:
          (typeof data.error === 'string' && data.error) || 'Licence inactive, révoquée ou expirée.',
      };
    }
    return {
      configured: true,
      valid: true,
      expired: false,
      revoked: false,
      invalid: false,
      kind: typeof data.kind === 'string' ? data.kind : undefined,
      licenseMode: typeof data.licenseMode === 'string' ? data.licenseMode : undefined,
      expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
      cloudEnabled: Boolean(data.cloudEnabled ?? data.kind === 'trial'),
      message:
        data.kind === 'trial'
          ? 'Essai gratuit AppForge actif.'
          : 'Licence commerciale AppForge active.',
    };
  } catch {
    return {
      configured: true,
      valid: false,
      offline: true,
      message: 'Erreur réseau lors de la vérification AppForge (mode hors ligne).',
    };
  }
}

export async function renewAppForgeCloudToken(session: LicenseSession): Promise<{
  ok: boolean;
  session: LicenseSession;
  cloudToken?: string;
  cloudExpiresAt?: string;
  cloudDisabled?: boolean;
  expired?: boolean;
  revoked?: boolean;
  rateLimited?: boolean;
  offline?: boolean;
  message: string;
}> {
  const cfg = getWorkerConfig();
  if (!session.token || !session.installationId) {
    return {
      ok: false,
      session,
      message: 'Activez d’abord une licence ou un essai 168 h.',
    };
  }

  try {
    const res = await fetch(`${cfg.workerUrl}/v1/cloud/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: cfg.productId,
        installationId: session.installationId.trim(),
        licenseToken: session.token.trim(),
      }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      const expired = Boolean(data.expired);
      const revoked = Boolean(data.revoked || data.invalid);
      const cloudDisabled =
        res.status === 403 && !expired && !revoked && data.enabled === false;
      const rateLimited = res.status === 429;

      if (expired || revoked) {
        const invalidated: LicenseSession = {
          ...session,
          token: '',
          cloudToken: '',
          cloudExpiresAt: undefined,
          expired,
          revoked,
          lastVerifiedAt: new Date().toISOString(),
        };
        saveLicenseSession(invalidated);
        return {
          ok: false,
          session: invalidated,
          expired,
          revoked,
          message: formatCloudHttpError(res.status, data, 'Licence expirée ou révoquée.'),
        };
      }

      if (cloudDisabled) {
        const disabledSession: LicenseSession = {
          ...session,
          cloudEnabled: false,
          cloudToken: '',
          cloudExpiresAt: undefined,
          lastVerifiedAt: new Date().toISOString(),
        };
        saveLicenseSession(disabledSession);
        return {
          ok: false,
          session: disabledSession,
          cloudDisabled: true,
          message: 'Cloud désactivé pour cette licence.',
        };
      }

      return {
        ok: false,
        session,
        rateLimited,
        message: formatCloudHttpError(
          res.status,
          data,
          `Impossible de renouveler le jeton Cloud (${res.status}).`,
        ),
      };
    }

    const nextCloudToken = typeof data.token === 'string' ? data.token : '';
    const nextCloudExpiresAt =
      typeof data.expiresAt === 'string' ? data.expiresAt : undefined;
    const enabled = Boolean(data.enabled ?? Boolean(nextCloudToken));

    const updated: LicenseSession = {
      ...session,
      cloudToken: nextCloudToken,
      cloudExpiresAt: nextCloudExpiresAt,
      cloudEnabled: enabled,
      expired: false,
      revoked: false,
      lastVerifiedAt: new Date().toISOString(),
    };
    saveLicenseSession(updated);

    return {
      ok: enabled && Boolean(nextCloudToken),
      session: updated,
      cloudToken: nextCloudToken,
      cloudExpiresAt: nextCloudExpiresAt,
      cloudDisabled: !enabled,
      message: enabled ? 'Jeton Cloud renouvelé.' : 'Cloud désactivé pour cette licence.',
    };
  } catch {
    return {
      ok: false,
      session,
      offline: true,
      message: 'Erreur réseau lors du renouvellement du jeton Cloud.',
    };
  }
}

export async function ensureValidCloudToken(
  session: LicenseSession,
  forceRenew = false,
): Promise<{
  ok: boolean;
  session: LicenseSession;
  cloudDisabled?: boolean;
  expired?: boolean;
  revoked?: boolean;
  message?: string;
}> {
  if (session.cloudEnabled === false) {
    return {
      ok: false,
      session,
      cloudDisabled: true,
      message: 'Cloud désactivé pour cette licence.',
    };
  }
  if (!session.token) {
    return {
      ok: false,
      session,
      message: 'Activez d’abord l’essai 168 h ou une licence pour utiliser le Cloud.',
    };
  }
  if (!forceRenew && !isCloudTokenExpiringSoon(session)) {
    return { ok: true, session };
  }
  const renewed = await renewAppForgeCloudToken(session);
  return {
    ok: renewed.ok,
    session: renewed.session,
    cloudDisabled: renewed.cloudDisabled,
    expired: renewed.expired,
    revoked: renewed.revoked,
    message: renewed.message,
  };
}

export async function runWithValidCloudToken<
  T extends { unauthorized?: boolean; message?: string },
>(
  session: LicenseSession,
  action: (cloudToken: string) => Promise<T>,
): Promise<{ session: LicenseSession; result: T | null; authError?: string; expired?: boolean; revoked?: boolean; cloudDisabled?: boolean }> {
  const ensured = await ensureValidCloudToken(session, false);
  if (!ensured.ok) {
    return {
      session: ensured.session,
      result: null,
      authError: ensured.message,
      expired: ensured.expired,
      revoked: ensured.revoked,
      cloudDisabled: ensured.cloudDisabled,
    };
  }
  const first = await action(ensured.session.cloudToken);
  if (!first.unauthorized) {
    return { session: ensured.session, result: first };
  }
  // Retry once with freshly renewed 6h cloud token
  const retried = await ensureValidCloudToken(ensured.session, true);
  if (!retried.ok) {
    return {
      session: retried.session,
      result: first,
      authError: retried.message,
      expired: retried.expired,
      revoked: retried.revoked,
      cloudDisabled: retried.cloudDisabled,
    };
  }
  const second = await action(retried.session.cloudToken);
  return { session: retried.session, result: second };
}

export async function fetchCloudQuota(
  cloudToken: string,
): Promise<CloudQuotaInfo & { unauthorized?: boolean; rateLimited?: boolean }> {
  const cfg = getWorkerConfig();
  if (!cloudToken) {
    return { ok: false, unauthorized: true, message: 'Jeton Cloud manquant.' };
  }
  try {
    const res = await fetch(`${cfg.workerUrl}/v1/cloud/quota`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${cloudToken}` },
    });
    const data = await safeJson(res);
    if (!res.ok) {
      return {
        ok: false,
        unauthorized: res.status === 401,
        rateLimited: res.status === 429,
        message: formatCloudHttpError(
          res.status,
          data,
          `Impossible de lire les quotas D1/R2 (${res.status}).`,
        ),
      };
    }
    return data as unknown as CloudQuotaInfo;
  } catch {
    return { ok: false, message: 'Erreur réseau lors de la lecture des quotas.' };
  }
}

export async function listCloudFiles(cloudToken: string): Promise<{
  ok: boolean;
  items: CloudFileMeta[];
  r2?: CloudQuotaInfo['r2'];
  unauthorized?: boolean;
  rateLimited?: boolean;
  message?: string;
}> {
  const cfg = getWorkerConfig();
  if (!cloudToken) {
    return { ok: false, items: [], unauthorized: true, message: 'Jeton Cloud manquant.' };
  }
  try {
    const res = await fetch(`${cfg.workerUrl}/v1/cloud/files`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${cloudToken}` },
    });
    const data = await safeJson(res);
    if (!res.ok) {
      return {
        ok: false,
        items: [],
        unauthorized: res.status === 401,
        rateLimited: res.status === 429,
        message: formatCloudHttpError(
          res.status,
          data,
          `Impossible de lister les fichiers R2 (${res.status}).`,
        ),
      };
    }
    return {
      ok: Boolean(data.ok ?? true),
      items: Array.isArray(data.items) ? (data.items as CloudFileMeta[]) : [],
      r2: data.r2 as CloudQuotaInfo['r2'],
    };
  } catch {
    return { ok: false, items: [], message: 'Erreur réseau R2.' };
  }
}

export async function uploadBackupToR2(
  state: BiznakaState,
  cloudToken: string,
  fileId: string,
  expectedRevision: number,
): Promise<{
  ok: boolean;
  conflict?: boolean;
  unauthorized?: boolean;
  rateLimited?: boolean;
  revision?: number;
  sizeBytes?: number;
  updatedAt?: string;
  message: string;
}> {
  const cfg = getWorkerConfig();
  if (!cloudToken) {
    return {
      ok: false,
      unauthorized: true,
      message: 'Activez une licence ou un essai pour utiliser R2.',
    };
  }
  if (!VALID_FILE_ID.test(fileId)) {
    return { ok: false, message: 'Identifiant de fichier R2 invalide.' };
  }
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_R2_FILE_BYTES) {
    return { ok: false, message: 'Taille de fichier hors limite R2 (max 10 Mo).' };
  }

  try {
    const res = await fetch(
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
    const data = await safeJson(res);
    if (res.status === 409) {
      return {
        ok: false,
        conflict: true,
        revision: typeof data.revision === 'number' ? data.revision : expectedRevision,
        message: 'Conflit de révision R2 (HTTP 409). Actualisez la liste des sauvegardes R2.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        unauthorized: res.status === 401,
        rateLimited: res.status === 429,
        message: formatCloudHttpError(
          res.status,
          data,
          `Échec d’envoi sur Cloudflare R2 (${res.status}).`,
        ),
      };
    }
    return {
      ok: true,
      revision: typeof data.revision === 'number' ? data.revision : expectedRevision + 1,
      sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : bytes.byteLength,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
      message: 'Sauvegarde complète envoyée sur Cloudflare R2.',
    };
  } catch {
    return { ok: false, message: 'Erreur réseau lors de l’envoi vers Cloudflare R2.' };
  }
}

export async function downloadBackupFromR2(
  cloudToken: string,
  fileId: string,
): Promise<{
  ok: boolean;
  unauthorized?: boolean;
  rateLimited?: boolean;
  revision?: number;
  sizeBytes?: number;
  snapshot?: BiznakaState;
  message?: string;
}> {
  const cfg = getWorkerConfig();
  if (!cloudToken) {
    return { ok: false, unauthorized: true, message: 'Jeton Cloud manquant.' };
  }
  if (!VALID_FILE_ID.test(fileId)) {
    return { ok: false, message: 'Identifiant de fichier invalide.' };
  }
  try {
    const res = await fetch(
      `${cfg.workerUrl}/v1/cloud/file?fileId=${encodeURIComponent(fileId)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${cloudToken}` },
      },
    );
    if (!res.ok) {
      const data = await safeJson(res);
      return {
        ok: false,
        unauthorized: res.status === 401,
        rateLimited: res.status === 429,
        message: formatCloudHttpError(
          res.status,
          data,
          `Fichier R2 introuvable (${res.status}).`,
        ),
      };
    }
    const arrayBuf = await res.arrayBuffer();
    const revision = Number(res.headers.get('X-AppForge-Revision') || 0);
    const decoded = new TextDecoder().decode(new Uint8Array(arrayBuf));
    const parsed = JSON.parse(decoded) as Partial<BiznakaState>;
    return {
      ok: true,
      revision,
      sizeBytes: arrayBuf.byteLength,
      snapshot: normalizeState(parsed),
    };
  } catch {
    return { ok: false, message: 'Archive R2 inaccessible, corrompue ou format incompatible.' };
  }
}

export async function pushSnapshotToCloud(
  snapshot: BiznakaState,
  cloudToken: string,
  expectedRevision: number,
): Promise<{
  configured: boolean;
  synced: boolean;
  conflict?: boolean;
  tooLarge?: boolean;
  unauthorized?: boolean;
  rateLimited?: boolean;
  revision?: number;
  remoteSnapshot?: BiznakaState | null;
  syncedAt?: string;
  message: string;
}> {
  const cfg = getWorkerConfig();
  if (!cloudToken) {
    return {
      configured: true,
      synced: false,
      unauthorized: true,
      message: 'Activez d’abord une licence ou un essai 168 h pour obtenir un jeton Cloud signé.',
    };
  }
  const bodyText = JSON.stringify({ expectedRevision, snapshot });
  const byteSize = new TextEncoder().encode(bodyText).byteLength;
  if (byteSize > MAX_SNAPSHOT_BYTES) {
    return {
      configured: true,
      synced: false,
      tooLarge: true,
      message:
        'La sauvegarde dépasse 450 Ko sur D1. Utilisez l’option « Instantané D1 allégé (sans photos) » ou sauvegardez l’archive complète sur Cloudflare R2.',
    };
  }
  try {
    const res = await fetch(`${cfg.workerUrl}/v1/cloud/snapshot?resource=default`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cloudToken}`,
      },
      body: bodyText,
    });
    const data = await safeJson(res);
    if (res.status === 409) {
      return {
        configured: true,
        synced: false,
        conflict: true,
        revision: typeof data.revision === 'number' ? data.revision : undefined,
        remoteSnapshot: data.snapshot
          ? normalizeState(data.snapshot as Partial<BiznakaState>)
          : null,
        message:
          'Conflit de révision détecté (HTTP 409). Choisissez entre charger la version Cloud ou renvoyer votre copie locale.',
      };
    }
    if (!res.ok) {
      return {
        configured: true,
        synced: false,
        unauthorized: res.status === 401,
        tooLarge: res.status === 413,
        rateLimited: res.status === 429,
        message: formatCloudHttpError(
          res.status,
          data,
          `Échec de synchronisation Cloudflare (${res.status}).`,
        ),
      };
    }
    return {
      configured: true,
      synced: true,
      revision: typeof data.revision === 'number' ? data.revision : expectedRevision + 1,
      syncedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
      message: 'Instantané synchronisé sur Cloudflare D1.',
    };
  } catch {
    return {
      configured: true,
      synced: false,
      message: 'Erreur réseau lors de l’envoi vers Cloudflare D1.',
    };
  }
}

export async function pullSnapshotFromCloud(cloudToken: string): Promise<{
  configured: boolean;
  unauthorized?: boolean;
  rateLimited?: boolean;
  revision?: number;
  snapshot: BiznakaState | null;
  syncedAt?: string;
  message: string;
}> {
  const cfg = getWorkerConfig();
  if (!cloudToken) {
    return {
      configured: true,
      unauthorized: true,
      snapshot: null,
      message: 'Activez d’abord une licence ou un essai 168 h pour accéder à la sauvegarde Cloud.',
    };
  }
  try {
    const res = await fetch(`${cfg.workerUrl}/v1/cloud/snapshot?resource=default`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${cloudToken}` },
    });
    const data = await safeJson(res);
    if (!res.ok) {
      return {
        configured: true,
        unauthorized: res.status === 401,
        rateLimited: res.status === 429,
        snapshot: null,
        message: formatCloudHttpError(
          res.status,
          data,
          `Impossible de récupérer la sauvegarde Cloud (${res.status}).`,
        ),
      };
    }
    const snap = data.snapshot ? normalizeState(data.snapshot as Partial<BiznakaState>) : null;
    return {
      configured: true,
      revision: typeof data.revision === 'number' ? data.revision : 0,
      snapshot: snap,
      syncedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
      message: snap
        ? `Sauvegarde Cloud récupérée (révision ${String(data.revision ?? 0)}).`
        : 'Aucune sauvegarde Cloud enregistrée pour cette licence.',
    };
  } catch {
    return {
      configured: true,
      snapshot: null,
      message: 'Erreur réseau lors de la lecture Cloudflare D1.',
    };
  }
}


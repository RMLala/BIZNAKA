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
          kind: typeof parsed.kind === 'string' ? parsed.kind : undefined,
          licenseMode: typeof parsed.licenseMode === 'string' ? parsed.licenseMode : undefined,
          expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : undefined,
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

export async function fetchCloudConfigStatus(): Promise<CloudConfigStatus | null> {
  try {
    const res = await fetch('/api/config/status');
    if (!res.ok) return null;
    return (await res.json()) as CloudConfigStatus;
  } catch {
    return null;
  }
}

export async function checkWorkerHealth(): Promise<{
  ok: boolean;
  service?: string;
  time?: string;
  message?: string;
}> {
  const res = await fetch('/api/cloud/health');
  return res.json();
}

export async function startAppForgeTrial(installationId: string): Promise<{
  ok: boolean;
  token?: string;
  cloudAccess?: { token?: string } | null;
  expiresAt?: string;
  message: string;
}> {
  const res = await fetch('/api/license/trial', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ installationId }),
  });
  return res.json();
}

export async function activateAppForgeLicense(
  installationId: string,
  code: string,
): Promise<{
  ok: boolean;
  token?: string;
  licenseMode?: string;
  cloudAccess?: { token?: string } | null;
  message: string;
}> {
  const res = await fetch('/api/license/activate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ installationId, code }),
  });
  return res.json();
}

export async function verifyCloudLicense(
  installationId: string,
  token: string,
): Promise<{
  configured: boolean;
  valid: boolean;
  kind?: string;
  licenseMode?: string;
  expiresAt?: string;
  cloudEnabled?: boolean;
  message: string;
}> {
  const res = await fetch('/api/license/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ installationId, token }),
  });
  return res.json();
}

export async function fetchCloudQuota(cloudToken: string): Promise<CloudQuotaInfo> {
  const res = await fetch('/api/cloud/quota', {
    headers: { Authorization: `Bearer ${cloudToken}` },
  });
  return res.json();
}

export async function listCloudFiles(cloudToken: string): Promise<{
  ok: boolean;
  items: CloudFileMeta[];
  r2?: CloudQuotaInfo['r2'];
  message?: string;
}> {
  const res = await fetch('/api/cloud/files', {
    headers: { Authorization: `Bearer ${cloudToken}` },
  });
  return res.json();
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function uploadBackupToR2(
  state: BiznakaState,
  cloudToken: string,
  fileId: string,
  expectedRevision: number,
): Promise<{
  ok: boolean;
  conflict?: boolean;
  revision?: number;
  sizeBytes?: number;
  updatedAt?: string;
  message: string;
}> {
  const contentBase64 = utf8ToBase64(JSON.stringify(state));
  const res = await fetch('/api/cloud/file', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cloudToken}`,
    },
    body: JSON.stringify({ fileId, expectedRevision, contentBase64 }),
  });
  return res.json();
}

export async function downloadBackupFromR2(
  cloudToken: string,
  fileId: string,
): Promise<{
  ok: boolean;
  revision?: number;
  sizeBytes?: number;
  snapshot?: BiznakaState;
  message?: string;
}> {
  const res = await fetch(`/api/cloud/file?fileId=${encodeURIComponent(fileId)}`, {
    headers: { Authorization: `Bearer ${cloudToken}` },
  });
  const data = (await res.json()) as {
    ok: boolean;
    revision?: number;
    sizeBytes?: number;
    contentBase64?: string;
    message?: string;
  };
  if (!data.ok || !data.contentBase64) {
    return { ok: false, message: data.message || 'Téléchargement R2 impossible.' };
  }
  try {
    const parsed = JSON.parse(base64ToUtf8(data.contentBase64)) as Partial<BiznakaState>;
    return {
      ok: true,
      revision: data.revision,
      sizeBytes: data.sizeBytes,
      snapshot: normalizeState(parsed),
    };
  } catch {
    return { ok: false, message: 'Archive R2 corrompue ou format incompatible.' };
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
  revision?: number;
  syncedAt?: string;
  message: string;
}> {
  const res = await fetch('/api/sync/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snapshot, cloudToken, expectedRevision }),
  });
  return res.json();
}

export async function pullSnapshotFromCloud(cloudToken: string): Promise<{
  configured: boolean;
  revision?: number;
  snapshot: BiznakaState | null;
  syncedAt?: string;
  message: string;
}> {
  const res = await fetch('/api/sync/pull', {
    headers: cloudToken ? { Authorization: `Bearer ${cloudToken}` } : {},
  });
  return res.json();
}

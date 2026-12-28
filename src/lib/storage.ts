import { INITIAL_STATE } from '../data/seed';
import type { BiznakaState, CloudConfigStatus } from '../types/biznaka';

const STORAGE_KEY = 'biznaka_workspace_state_v1';

export function loadLocalState(): BiznakaState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<BiznakaState>;
    if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) {
      return INITIAL_STATE;
    }
    return {
      products: parsed.products,
      orders: parsed.orders,
      customers: Array.isArray(parsed.customers) ? parsed.customers : INITIAL_STATE.customers,
      zones: Array.isArray(parsed.zones) ? parsed.zones : INITIAL_STATE.zones,
      settings: parsed.settings ? { ...INITIAL_STATE.settings, ...parsed.settings } : INITIAL_STATE.settings,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveLocalState(state: BiznakaState): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...state, updatedAt: new Date().toISOString() }),
    );
  } catch {
    // Ignore storage quota issues safely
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

export async function verifyCloudLicense(shopName: string): Promise<{
  configured: boolean;
  valid: boolean;
  plan?: string;
  expiresAt?: string;
  message: string;
}> {
  const res = await fetch('/api/license/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ shopName }),
  });
  return res.json();
}

export async function pushSnapshotToCloud(snapshot: BiznakaState): Promise<{
  configured: boolean;
  synced: boolean;
  syncedAt?: string;
  message: string;
}> {
  const res = await fetch('/api/sync/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snapshot }),
  });
  return res.json();
}

export async function pullSnapshotFromCloud(): Promise<{
  configured: boolean;
  snapshot: BiznakaState | null;
  syncedAt?: string;
  message: string;
}> {
  const res = await fetch('/api/sync/pull');
  return res.json();
}

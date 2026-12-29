import type { SecurityConfig } from '../types/biznaka';

const SECURITY_KEY = 'biznaka_security_config_v1';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

export function loadSecurityConfig(): SecurityConfig {
  try {
    const raw = window.localStorage.getItem(SECURITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SecurityConfig>;
      return {
        pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : undefined,
        pinSalt: typeof parsed.pinSalt === 'string' ? parsed.pinSalt : undefined,
        biometricEnabled: Boolean(parsed.biometricEnabled),
        biometricCredentialId:
          typeof parsed.biometricCredentialId === 'string'
            ? parsed.biometricCredentialId
            : undefined,
        autoLockMinutes:
          typeof parsed.autoLockMinutes === 'number' && Number.isFinite(parsed.autoLockMinutes)
            ? parsed.autoLockMinutes
            : 5,
        dismissedSetup: Boolean(parsed.dismissedSetup),
        failedAttempts: Number(parsed.failedAttempts) || 0,
        lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : undefined,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    autoLockMinutes: 5,
    failedAttempts: 0,
  };
}

export function saveSecurityConfig(config: SecurityConfig): void {
  try {
    window.localStorage.setItem(SECURITY_KEY, JSON.stringify(config));
  } catch {
    // ignore safely
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPin(pin: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSalt
    ? base64ToBytes(existingSalt)
    : crypto.getRandomValues(new Uint8Array(16));
  const salt = existingSalt || bytesToBase64(saltBytes);
  const enc = new TextEncoder();
  const payload = enc.encode(`biznaka-pin-v1:${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return { hash: bytesToHex(new Uint8Array(digest)), salt };
}

export async function verifyPin(
  pin: string,
  config: SecurityConfig,
): Promise<{ ok: boolean; nextConfig: SecurityConfig; lockedMsRemaining?: number }> {
  const now = Date.now();
  if (config.lockedUntil && config.lockedUntil > now) {
    return { ok: false, nextConfig: config, lockedMsRemaining: config.lockedUntil - now };
  }
  if (!config.pinHash || !config.pinSalt) {
    return { ok: true, nextConfig: { ...config, failedAttempts: 0, lockedUntil: undefined } };
  }
  const { hash } = await hashPin(pin, config.pinSalt);
  if (hash === config.pinHash) {
    const clean: SecurityConfig = { ...config, failedAttempts: 0, lockedUntil: undefined };
    saveSecurityConfig(clean);
    return { ok: true, nextConfig: clean };
  }
  const failedAttempts = (config.failedAttempts || 0) + 1;
  const lockedUntil = failedAttempts >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : undefined;
  const nextConfig: SecurityConfig = {
    ...config,
    failedAttempts: lockedUntil ? 0 : failedAttempts,
    lockedUntil,
  };
  saveSecurityConfig(nextConfig);
  return {
    ok: false,
    nextConfig,
    lockedMsRemaining: lockedUntil ? LOCKOUT_MS : undefined,
  };
}

interface NativeBiometricPlugin {
  checkAvailability(): Promise<{ available?: boolean; status?: number }>;
  authenticate(options?: {
    title?: string;
    subtitle?: string;
    negativeButtonText?: string;
  }): Promise<{ success?: boolean; error?: string }>;
}

function getNativeBiometricPlugin(): NativeBiometricPlugin | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: { BiznakaBiometric?: NativeBiometricPlugin };
        };
      }
    ).Capacitor;
    const plugin = cap?.Plugins?.BiznakaBiometric;
    if (plugin && typeof plugin.checkAvailability === 'function' && typeof plugin.authenticate === 'function') {
      return plugin;
    }
    return null;
  } catch {
    return null;
  }
}

export async function isPlatformBiometricAvailable(): Promise<boolean> {
  const nativeBio = getNativeBiometricPlugin();
  if (nativeBio) {
    try {
      const res = await nativeBio.checkAvailability();
      return Boolean(res?.available);
    } catch {
      return false;
    }
  }
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometric(ownerLabel: string): Promise<string | null> {
  const nativeBio = getNativeBiometricPlugin();
  if (nativeBio) {
    try {
      const avail = await nativeBio.checkAvailability();
      if (!avail?.available) return null;
      const auth = await nativeBio.authenticate({
        title: 'Activer la biométrie BIZNAKA',
        subtitle: ownerLabel || 'Confirmez avec votre empreinte ou visage',
        negativeButtonText: 'Annuler',
      });
      return auth?.success ? 'native-android-biometric' : null;
    } catch {
      return null;
    }
  }
  try {
    const available = await isPlatformBiometricAvailable();
    if (!available) return null;
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'BIZNAKA' },
        user: {
          id: userId,
          name: ownerLabel || 'proprietaire@biznaka',
          displayName: ownerLabel || 'Propriétaire BIZNAKA',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!credential) return null;
    return bytesToBase64(new Uint8Array(credential.rawId));
  } catch {
    return null;
  }
}

export async function authenticateBiometric(credentialId?: string): Promise<boolean> {
  const nativeBio = getNativeBiometricPlugin();
  if (nativeBio) {
    try {
      const avail = await nativeBio.checkAvailability();
      if (!avail?.available) return false;
      const auth = await nativeBio.authenticate({
        title: 'Déverrouiller BIZNAKA',
        subtitle: 'Utilisez votre empreinte ou reconnaissance faciale',
        negativeButtonText: 'Utiliser le PIN',
      });
      return Boolean(auth?.success);
    } catch {
      return false;
    }
  }
  try {
    const available = await isPlatformBiometricAvailable();
    if (!available || !credentialId) return false;
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64ToBytes(credentialId).buffer as ArrayBuffer,
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}

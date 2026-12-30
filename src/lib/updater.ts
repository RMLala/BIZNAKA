import { APP_VERSION } from './version';

export const DEFAULT_GITHUB_REPO = 'RMLala/BIZNAKA';

export interface AppUpdateCheckResult {
  ok: boolean;
  hasUpdate: boolean;
  notFound?: boolean;
  currentVersion: string;
  latestVersion?: string;
  releaseName?: string;
  releaseNotes?: string;
  publishedAt?: string;
  releaseUrl?: string;
  apkDownloadUrl?: string;
  error?: string;
}

function parseVersionParts(raw: string): number[] {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0];
  return cleaned.split('.').map((n) => {
    const parsed = parseInt(n, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  });
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseVersionParts(candidate);
  const b = parseVersionParts(current);
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i += 1) {
    const va = a[i] || 0;
    const vb = b[i] || 0;
    if (va > vb) return true;
    if (va < vb) return false;
  }
  return false;
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export async function checkGitHubReleaseUpdate(
  repo: string = DEFAULT_GITHUB_REPO,
): Promise<AppUpdateCheckResult> {
  const safeRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '') || DEFAULT_GITHUB_REPO;

  try {
    const res = await fetch(`https://api.github.com/repos/${safeRepo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });

    if (res.status === 404) {
      return {
        ok: true,
        hasUpdate: false,
        notFound: true,
        currentVersion: APP_VERSION,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        hasUpdate: false,
        currentVersion: APP_VERSION,
        error: `HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const latestTag = String(data.tag_name || '').trim();
    const latestVersion = latestTag.replace(/^v/i, '');
    const apkAsset = Array.isArray(data.assets)
      ? data.assets.find((a) => String(a.name || '').toLowerCase().endsWith('.apk'))
      : undefined;

    return {
      ok: true,
      hasUpdate: Boolean(latestVersion && isNewerVersion(latestVersion, APP_VERSION)),
      currentVersion: APP_VERSION,
      latestVersion: latestVersion || undefined,
      releaseName: data.name || latestTag || undefined,
      releaseNotes: data.body ? data.body.slice(0, 600) : undefined,
      publishedAt: data.published_at || undefined,
      releaseUrl: data.html_url || `https://github.com/${safeRepo}/releases`,
      apkDownloadUrl: apkAsset?.browser_download_url,
    };
  } catch (err) {
    return {
      ok: false,
      hasUpdate: false,
      currentVersion: APP_VERSION,
      error: err instanceof Error ? err.message : 'network_error',
    };
  }
}

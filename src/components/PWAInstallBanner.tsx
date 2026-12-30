import { useState } from 'react';
import { Download, ShieldAlert, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../lib/i18n';
import { PWAInstallButton } from './PWAInstallButton';

const DISMISS_KEY = 'biznaka_pwa_banner_dismissed_at';
const DISMISS_COOLDOWN_MS = 24 * 60 * 60 * 1000;

interface PWAInstallBannerProps {
  showBackupWarning?: boolean;
  onOpenSettings?: () => void;
}

export function PWAInstallBanner({
  showBackupWarning = false,
  onOpenSettings,
}: PWAInstallBannerProps) {
  const { isInstalled } = usePWAInstall();
  const { t } = useI18n();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(DISMISS_KEY);
      if (!raw) return false;
      const ts = Number(raw);
      return Number.isFinite(ts) && Date.now() - ts < DISMISS_COOLDOWN_MS;
    } catch {
      return false;
    }
  });

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  const showInstall = !isInstalled && !dismissed;
  if (!showInstall && !showBackupWarning) return null;

  return (
    <div className="space-y-2.5 mb-4 sm:mb-5 no-print">
      {showInstall && (
        <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/70 px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] leading-snug">
                {t('pwa_banner_title')}
              </p>
              <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                {t('pwa_banner_desc')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <PWAInstallButton prominent />
            <button
              type="button"
              onClick={handleDismiss}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-white/60 transition-colors"
              aria-label={t('pwa_banner_later')}
              title={t('pwa_banner_later')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {showBackupWarning && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-900">
          <div className="flex items-start gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-snug">
              <strong>{t('backup_warn_title')} :</strong> {t('backup_warn_desc')}
            </p>
          </div>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 whitespace-nowrap shrink-0 self-end sm:self-center"
            >
              <Download className="w-3.5 h-3.5" />
              {t('backup_export_now')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

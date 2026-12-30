import { useState } from 'react';
import { CheckCircle2, Download, Monitor, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../lib/i18n';

interface PWAInstallButtonProps {
  compact?: boolean;
  responsive?: boolean;
  prominent?: boolean;
  className?: string;
}

export function PWAInstallButton({
  compact = false,
  responsive = false,
  prominent = false,
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isEmbedded, swActive, install } =
    usePWAInstall();
  const { t, lang } = useI18n();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          isInstallable || prominent
            ? 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] shadow-sm'
            : 'border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent-soft-hover)]'
        } ${className}`}
        title={t('pwa_install_btn')}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        {responsive ? (
          <>
            <span className="sm:hidden">{t('pwa_install_short')}</span>
            <span className="hidden sm:inline">{t('pwa_install_btn')}</span>
          </>
        ) : (
          <span>{compact ? t('pwa_install_short') : t('pwa_install_btn')}</span>
        )}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-[1px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  {t('pwa_modal_title')}
                </h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {t('pwa_modal_subtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] shrink-0"
                aria-label={t('action_close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {swActive && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{t('pwa_ready_badge')}</span>
              </div>
            )}

            {isEmbedded && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 leading-relaxed">
                {t('pwa_embedded_note')}
              </div>
            )}

            <div className="space-y-3 text-xs text-[var(--text-secondary)]">
              <div
                className={`rounded-lg border p-3.5 space-y-1.5 ${
                  isAndroid
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border-color)]'
                }`}
              >
                <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <Smartphone className="w-4 h-4 text-[var(--accent)]" />
                  {t('pwa_android_title')}
                </p>
                {lang === 'mg' ? (
                  <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                    <li>Sokafy amin’ny <strong>Google Chrome</strong> ny BIZNAKA.</li>
                    <li>Tsindrio ny menu <strong>⋮</strong> eo ambony havanana.</li>
                    <li>
                      Safidio ny <strong>Installer l’application</strong> na{' '}
                      <strong>Ajouter à l’écran d’accueil</strong>.
                    </li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                    <li>Ouvrez BIZNAKA dans <strong>Google Chrome</strong>.</li>
                    <li>Touchez le menu <strong>⋮</strong> en haut à droite.</li>
                    <li>
                      Sélectionnez <strong>Installer l’application</strong> ou{' '}
                      <strong>Ajouter à l’écran d’accueil</strong>.
                    </li>
                  </ol>
                )}
              </div>

              <div
                className={`rounded-lg border p-3.5 space-y-1.5 ${
                  isIOS
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border-color)]'
                }`}
              >
                <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <Smartphone className="w-4 h-4 text-[var(--accent)]" />
                  {t('pwa_ios_title')}
                </p>
                {lang === 'mg' ? (
                  <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                    <li>Sokafy amin’ny <strong>Safari</strong> ny BIZNAKA.</li>
                    <li>Tsindrio ny bokotra <strong>Partager</strong>.</li>
                    <li>
                      Safidio ny <strong>Sur l’écran d’accueil</strong> avy eo{' '}
                      <strong>Ajouter</strong>.
                    </li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                    <li>Ouvrez BIZNAKA dans <strong>Safari</strong>.</li>
                    <li>Touchez le bouton <strong>Partager</strong>.</li>
                    <li>
                      Choisissez <strong>Sur l’écran d’accueil</strong> puis{' '}
                      <strong>Ajouter</strong>.
                    </li>
                  </ol>
                )}
              </div>

              <div
                className={`rounded-lg border p-3.5 space-y-1.5 ${
                  !isAndroid && !isIOS
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border-color)]'
                }`}
              >
                <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <Monitor className="w-4 h-4 text-[var(--accent)]" />
                  {t('pwa_desktop_title')}
                </p>
                {lang === 'mg' ? (
                  <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                    <li>Sokafy amin’ny onglet Chrome na Edge ny fampiharana.</li>
                    <li>
                      Tsindrio ny marika <strong>Installer</strong> eo amin’ny faran’ny adiresy
                      (na menu <strong>⋮ → Enregistrer et partager → Installer</strong>).
                    </li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                    <li>Ouvrez l’application dans un onglet Chrome ou Edge.</li>
                    <li>
                      Cliquez sur l’icône <strong>Installer</strong> dans la barre d’adresse à droite
                      (ou menu <strong>⋮ → Enregistrer et partager → Installer</strong>).
                    </li>
                  </ol>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-[11px] text-amber-900 leading-relaxed">
              <strong>{t('backup_warn_title')} :</strong> {t('backup_warn_desc')}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-lg bg-[var(--accent)] py-2.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)] transition-colors"
            >
              {t('action_understood')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

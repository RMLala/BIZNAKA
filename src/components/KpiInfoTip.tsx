import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';

interface KpiInfoTipProps {
  title: string;
  formula: string;
  detail?: string;
  className?: string;
}

export function KpiInfoTip({ title, formula, detail, className = '' }: KpiInfoTipProps) {
  const { pick } = useI18n();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const stop = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          stop(e);
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.stopPropagation();
          }
        }}
        title={`${title} — ${formula}`}
        aria-label={pick(`Formule : ${title}`, `Raikipikajy : ${title}`)}
        className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-slate-400 hover:text-[var(--accent)] hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 transition-colors shrink-0 ${className}`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/35 backdrop-blur-[1px]"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    {pick('Formule de calcul', 'Raikipikajy')}
                  </p>
                  <h3 className="mt-0.5 text-sm sm:text-base font-bold leading-snug">{title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={pick('Fermer', 'Hidio')}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                {formula}
              </div>

              {detail && (
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">{detail}</p>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-medium hover:opacity-90 transition-opacity"
                >
                  {pick('Compris', 'Azoko')}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

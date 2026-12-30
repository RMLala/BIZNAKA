import { Calendar } from 'lucide-react';
import type { PeriodFilterValue, PeriodPreset } from '../types/biznaka';
import { PERIOD_PRESET_LABELS, PERIOD_PRESET_LABELS_MG } from '../lib/period';
import { useI18n } from '../lib/i18n';

interface PeriodFilterProps {
  value: PeriodFilterValue;
  onChange: (next: PeriodFilterValue) => void;
  className?: string;
}

const PRESETS: PeriodPreset[] = [
  'all',
  'today',
  '7d',
  '30d',
  '90d',
  '6m',
  'this_month',
  'last_month',
  'this_year',
  'custom',
];

export function PeriodFilter({ value, onChange, className = '' }: PeriodFilterProps) {
  const { lang, pick } = useI18n();
  const labels = lang === 'mg' ? PERIOD_PRESET_LABELS_MG : PERIOD_PRESET_LABELS;

  return (
    <div className={`flex flex-wrap items-center gap-2 max-w-full ${className}`}>
      <div className="relative inline-flex items-center max-w-full">
        <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 pointer-events-none" />
        <select
          aria-label={pick('Filtrer par période', 'Sivana araka ny fe-potoana')}
          value={value.preset}
          onChange={(e) => {
            const preset = e.target.value as PeriodPreset;
            if (preset === 'custom' && !value.from && !value.to) {
              const today = new Date();
              const start = new Date(today);
              start.setDate(start.getDate() - 14);
              onChange({
                preset,
                from: start.toISOString().slice(0, 10),
                to: today.toISOString().slice(0, 10),
              });
            } else {
              onChange({ ...value, preset });
            }
          }}
          className="pl-8 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg max-w-full focus:outline-none focus:border-[#0F4C3A]"
        >
          {PRESETS.map((p) => (
            <option key={p} value={p}>
              {labels[p]}
            </option>
          ))}
        </select>
      </div>

      {value.preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs max-w-full">
          <input
            type="date"
            aria-label={pick('Date de début', 'Daty fanombohana')}
            value={value.from}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className="px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg max-w-full"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            aria-label={pick('Date de fin', 'Daty famaranana')}
            value={value.to}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className="px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg max-w-full"
          />
        </div>
      )}
    </div>
  );
}

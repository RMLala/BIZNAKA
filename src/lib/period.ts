import type { PeriodFilterValue, PeriodPreset } from '../types/biznaka';

export const DEFAULT_PERIOD: PeriodFilterValue = {
  preset: 'all',
  from: '',
  to: '',
};

export const PERIOD_PRESET_LABELS: Record<PeriodPreset, string> = {
  all: 'Toutes périodes',
  today: 'Aujourd’hui',
  '7d': '7 derniers jours',
  '30d': '30 derniers jours',
  '90d': '90 derniers jours',
  '6m': '6 derniers mois',
  this_month: 'Ce mois-ci',
  last_month: 'Mois dernier',
  this_year: 'Cette année',
  custom: 'Personnalisé',
};

export const PERIOD_PRESET_LABELS_MG: Record<PeriodPreset, string> = {
  all: 'Fe-potoana rehetra',
  today: 'Anio',
  '7d': '7 andro farany',
  '30d': '30 andro farany',
  '90d': '90 andro farany',
  '6m': '6 volana farany',
  this_month: 'Ity volana ity',
  last_month: 'Volana lasa',
  this_year: 'Ity taona ity',
  custom: 'Safidy manokana',
};

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPeriodBounds(period: PeriodFilterValue): { from: string | null; to: string | null } {
  const now = new Date();
  const todayKey = toDateKey(now);

  switch (period.preset) {
    case 'all':
      return { from: null, to: null };
    case 'today':
      return { from: todayKey, to: todayKey };
    case '7d': {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      return { from: toDateKey(start), to: todayKey };
    }
    case '30d': {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      return { from: toDateKey(start), to: todayKey };
    }
    case '90d': {
      const start = new Date(now);
      start.setDate(start.getDate() - 89);
      return { from: toDateKey(start), to: todayKey };
    }
    case '6m': {
      const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      return { from: toDateKey(start), to: todayKey };
    }
    case 'this_month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { from: toDateKey(start), to: toDateKey(end) };
    }
    case 'last_month': {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: toDateKey(start), to: toDateKey(end) };
    }
    case 'this_year': {
      const start = new Date(now.getFullYear(), 0, 1);
      return { from: toDateKey(start), to: todayKey };
    }
    case 'custom':
      return {
        from: period.from || null,
        to: period.to || null,
      };
    default:
      return { from: null, to: null };
  }
}

export function matchesPeriod(isoOrDate: string | undefined, period: PeriodFilterValue): boolean {
  if (period.preset === 'all') return true;
  if (!isoOrDate) return false;
  const key = isoOrDate.slice(0, 10);
  const { from, to } = getPeriodBounds(period);
  if (from && key < from) return false;
  if (to && key > to) return false;
  return true;
}

export function getPeriodLabel(period: PeriodFilterValue, lang: 'fr' | 'mg' = 'fr'): string {
  const labels = lang === 'mg' ? PERIOD_PRESET_LABELS_MG : PERIOD_PRESET_LABELS;
  if (period.preset !== 'custom') return labels[period.preset];
  if (period.from && period.to) return `${period.from} → ${period.to}`;
  if (period.from) return lang === 'mg' ? `Manomboka ${period.from}` : `Depuis ${period.from}`;
  if (period.to) return lang === 'mg' ? `Hatramin’ny ${period.to}` : `Jusqu’au ${period.to}`;
  return labels.custom;
}

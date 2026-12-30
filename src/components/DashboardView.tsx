import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus } from 'lucide-react';
import type {
  BiznakaState,
  Order,
  PeriodFilterValue,
  SaleType,
  SocialChannel,
} from '../types/biznaka';
import {
  OPERATING_EXPENSE_CATEGORIES,
  formatAr,
  formatDateShort,
  getChannelLabel,
  getOrderCostOfGoods,
  getOrderGrossMargin,
  getOrderRemaining,
  getOrderStatusMeta,
  getOrderSubtotal,
  getOrderTotal,
  getPaymentMethodLabel,
  getPurchaseLandedTotalAr,
  getSaleTypeLabel,
} from '../lib/format';
import { DEFAULT_PERIOD, getPeriodLabel, matchesPeriod } from '../lib/period';
import { useI18n } from '../lib/i18n';
import { PeriodFilter } from './PeriodFilter';
import { KpiInfoTip } from './KpiInfoTip';

export type DashboardJumpTarget =
  | { section: 'orders'; status?: 'actives' | 'toutes'; saleType?: SaleType | 'tous' }
  | { section: 'products'; lowStock?: boolean }
  | { section: 'finance'; tab: 'journal' | 'creances' | 'dettes'; direction?: 'in' | 'out' | 'tous' }
  | { section: 'logistics'; tab: 'livreurs' | 'paiements' | 'livraisons' }
  | { section: 'suppliers'; tab: 'achats' | 'fournisseurs' };

interface DashboardViewProps {
  state: BiznakaState;
  onJump: (target: DashboardJumpTarget) => void;
  onOpenNewOrder: () => void;
  onSelectOrder: (order: Order) => void;
}

const THEME_CHART_COLORS: Record<string, { primary: string; secondary: string; muted: string }> = {
  emerald: { primary: '#0F4C3A', secondary: '#C27A14', muted: '#64748B' },
  obsidian: { primary: '#D49A3A', secondary: '#34D399', muted: '#94A3B8' },
  indigo: { primary: '#1E3A5F', secondary: '#B4732A', muted: '#60728E' },
  terracotta: { primary: '#8A3B22', secondary: '#1E5640', muted: '#7C685C' },
};

function handleCardKeyDown(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    action();
  }
}

export function DashboardView({
  state,
  onJump,
  onOpenNewOrder,
  onSelectOrder,
}: DashboardViewProps) {
  const { lang, t, pick } = useI18n();
  const [period, setPeriod] = useState<PeriodFilterValue>(DEFAULT_PERIOD);
  const [chartDays, setChartDays] = useState<7 | 14 | 30 | 90 | 180 | 365>(30);
  const chartColors = THEME_CHART_COLORS[state.settings.theme || 'emerald'] || THEME_CHART_COLORS.emerald;

  const metrics = useMemo(() => {
    const periodOrders = state.orders.filter((o) => matchesPeriod(o.createdAt, period));
    const validOrders = periodOrders.filter((o) => o.status !== 'annulee');
    const periodTx = state.transactions.filter((tx) => matchesPeriod(tx.date, period));

    const totalRevenue = validOrders.reduce((sum, o) => sum + getOrderTotal(o), 0);
    const collectedRevenue = validOrders.reduce(
      (sum, o) => sum + Math.min(getOrderTotal(o), Math.max(0, o.amountPaidAr || 0)),
      0,
    );
    const avgBasket = validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
    const merchandiseNet = validOrders.reduce(
      (sum, o) => sum + Math.max(0, getOrderSubtotal(o) - o.discountAr),
      0,
    );
    const cogs = validOrders.reduce((sum, o) => sum + getOrderCostOfGoods(o, state.products), 0);
    const grossMargin = validOrders.reduce(
      (sum, o) => sum + getOrderGrossMargin(o, state.products),
      0,
    );
    const marginRate = merchandiseNet > 0 ? Math.round((grossMargin / merchandiseNet) * 100) : 0;

    // Operating expenses (exclude stock purchases/transit which are already accounted in COGS)
    const operatingExpenses = periodTx
      .filter((tx) => tx.direction === 'out' && OPERATING_EXPENSE_CATEGORIES.includes(tx.category))
      .reduce((s, tx) => s + tx.amountAr, 0);

    const allCashOut = periodTx
      .filter((tx) => tx.direction === 'out')
      .reduce((s, tx) => s + tx.amountAr, 0);

    const netResult = grossMargin - operatingExpenses;
    const netRate = totalRevenue > 0 ? Math.round((netResult / totalRevenue) * 100) : 0;

    const activeOrders = state.orders.filter(
      (o) =>
        o.status === 'nouvelle' ||
        o.status === 'confirmee' ||
        o.status === 'payee' ||
        o.status === 'en_livraison',
    ).length;

    const totalCash = state.transactions.reduce(
      (sum, tx) => sum + (tx.direction === 'in' ? tx.amountAr : -tx.amountAr),
      0,
    );

    const receivablesOrders = state.orders
      .filter((o) => o.status !== 'annulee')
      .reduce((s, o) => s + getOrderRemaining(o), 0);
    const receivablesManual = state.manualDebts
      .filter((d) => d.kind === 'creance')
      .reduce((s, d) => s + Math.max(0, d.totalAr - d.paidAr), 0);
    const totalReceivables = receivablesOrders + receivablesManual;

    const debtsPurchases = state.purchases
      .filter((p) => p.status !== 'annule')
      .reduce((s, p) => s + Math.max(0, getPurchaseLandedTotalAr(p) - p.amountPaidAr), 0);
    const debtsManual = state.manualDebts
      .filter((d) => d.kind === 'dette')
      .reduce((s, d) => s + Math.max(0, d.totalAr - d.paidAr), 0);
    const totalDebts = debtsPurchases + debtsManual;

    const cashWithCouriers = state.orders
      .filter((o) => o.status !== 'annulee' && !o.courierSettled && getOrderRemaining(o) > 0)
      .reduce((s, o) => s + getOrderRemaining(o), 0);

    const importsInTransit = state.purchases.filter(
      (p) => p.status === 'commande' || p.status === 'en_transit' || p.status === 'dedouanement',
    ).length;

    const lowStockProducts = state.products.filter(
      (p) => p.active && p.itemType !== 'service' && p.stock <= p.minStock,
    );

    // Retail vs Wholesale split
    const retailOrders = validOrders.filter((o) => (o.saleType || 'detail') === 'detail');
    const wholesaleOrders = validOrders.filter((o) => o.saleType === 'gros');
    const retailRevenue = retailOrders.reduce((s, o) => s + getOrderTotal(o), 0);
    const wholesaleRevenue = wholesaleOrders.reduce((s, o) => s + getOrderTotal(o), 0);

    // Goods vs Services split (line-level)
    const productTypeById = new Map(
      state.products.map((p) => [p.id, p.itemType === 'service' ? 'service' : 'bien']),
    );
    let goodsRevenue = 0;
    let servicesRevenue = 0;
    for (const order of validOrders) {
      for (const item of order.items) {
        const lineTotal = item.qty * item.unitPriceAr;
        const resolvedType =
          item.itemType || productTypeById.get(item.productId) || 'bien';
        if (resolvedType === 'service') {
          servicesRevenue += lineTotal;
        } else {
          goodsRevenue += lineTotal;
        }
      }
    }

    return {
      totalRevenue,
      collectedRevenue,
      avgBasket,
      cogs,
      grossMargin,
      marginRate,
      operatingExpenses,
      allCashOut,
      netResult,
      netRate,
      validCount: validOrders.length,
      activeOrders,
      totalCash,
      totalReceivables,
      totalDebts,
      cashWithCouriers,
      importsInTransit,
      lowStockProducts,
      retailCount: retailOrders.length,
      retailRevenue,
      wholesaleCount: wholesaleOrders.length,
      wholesaleRevenue,
      goodsRevenue,
      servicesRevenue,
    };
  }, [state, period]);

  const chartData = useMemo(() => {
    const today = new Date();
    const validOrders = state.orders.filter(
      (o) => o.status !== 'annulee' && matchesPeriod(o.createdAt, period),
    );

    if (chartDays <= 30) {
      const days: Array<{ key: string; label: string; revenue: number; cogs: number; margin: number }> = [];
      for (let i = chartDays - 1; i >= 0; i -= 1) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        days.push({
          key,
          label: d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }),
          revenue: 0,
          cogs: 0,
          margin: 0,
        });
      }
      const indexMap = new Map(days.map((item, idx) => [item.key, idx]));
      for (const order of validOrders) {
        const key = order.createdAt.slice(0, 10);
        const idx = indexMap.get(key);
        if (idx !== undefined) {
          days[idx].revenue += getOrderTotal(order);
          days[idx].cogs += getOrderCostOfGoods(order, state.products);
          days[idx].margin += getOrderGrossMargin(order, state.products);
        }
      }
      return days;
    }

    if (chartDays === 90) {
      const buckets: Array<{ key: string; from: string; to: string; label: string; revenue: number; cogs: number; margin: number }> = [];
      for (let w = 12; w >= 0; w -= 1) {
        const endD = new Date(today);
        endD.setDate(endD.getDate() - w * 7);
        const startD = new Date(endD);
        startD.setDate(startD.getDate() - 6);
        const fromStr = startD.toISOString().slice(0, 10);
        buckets.push({
          key: fromStr,
          from: fromStr,
          to: endD.toISOString().slice(0, 10),
          label: startD.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }),
          revenue: 0,
          cogs: 0,
          margin: 0,
        });
      }
      for (const order of validOrders) {
        const key = order.createdAt.slice(0, 10);
        const b = buckets.find((x) => key >= x.from && key <= x.to);
        if (b) {
          b.revenue += getOrderTotal(order);
          b.cogs += getOrderCostOfGoods(order, state.products);
          b.margin += getOrderGrossMargin(order, state.products);
        }
      }
      return buckets.map(({ key, label, revenue, cogs, margin }) => ({
        key,
        label,
        revenue,
        cogs,
        margin,
      }));
    }

    const monthCount = chartDays === 180 ? 6 : 12;
    const months: Array<{ key: string; label: string; revenue: number; cogs: number; margin: number }> = [];
    for (let m = monthCount - 1; m >= 0; m -= 1) {
      const d = new Date(today.getFullYear(), today.getMonth() - m, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        label: d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }),
        revenue: 0,
        cogs: 0,
        margin: 0,
      });
    }
    const indexMap = new Map(months.map((item, idx) => [item.key, idx]));
    for (const order of validOrders) {
      const key = order.createdAt.slice(0, 7);
      const idx = indexMap.get(key);
      if (idx !== undefined) {
        months[idx].revenue += getOrderTotal(order);
        months[idx].cogs += getOrderCostOfGoods(order, state.products);
        months[idx].margin += getOrderGrossMargin(order, state.products);
      }
    }
    return months;
  }, [state.orders, state.products, chartDays, period]);

  const channelBreakdown = useMemo(() => {
    const map = new Map<SocialChannel, { revenue: number; count: number }>();
    const valid = state.orders.filter(
      (o) => o.status !== 'annulee' && matchesPeriod(o.createdAt, period),
    );
    const grandTotal = valid.reduce((sum, o) => sum + getOrderTotal(o), 0) || 1;
    for (const order of valid) {
      const current = map.get(order.channel) || { revenue: 0, count: 0 };
      map.set(order.channel, {
        revenue: current.revenue + getOrderTotal(order),
        count: current.count + 1,
      });
    }
    return Array.from(map.entries())
      .map(([channel, stats]) => ({
        channel,
        label: getChannelLabel(channel, lang),
        ...stats,
        share: Math.round((stats.revenue / grandTotal) * 100),
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [state.orders, period, lang]);

  const recentOrders = useMemo(
    () =>
      [...state.orders]
        .filter((o) => matchesPeriod(o.createdAt, period))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [state.orders, period],
  );

  const saleTypeGrand = metrics.retailRevenue + metrics.wholesaleRevenue || 1;

  return (
    <div className="space-y-5 sm:space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <p className="text-xs text-slate-500 truncate">
            {state.settings.shopName} · {state.settings.city} · {getPeriodLabel(period, lang)}
          </p>
          <h1 className="mt-1 text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            {t('dash_title')}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
          <PeriodFilter value={period} onChange={setPeriod} />
          <button
            type="button"
            onClick={onOpenNewOrder}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 bg-[#0F4C3A] text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {t('dash_new_sale')}
          </button>
        </div>
      </div>

      {/* Primary Profitability Strip: 2-col seamless bento on mobile (0 gaps), 6-col balanced on md, 5-col strip on xl */}
      <div className="border border-slate-200 rounded-xl grid grid-cols-2 md:grid-cols-6 xl:grid-cols-5 gap-px bg-[var(--border-color)] overflow-hidden">
        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'orders', status: 'toutes' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'orders', status: 'toutes' }))}
          className="col-span-2 md:col-span-3 xl:col-span-1 bg-white p-3.5 sm:p-5 text-left hover:bg-slate-50 transition-colors group min-w-0 cursor-pointer"
        >
          <div className="text-[11px] sm:text-xs text-slate-500 flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 min-w-0">
              <span className="truncate">{t('dash_kpi_ca')}</span>
              <KpiInfoTip
                title={t('dash_kpi_ca')}
                formula={pick(
                  'Σ (Sous-total articles + Livraison − Remise)',
                  'Σ (Saran’ny entana + Fanaterana − Fampihenam-bidy)',
                )}
                detail={pick(
                  'Inclut toutes les commandes non annulées sur la période. Le panier moyen = CA ÷ Nombre de ventes.',
                  'Tafiditra daholo ny baiko tsy nofoanana mandritra ny fe-potoana. Saran’ny baiko iray = Vola niditra ÷ Isan’ny varotra.',
                )}
              />
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#0F4C3A] shrink-0" />
          </div>
          <div className="mt-1 sm:mt-2 flex flex-wrap xl:block items-baseline justify-between gap-x-2 gap-y-0.5">
            <p className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 font-mono tabular-nums break-words">
              {formatAr(metrics.totalRevenue)}
            </p>
            <p className="xl:mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
              {metrics.validCount} {t('dash_sale_count')} · {t('dash_avg')} {formatAr(metrics.avgBasket)}
            </p>
          </div>
          <p className="mt-0.5 text-[11px] text-emerald-700 font-mono tabular-nums truncate">
            {t('dash_collected')} : {formatAr(metrics.collectedRevenue)}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'suppliers', tab: 'achats' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'suppliers', tab: 'achats' }))}
          className="md:col-span-3 xl:col-span-1 bg-white p-3 sm:p-5 text-left hover:bg-slate-50 transition-colors group min-w-0 cursor-pointer"
        >
          <div className="text-[11px] sm:text-xs text-slate-500 flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 min-w-0">
              <span className="truncate">{t('dash_kpi_cogs')}</span>
              <KpiInfoTip
                title={t('dash_kpi_cogs')}
                formula={pick(
                  'Σ (Quantité vendue × Coût de revient unitaire)',
                  'Σ (Isa lafo × Vidy fototra iray)',
                )}
                detail={pick(
                  'Somme des coûts d’achat/importation ou coût direct des prestations vendues hors commandes annulées.',
                  'Fitambaran’ny vidim-pividianana/fafarana na vidy fototry ny serivisy lafo (tsy tafiditra ny nofoanana).',
                )}
              />
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#0F4C3A] shrink-0" />
          </div>
          <p className="mt-1 sm:mt-2 text-[15px] sm:text-xl font-bold tracking-tight text-slate-800 font-mono tabular-nums break-words">
            {formatAr(metrics.cogs)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 truncate">
            {t('dash_goods_sold')}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'products' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'products' }))}
          className="md:col-span-2 xl:col-span-1 bg-white p-3 sm:p-5 text-left hover:bg-slate-50 transition-colors group min-w-0 cursor-pointer"
        >
          <div className="text-[11px] sm:text-xs text-slate-500 flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 min-w-0">
              <span className="truncate">{t('dash_kpi_margin')}</span>
              <KpiInfoTip
                title={t('dash_kpi_margin')}
                formula={pick(
                  'Sous-total net (hors livraison & remise) − Coût de revient',
                  'Saran’entana madio (tsy misy fanaterana & fihenam-bidy) − Vidy fototra',
                )}
                detail={pick(
                  'Taux de marge = (Marge brute ÷ Sous-total net) × 100.',
                  'Tahan’ny tombony = (Tombony manta ÷ Saran’entana madio) × 100.',
                )}
              />
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#0F4C3A] shrink-0" />
          </div>
          <p className="mt-1 sm:mt-2 text-[15px] sm:text-xl font-bold tracking-tight text-emerald-700 font-mono tabular-nums break-words">
            {formatAr(metrics.grossMargin)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-emerald-700 font-mono tabular-nums">
            {t('dash_rate')} : {metrics.marginRate}%
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'finance', tab: 'journal', direction: 'out' })}
          onKeyDown={(e) =>
            handleCardKeyDown(e, () => onJump({ section: 'finance', tab: 'journal', direction: 'out' }))
          }
          className="md:col-span-2 xl:col-span-1 bg-white p-3 sm:p-5 text-left hover:bg-slate-50 transition-colors group min-w-0 cursor-pointer"
        >
          <div className="text-[11px] sm:text-xs text-slate-500 flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 min-w-0">
              <span className="truncate">{t('dash_kpi_expenses')}</span>
              <KpiInfoTip
                title={t('dash_kpi_expenses')}
                formula={pick(
                  'Σ Sorties de caisse (Pub, Emballage, Loyer, Salaires, Livreurs, Autres)',
                  'Σ Fivoaham-bola (Dokam-barotra, Fonosana, Hofa, Karama, Mpitatitra, Hafa)',
                )}
                detail={pick(
                  'Exclut les achats de stock et frais cargo/douane déjà comptés dans le coût de revient des produits.',
                  'Tsy tafiditra ny fividianana entana sy cargo efa voaisa ao amin’ny vidy fototra.',
                )}
              />
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#0F4C3A] shrink-0" />
          </div>
          <p className="mt-1 sm:mt-2 text-[15px] sm:text-xl font-bold tracking-tight text-amber-700 font-mono tabular-nums break-words">
            {formatAr(metrics.operatingExpenses)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 truncate tabular-nums">
            {t('dash_expenses_sub')}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'finance', tab: 'journal' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'finance', tab: 'journal' }))}
          className="md:col-span-2 xl:col-span-1 bg-white p-3 sm:p-5 text-left hover:bg-slate-50 transition-colors group min-w-0 cursor-pointer"
        >
          <div className="text-[11px] sm:text-xs text-slate-500 flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 min-w-0">
              <span className="truncate">{t('dash_kpi_net')}</span>
              <KpiInfoTip
                title={t('dash_kpi_net')}
                formula={pick(
                  'Marge brute − Dépenses d’exploitation',
                  'Tombony manta − Fandaniana ankapobeny',
                )}
                detail={pick(
                  'Rentabilité nette = (Résultat net ÷ Chiffre d’affaires) × 100.',
                  'Tahan-tombony madio = (Tombony madio ÷ Vola niditra) × 100.',
                )}
              />
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#0F4C3A] shrink-0" />
          </div>
          <p
            className={`mt-1 sm:mt-2 text-[15px] sm:text-xl font-bold tracking-tight font-mono tabular-nums break-words ${
              metrics.netResult >= 0 ? 'text-[#0F4C3A]' : 'text-rose-600'
            }`}
          >
            {formatAr(metrics.netResult)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 font-mono tabular-nums">
            {t('dash_profitability')} : {metrics.netRate}%
          </p>
        </div>
      </div>

      {/* Treasury & Operational Clickable Shortcuts */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'finance', tab: 'journal' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'finance', tab: 'journal' }))}
          className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 text-left hover:border-[#0F4C3A] transition-colors cursor-pointer"
        >
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span className="truncate">{t('dash_kpi_cash')}</span>
            <KpiInfoTip
              title={t('dash_kpi_cash')}
              formula={pick(
                'Σ Entrées de caisse − Σ Sorties de caisse',
                'Σ Vola miditra − Σ Vola mivoaka',
              )}
              detail={pick(
                'Cumul global tous comptes confondus (MVola, Orange Money, Airtel Money, Espèces, Banque).',
                'Fitambaran’ny vola rehetra amin’izao fotoana izao (MVola, Orange Money, Airtel Money, Lelavola, Banky).',
              )}
            />
          </div>
          <p className="mt-1 text-sm font-bold font-mono text-[#0F4C3A] tabular-nums">
            {formatAr(metrics.totalCash)}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'finance', tab: 'creances' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'finance', tab: 'creances' }))}
          className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 text-left hover:border-[#0F4C3A] transition-colors cursor-pointer"
        >
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span className="truncate">{t('dash_kpi_receivables')}</span>
            <KpiInfoTip
              title={t('dash_kpi_receivables')}
              formula={pick(
                'Σ Reste dû commandes actives + Σ Créances manuelles',
                'Σ Vola mbola tsy voaloa amin’ny baiko + Σ Trosa mpanjifa hafa',
              )}
              detail={pick(
                'Montant total encore attendu de vos clients (hors commandes annulées).',
                'Vola mbola andrasana avy amin’ny mpanjifa (tsy tafiditra ny baiko nofoanana).',
              )}
            />
          </div>
          <p className="mt-1 text-sm font-bold font-mono text-slate-900 tabular-nums">
            {formatAr(metrics.totalReceivables)}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'finance', tab: 'dettes' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'finance', tab: 'dettes' }))}
          className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 text-left hover:border-[#0F4C3A] transition-colors cursor-pointer"
        >
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span className="truncate">{t('dash_kpi_debts')}</span>
            <KpiInfoTip
              title={t('dash_kpi_debts')}
              formula={pick(
                'Σ (Coût total achats − Déjà payé) + Σ Dettes manuelles',
                'Σ (Totaly fividianana − Efa voaloa) + Σ Trosa hafa tokony haloana',
              )}
              detail={pick(
                'Reste à payer aux fournisseurs locaux, Chine, transitaires et dettes enregistrées.',
                'Vola mbola tokony haloana amin’ny mpamatsy eto an-toerana, Sina, cargo sy trosa hafa.',
              )}
            />
          </div>
          <p className="mt-1 text-sm font-bold font-mono text-amber-700 tabular-nums">
            {formatAr(metrics.totalDebts)}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'logistics', tab: 'livreurs' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'logistics', tab: 'livreurs' }))}
          className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 text-left hover:border-[#0F4C3A] transition-colors cursor-pointer"
        >
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span className="truncate">{t('dash_kpi_courier_cash')}</span>
            <KpiInfoTip
              title={t('dash_kpi_courier_cash')}
              formula={pick(
                'Σ Reste dû des commandes non encore reversées par le livreur',
                'Σ Sisa tsy voaloa amin’ny baiko mbola tsy naverin’ny mpitatitra',
              )}
              detail={pick(
                'Somme en attente d’encaissement ou de reversement depuis vos coursiers.',
                'Vola mbola eo am-pelatanan’ny mpitatitra na miandry fandoavana avy amin’izy ireo.',
              )}
            />
          </div>
          <p className="mt-1 text-sm font-bold font-mono text-amber-700 tabular-nums">
            {formatAr(metrics.cashWithCouriers)}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'suppliers', tab: 'achats' })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'suppliers', tab: 'achats' }))}
          className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 text-left hover:border-[#0F4C3A] transition-colors cursor-pointer"
        >
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span className="truncate">{t('dash_kpi_transit')}</span>
            <KpiInfoTip
              title={t('dash_kpi_transit')}
              formula={pick(
                'Nombre d’achats en statut Commandé, En transit ou Dédouanement',
                'Isan’ny fividianana amin’ny sata Nafarana, An-dalana na Fadintseranana',
              )}
              detail={pick(
                'Lots locaux ou importés non encore réceptionnés en stock.',
                'Entana avy eto an-toerana na avy any ivelany mbola tsy niditra tao amin’ny tahiry.',
              )}
            />
          </div>
          <p className="mt-1 text-sm font-bold font-mono text-slate-900 tabular-nums">
            {metrics.importsInTransit} {t('dash_lots')}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onJump({ section: 'products', lowStock: true })}
          onKeyDown={(e) => handleCardKeyDown(e, () => onJump({ section: 'products', lowStock: true }))}
          className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 text-left hover:border-[#0F4C3A] transition-colors cursor-pointer"
        >
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span className="truncate">{t('dash_kpi_stock_alerts')}</span>
            <KpiInfoTip
              title={t('dash_kpi_stock_alerts')}
              formula={pick(
                'Nombre de biens actifs avec Stock actuel ≤ Stock minimum',
                'Isan’ny entana miasa manana Tahiry ≤ Tahiry farany ambany',
              )}
              detail={pick(
                'Les services/prestations sans gestion de stock sont exclus de cette alerte.',
                'Tsy tafiditra amin’ity fampitandremana ity ny serivisy tsy mila tahiry.',
              )}
            />
          </div>
          <p className="mt-1 text-sm font-bold font-mono text-amber-700 tabular-nums">
            {metrics.lowStockProducts.length} {t('dash_items')}
          </p>
        </div>
      </div>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        <div className="lg:col-span-8 min-w-0 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-6">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">
                {t('dash_chart_title')}
              </h2>
              <p className="text-xs text-slate-500">
                {chartDays <= 30
                  ? pick('Comparatif journalier en Ariary', 'Fampitahana isan’andro amin’ny Ariary')
                  : chartDays === 90
                    ? pick('Comparatif hebdomadaire sur 90 jours (Ar)', 'Fampitahana isan-kerinandro mandritra ny 90 andro (Ar)')
                    : pick('Comparatif mensuel en Ariary', 'Fampitahana isam-bolana amin’ny Ariary')}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full self-start sm:self-auto">
              {(
                [
                  { days: 7, label: pick('7j', '7a') },
                  { days: 14, label: pick('14j', '14a') },
                  { days: 30, label: pick('30j', '30a') },
                  { days: 90, label: pick('90j', '90a') },
                  { days: 180, label: pick('6 mois', '6 vol.') },
                  { days: 365, label: pick('1 an', '1 taona') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => setChartDays(opt.days)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    chartDays === opt.days
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="h-56 sm:h-64 xl:h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="biznakaRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartColors.primary} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={chartColors.primary} stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="biznakaMarginGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartColors.secondary} stopOpacity={0.2} />
                    <stop offset="95%" stopColor={chartColors.secondary} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartColors.muted} strokeOpacity={0.2} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: chartColors.muted }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 10, fill: chartColors.muted }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatAr(Number(value) || 0),
                    name === 'revenue'
                      ? t('dash_kpi_ca')
                      : name === 'cogs'
                        ? t('dash_kpi_cogs')
                        : t('dash_kpi_margin'),
                  ]}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke={chartColors.primary}
                  strokeWidth={2}
                  fill="url(#biznakaRevGrad)"
                  activeDot={{ r: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="margin"
                  stroke={chartColors.secondary}
                  strokeWidth={2}
                  fill="url(#biznakaMarginGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="cogs"
                  stroke={chartColors.muted}
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 flex flex-wrap gap-5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5" style={{ backgroundColor: chartColors.primary }} /> {t('dash_kpi_ca')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5" style={{ backgroundColor: chartColors.secondary }} /> {t('dash_kpi_margin')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-0.5 border-t border-dashed"
                style={{ borderColor: chartColors.muted }}
              />{' '}
              {t('dash_kpi_cogs')}
            </span>
          </div>
        </div>

        <div className="lg:col-span-4 min-w-0 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-5 sm:gap-6">
          <div className="space-y-6">
            {/* Retail vs Wholesale */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">{t('dash_retail_vs_wholesale')}</h2>
                <KpiInfoTip
                  title={t('dash_retail_vs_wholesale')}
                  formula={pick(
                    'Part (%) = (CA type de vente ÷ (CA Détail + CA Gros)) × 100',
                    'Anjara (%) = (Vola niditra isaky ny karazany ÷ Fitambarany) × 100',
                  )}
                  detail={pick(
                    'Compare les ventes au détail (à l’unité) et les ventes en gros (tarifs dégressifs).',
                    'Mampitaha ny varotra antsinjarany sy ny varotra ambongadiny.',
                  )}
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onJump({ section: 'orders', saleType: 'detail' })}
                  className="p-3 rounded-lg border border-slate-200 text-left hover:border-[#0F4C3A]"
                >
                  <p className="text-slate-500">{t('dash_retail')} ({metrics.retailCount})</p>
                  <p className="mt-1 font-mono font-bold text-slate-900 tabular-nums">
                    {formatAr(metrics.retailRevenue)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {Math.round((metrics.retailRevenue / saleTypeGrand) * 100)}%
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onJump({ section: 'orders', saleType: 'gros' })}
                  className="p-3 rounded-lg border border-slate-200 text-left hover:border-[#0F4C3A]"
                >
                  <p className="text-slate-500">{t('dash_wholesale')} ({metrics.wholesaleCount})</p>
                  <p className="mt-1 font-mono font-bold text-[#0F4C3A] tabular-nums">
                    {formatAr(metrics.wholesaleRevenue)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {Math.round((metrics.wholesaleRevenue / saleTypeGrand) * 100)}%
                  </p>
                </button>
              </div>
            </div>

            {/* Goods vs Services split */}
            {(state.settings.businessActivity === 'mixte' ||
              !state.settings.businessActivity ||
              metrics.servicesRevenue > 0) && (
              <div className="border-t border-slate-100 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">{t('dash_goods_vs_services')}</h2>
                  <KpiInfoTip
                    title={t('dash_goods_vs_services')}
                    formula={pick(
                      'Σ (Qté × Prix unitaire) ventilé entre Biens physiques et Services',
                      'Σ (Isa × Vidiny iray) zaraina ho Entana sy Serivisy',
                    )}
                    detail={pick(
                      'Calculé ligne par ligne sur les articles commandés (hors frais de livraison).',
                      'Kajiana isaky ny andalana amin’ny baiko (tsy tafiditra ny saran’ny fanaterana).',
                    )}
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onJump({ section: 'products' })}
                    className="p-3 rounded-lg border border-slate-200 text-left hover:border-[#0F4C3A]"
                  >
                    <p className="text-slate-500">{t('dash_goods')}</p>
                    <p className="mt-1 font-mono font-bold text-slate-900 tabular-nums">
                      {formatAr(metrics.goodsRevenue)}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {Math.round(
                        (metrics.goodsRevenue /
                          Math.max(1, metrics.goodsRevenue + metrics.servicesRevenue)) *
                          100,
                      )}
                      %
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onJump({ section: 'products' })}
                    className="p-3 rounded-lg border border-slate-200 text-left hover:border-[#0F4C3A]"
                  >
                    <p className="text-slate-500">{t('dash_services')}</p>
                    <p className="mt-1 font-mono font-bold text-[#0F4C3A] tabular-nums">
                      {formatAr(metrics.servicesRevenue)}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {Math.round(
                        (metrics.servicesRevenue /
                          Math.max(1, metrics.goodsRevenue + metrics.servicesRevenue)) *
                          100,
                      )}
                      %
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* Channel breakdown */}
            <div className="border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">{t('dash_by_channel')}</h2>
                <KpiInfoTip
                  title={t('dash_by_channel')}
                  formula={pick(
                    'Part (%) = (CA du canal ÷ CA total période) × 100',
                    'Anjara (%) = (Vola niditra fantsona ÷ Fitambaran’ny vola niditra) × 100',
                  )}
                />
              </div>
              <div className="mt-4 space-y-3.5">
                {channelBreakdown.map((item) => (
                  <div key={item.channel} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800">{item.label}</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {item.share}% · {item.count} {pick('cmd', 'baiko')}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0F4C3A] rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(item.share, 4)}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-mono text-slate-600 tabular-nums">
                      {formatAr(item.revenue)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onJump({ section: 'orders', status: 'toutes' })}
            className="pt-4 border-t border-slate-100 inline-flex items-center justify-between text-xs font-medium text-[#0F4C3A] hover:underline"
          >
            {pick('Analyser toutes les ventes', 'Hijerena ny varotra rehetra')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Recent orders table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t('dash_recent_orders')}</h2>
            <p className="text-xs text-slate-500">
              {pick(
                'Directes (détail/gros) et réseaux sociaux sur la période sélectionnée',
                'Varotra mivantana (antsinjarany/ambongadiny) sy tambajotra sosialy',
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJump({ section: 'orders', status: 'toutes' })}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C3A] hover:underline whitespace-nowrap shrink-0"
          >
            {t('dash_see_all')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">{pick('Référence', 'Kaody')}</th>
                <th className="py-3 px-4">{pick('Client', 'Mpanjifa')}</th>
                <th className="py-3 px-4">{pick('Canal / Type', 'Fantsona / Karazany')}</th>
                <th className="py-3 px-4">{pick('Paiement', 'Fandoavam-bola')}</th>
                <th className="py-3 px-4">{pick('Statut', 'Sata')}</th>
                <th className="py-3 px-6 text-right">{pick('Montant / Marge', 'Vola / Tombony')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {recentOrders.map((order) => {
                const statusMeta = getOrderStatusMeta(order.status, lang);
                const orderMargin = getOrderGrossMargin(order, state.products);
                return (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-6 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                      {order.reference}
                      <span className="ml-2 text-slate-400">{formatDateShort(order.createdAt)}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900 whitespace-nowrap">
                        {order.customerName}
                      </p>
                      <p className="text-xs text-slate-500 whitespace-nowrap">
                        {order.district}, {order.city}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <p>{getChannelLabel(order.channel, lang)}</p>
                      <p className="text-slate-400">{getSaleTypeLabel(order.saleType || 'detail', lang)}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {getPaymentMethodLabel(order.paymentMethod, lang)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span className={statusMeta.colorClass}>{statusMeta.label}</span>
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono text-sm whitespace-nowrap tabular-nums">
                      <p className="font-medium text-slate-900">{formatAr(getOrderTotal(order))}</p>
                      <p className="text-[11px] text-emerald-700">+{formatAr(orderMargin)}</p>
                    </td>
                  </tr>
                );
              })}
              {recentOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    {t('dash_no_orders')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

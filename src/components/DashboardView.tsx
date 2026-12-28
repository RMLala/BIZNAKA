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
import type { AppSection, BiznakaState, Order, SocialChannel } from '../types/biznaka';
import {
  CHANNEL_LABELS,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  formatAr,
  formatDateShort,
  getOrderTotal,
} from '../lib/format';
import { BiznakaLogo } from './BiznakaLogo';

interface DashboardViewProps {
  state: BiznakaState;
  onNavigate: (section: AppSection) => void;
  onOpenNewOrder: () => void;
  onSelectOrder: (order: Order) => void;
}

export function DashboardView({
  state,
  onNavigate,
  onOpenNewOrder,
  onSelectOrder,
}: DashboardViewProps) {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);

  const metrics = useMemo(() => {
    const validOrders = state.orders.filter((o) => o.status !== 'annulee');
    const totalRevenue = validOrders.reduce((sum, o) => sum + getOrderTotal(o), 0);
    const activeOrders = state.orders.filter(
      (o) => o.status === 'nouvelle' || o.status === 'confirmee' || o.status === 'payee' || o.status === 'en_livraison',
    ).length;
    const verifiedTotal = validOrders
      .filter((o) => o.paymentStatus === 'verifie')
      .reduce((sum, o) => sum + getOrderTotal(o), 0);
    const avgOrder = validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
    const lowStockProducts = state.products.filter((p) => p.active && p.stock <= p.minStock);

    return {
      totalRevenue,
      activeOrders,
      verifiedTotal,
      avgOrder,
      validCount: validOrders.length,
      lowStockProducts,
    };
  }, [state.orders, state.products]);

  const chartData = useMemo(() => {
    const today = new Date();
    const days: Array<{ key: string; label: string; revenue: number; orders: number }> = [];
    for (let i = rangeDays - 1; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({
        key,
        label: d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }),
        revenue: 0,
        orders: 0,
      });
    }
    const indexMap = new Map(days.map((item, idx) => [item.key, idx]));
    for (const order of state.orders) {
      if (order.status === 'annulee') continue;
      const key = order.createdAt.slice(0, 10);
      const idx = indexMap.get(key);
      if (idx !== undefined) {
        days[idx].revenue += getOrderTotal(order);
        days[idx].orders += 1;
      }
    }
    return days;
  }, [state.orders, rangeDays]);

  const channelBreakdown = useMemo(() => {
    const map = new Map<SocialChannel, { revenue: number; count: number }>();
    const valid = state.orders.filter((o) => o.status !== 'annulee');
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
        label: CHANNEL_LABELS[channel],
        ...stats,
        share: Math.round((stats.revenue / grandTotal) * 100),
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [state.orders]);

  const recentOrders = useMemo(
    () =>
      [...state.orders]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [state.orders],
  );

  return (
    <div className="space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {state.settings.shopName} · {state.settings.city}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            Tableau de bord
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenNewOrder}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Nouvelle commande
        </button>
      </div>

      {/* Flat single-elevation KPI strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-6">
          <p className="text-xs text-slate-500">Chiffre d’affaires total</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
            {formatAr(metrics.totalRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.validCount} commandes validées
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-slate-500">Encaissé & vérifié</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-[#0F4C3A] font-mono tabular-nums">
            {formatAr(metrics.verifiedTotal)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Mobile Money & espèces reçus
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-slate-500">Commandes en cours</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
            {metrics.activeOrders}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            À confirmer, préparer ou livrer
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-slate-500">Panier moyen</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
            {formatAr(metrics.avgOrder)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.lowStockProducts.length} alerte{metrics.lowStockProducts.length > 1 ? 's' : ''} stock bas
          </p>
        </div>
      </div>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Évolution des ventes</h2>
              <p className="text-xs text-slate-500">Chiffre d’affaires journalier en Ariary</p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    rangeDays === days
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {days} jours
                </button>
              ))}
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="biznakaRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F4C3A" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#0F4C3A" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                  tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatAr(Number(value) || 0), 'Ventes']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0F4C3A"
                  strokeWidth={2}
                  fill="url(#biznakaRevGrad)"
                  activeDot={{ r: 4, fill: '#0F4C3A' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Social Channel Mix */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Performance par réseau</h2>
            <p className="text-xs text-slate-500">Part du chiffre d’affaires généré</p>
            <div className="mt-6 space-y-5">
              {channelBreakdown.map((item) => (
                <div key={item.channel} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-800">{item.label}</span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {item.share}% · {item.count} cmd
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F4C3A] rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(item.share, 4)}%` }}
                    />
                  </div>
                  <p className="text-xs font-mono text-slate-600 tabular-nums">
                    {formatAr(item.revenue)}
                  </p>
                </div>
              ))}
              {channelBreakdown.length === 0 && (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Aucune commande enregistrée pour le moment.
                </p>
              )}
            </div>
          </div>

          {metrics.lowStockProducts.length > 0 && (
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-amber-700 tabular-nums">
                  {metrics.lowStockProducts.length} produit{metrics.lowStockProducts.length > 1 ? 's' : ''} en stock critique
                </p>
                <p className="text-xs text-slate-500 truncate max-w-[180px]">
                  {metrics.lowStockProducts.map((p) => p.name).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="text-xs font-medium text-[#0F4C3A] hover:underline whitespace-nowrap shrink-0"
              >
                Voir le stock
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Recent orders table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Dernières commandes sociales</h2>
            <p className="text-xs text-slate-500">Cliquez sur une ligne pour confirmer ou envoyer le message client</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C3A] hover:underline whitespace-nowrap shrink-0"
          >
            Toutes les commandes
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Référence</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Canal</th>
                <th className="py-3 px-4">Paiement</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-6 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {recentOrders.map((order) => {
                const statusMeta = ORDER_STATUS_META[order.status];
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
                      {CHANNEL_LABELS[order.channel]}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span className={statusMeta.colorClass}>{statusMeta.label}</span>
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono text-sm font-medium text-slate-900 whitespace-nowrap tabular-nums">
                      {formatAr(getOrderTotal(order))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subtle Logo Identity Banner */}
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <BiznakaLogo concept={state.settings.defaultLogo} size="md" showWordmark={false} />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              3 propositions de logo BIZNAKA prêtes à télécharger
            </p>
            <p className="text-xs text-slate-500">
              Comparez les déclinaisons sur fond clair et sombre, exportez en SVG ou PNG HD et activez votre identité.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('brand')}
          className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Ouvrir le studio logo
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type { BiznakaState, Order, PaymentMethod } from '../types/biznaka';
import {
  DELIVERY_MODE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatAr,
  getOrderTotal,
} from '../lib/format';

interface LogisticsViewProps {
  state: BiznakaState;
  onUpdateOrder: (order: Order) => void;
  onSelectOrder: (order: Order) => void;
  onNotify: (msg: string) => void;
}

export function LogisticsView({
  state,
  onUpdateOrder,
  onSelectOrder,
  onNotify,
}: LogisticsViewProps) {
  const [tab, setTab] = useState<'paiements' | 'livraisons' | 'tarifs'>('paiements');

  const paymentSummary = useMemo(() => {
    const valid = state.orders.filter((o) => o.status !== 'annulee');
    const byMethod: Record<PaymentMethod, { verified: number; pending: number; count: number }> = {
      mvola: { verified: 0, pending: 0, count: 0 },
      orange_money: { verified: 0, pending: 0, count: 0 },
      airtel_money: { verified: 0, pending: 0, count: 0 },
      cash_livraison: { verified: 0, pending: 0, count: 0 },
    };
    for (const o of valid) {
      const total = getOrderTotal(o);
      byMethod[o.paymentMethod].count += 1;
      if (o.paymentStatus === 'verifie') {
        byMethod[o.paymentMethod].verified += total;
      } else {
        byMethod[o.paymentMethod].pending += total;
      }
    }
    return byMethod;
  }, [state.orders]);

  const activeDeliveries = useMemo(
    () =>
      state.orders.filter(
        (o) => o.status === 'confirmee' || o.status === 'payee' || o.status === 'en_livraison',
      ),
    [state.orders],
  );

  const pendingPayments = useMemo(
    () =>
      state.orders.filter((o) => o.status !== 'annulee' && o.paymentStatus === 'en_attente'),
    [state.orders],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Livraisons & Mobile Money
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Suivi des encaissements MVola, Orange Money, Airtel Money, espèces et tournées motards / provinces.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('paiements')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'paiements' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Paiements
          </button>
          <button
            type="button"
            onClick={() => setTab('livraisons')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'livraisons' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Tournées ({activeDeliveries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('tarifs')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'tarifs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Grille zones
          </button>
        </div>
      </div>

      {tab === 'paiements' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            {(['mvola', 'orange_money', 'airtel_money', 'cash_livraison'] as PaymentMethod[]).map(
              (method) => {
                const s = paymentSummary[method];
                return (
                  <div key={method} className="p-5">
                    <p className="text-xs text-slate-500">{PAYMENT_METHOD_LABELS[method]}</p>
                    <p className="mt-2 text-xl font-bold font-mono text-slate-900 tabular-nums">
                      {formatAr(s.verified)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      En attente : <span className="font-mono text-amber-700">{formatAr(s.pending)}</span>
                    </p>
                  </div>
                );
              },
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Paiements à vérifier ({pendingPayments.length})
              </h2>
              <p className="text-xs text-slate-500">
                Validez les transferts Mobile Money ou les encaissements espèces reçus des livreurs.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Référence</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-4 text-right">Montant</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {pendingPayments.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-6 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        {o.reference}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{o.customerName}</p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums">{o.customerPhone}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        {PAYMENT_METHOD_LABELS[o.paymentMethod]}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-amber-700 font-medium">
                        {PAYMENT_STATUS_LABELS[o.paymentStatus].label}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatAr(getOrderTotal(o))}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateOrder({
                              ...o,
                              paymentStatus: 'verifie',
                              status: o.status === 'nouvelle' ? 'payee' : o.status,
                            });
                            onNotify(`Paiement vérifié pour ${o.reference}.`);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Marquer vérifié
                        </button>
                      </td>
                    </tr>
                  ))}
                  {pendingPayments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                        Tous les paiements actifs sont vérifiés.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'livraisons' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-6">Commande</th>
                  <th className="py-3 px-4">Destination</th>
                  <th className="py-3 px-4">Mode & livreur</th>
                  <th className="py-3 px-4 text-right">À encaisser</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {activeDeliveries.map((o) => {
                  const toCollect = o.paymentStatus === 'verifie' ? 0 : getOrderTotal(o);
                  return (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td
                        onClick={() => onSelectOrder(o)}
                        className="py-3.5 px-6 cursor-pointer"
                      >
                        <p className="font-mono text-xs text-slate-500 tabular-nums">{o.reference}</p>
                        <p className="font-medium text-slate-900">{o.customerName}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        <p className="font-medium">{o.district}, {o.city}</p>
                        <p className="text-slate-500">{o.addressNote || 'Sans repère particulier'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        <p>{DELIVERY_MODE_LABELS[o.deliveryMode]}</p>
                        <p className="text-slate-500">{o.courierName || 'À assigner'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap">
                        {toCollect === 0 ? (
                          <span className="text-emerald-700">Déjà payé</span>
                        ) : (
                          <span className="text-slate-900">{formatAr(toCollect)}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            const nextStatus = o.status === 'en_livraison' ? 'livree' : 'en_livraison';
                            onUpdateOrder({ ...o, status: nextStatus });
                            onNotify(
                              nextStatus === 'livree'
                                ? `${o.reference} marquée livrée.`
                                : `${o.reference} passée en livraison.`,
                            );
                          }}
                          className="px-3 py-1.5 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50"
                        >
                          {o.status === 'en_livraison' ? 'Marquer livrée' : 'Lancer livraison'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {activeDeliveries.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      Aucune livraison en attente.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tarifs' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Barème livraison Antananarivo & provinces
            </h2>
            <p className="text-xs text-slate-500">
              Tarifs appliqués automatiquement lors de la création d’une nouvelle commande.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {state.zones.map((z) => (
              <div
                key={z.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">{z.label}</p>
                  <p className="text-xs text-slate-500">Délai estimé : {z.delay}</p>
                </div>
                <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatAr(z.feeAr)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

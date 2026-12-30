import { useMemo, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import type {
  BiznakaState,
  Courier,
  DeliveryMode,
  DeliveryZone,
  Order,
  PaymentMethod,
  PeriodFilterValue,
} from '../types/biznaka';
import {
  DELIVERY_MODE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatAr,
  getOrderRemaining,
  getOrderTotal,
} from '../lib/format';
import { DEFAULT_PERIOD, matchesPeriod } from '../lib/period';
import { PeriodFilter } from './PeriodFilter';

interface LogisticsViewProps {
  state: BiznakaState;
  initialTab?: 'livreurs' | 'paiements' | 'livraisons' | 'tarifs';
  onUpdateOrder: (order: Order) => void;
  onSettleCourierOrder: (orderId: string) => void;
  onAddCourier: (c: Courier) => void;
  onUpdateCourier: (c: Courier) => void;
  onDeleteCourier: (id: string) => void;
  onAddZone: (z: DeliveryZone) => void;
  onUpdateZone: (z: DeliveryZone) => void;
  onDeleteZone: (id: string) => void;
  onSelectOrder: (order: Order) => void;
  onNotify: (msg: string) => void;
}

export function LogisticsView({
  state,
  initialTab = 'livreurs',
  onUpdateOrder,
  onSettleCourierOrder,
  onAddCourier,
  onUpdateCourier,
  onDeleteCourier,
  onAddZone,
  onUpdateZone,
  onDeleteZone,
  onSelectOrder,
  onNotify,
}: LogisticsViewProps) {
  const [tab, setTab] = useState<'livreurs' | 'paiements' | 'livraisons' | 'tarifs'>(initialTab);
  const [period, setPeriod] = useState<PeriodFilterValue>(DEFAULT_PERIOD);
  const [cashToReturnOnly, setCashToReturnOnly] = useState(false);

  // Courier modal
  const [courierModal, setCourierModal] = useState(false);
  const [editingCourier, setEditingCourier] = useState<Courier | null>(null);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cType, setCType] = useState<DeliveryMode>('motard_tana');
  const [cZone, setCZone] = useState('');
  const [cFee, setCFee] = useState(5000);
  const [cNote, setCNote] = useState('');

  // Zone modal
  const [zoneModal, setZoneModal] = useState(false);
  const [editingZone, setEditingZone] = useState<DeliveryZone | null>(null);
  const [zLabel, setZLabel] = useState('');
  const [zGroup, setZGroup] = useState<'tana' | 'peripherie' | 'province'>('tana');
  const [zFee, setZFee] = useState(5000);
  const [zDelay, setZDelay] = useState('2 à 4 h');

  const scopedOrders = useMemo(
    () => state.orders.filter((o) => matchesPeriod(o.createdAt, period)),
    [state.orders, period],
  );

  const paymentSummary = useMemo(() => {
    const valid = scopedOrders.filter((o) => o.status !== 'annulee');
    const byMethod: Record<PaymentMethod, { verified: number; pending: number }> = {
      mvola: { verified: 0, pending: 0 },
      orange_money: { verified: 0, pending: 0 },
      airtel_money: { verified: 0, pending: 0 },
      cash_livraison: { verified: 0, pending: 0 },
      banque: { verified: 0, pending: 0 },
    };
    for (const o of valid) {
      byMethod[o.paymentMethod].verified += o.amountPaidAr || 0;
      byMethod[o.paymentMethod].pending += getOrderRemaining(o);
    }
    return byMethod;
  }, [scopedOrders]);

  const courierStats = useMemo(() => {
    return state.couriers.map((c) => {
      const assigned = scopedOrders.filter(
        (o) =>
          o.status !== 'annulee' &&
          (o.courierId === c.id || o.courierName.toLowerCase() === c.name.toLowerCase()),
      );
      const active = assigned.filter((o) => o.status !== 'livree').length;
      const delivered = assigned.filter((o) => o.status === 'livree').length;
      const codOrders = assigned.filter(
        (o) => !o.courierSettled && getOrderRemaining(o) > 0,
      );
      const codAmount = codOrders.reduce((s, o) => s + getOrderRemaining(o), 0);
      const feesEarned = assigned.reduce((s, o) => s + o.deliveryFeeAr, 0);
      return { courier: c, active, delivered, codOrders, codAmount, feesEarned };
    });
  }, [state.couriers, scopedOrders]);

  const totalCashWithCouriers = courierStats.reduce((s, x) => s + x.codAmount, 0);
  const couriersWithCodCount = courierStats.filter((x) => x.codAmount > 0).length;
  const displayedCourierStats = cashToReturnOnly
    ? courierStats.filter((x) => x.codAmount > 0)
    : courierStats;

  const activeDeliveries = useMemo(
    () =>
      scopedOrders.filter(
        (o) => o.status === 'confirmee' || o.status === 'payee' || o.status === 'en_livraison',
      ),
    [scopedOrders],
  );

  const pendingPayments = useMemo(
    () => scopedOrders.filter((o) => o.status !== 'annulee' && getOrderRemaining(o) > 0),
    [scopedOrders],
  );
  const codPendingPaymentsCount = pendingPayments.filter((o) => !o.courierSettled).length;
  const displayedPendingPayments = cashToReturnOnly
    ? pendingPayments.filter((o) => !o.courierSettled)
    : pendingPayments;

  const openNewCourier = () => {
    setEditingCourier(null);
    setCName('');
    setCPhone('');
    setCType('motard_tana');
    setCZone('');
    setCFee(5000);
    setCNote('');
    setCourierModal(true);
  };

  const openEditCourier = (c: Courier) => {
    setEditingCourier(c);
    setCName(c.name);
    setCPhone(c.phone);
    setCType(c.type);
    setCZone(c.zoneLabel);
    setCFee(c.defaultFeeAr);
    setCNote(c.note);
    setCourierModal(true);
  };

  const handleSaveCourier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    if (editingCourier) {
      onUpdateCourier({
        ...editingCourier,
        name: cName.trim(),
        phone: cPhone.trim(),
        type: cType,
        zoneLabel: cZone.trim(),
        defaultFeeAr: Number(cFee) || 0,
        note: cNote.trim(),
      });
      onNotify('Livreur modifié.');
    } else {
      onAddCourier({
        id: `cr-${Date.now()}`,
        name: cName.trim(),
        phone: cPhone.trim(),
        type: cType,
        zoneLabel: cZone.trim(),
        defaultFeeAr: Number(cFee) || 0,
        active: true,
        note: cNote.trim(),
      });
      onNotify('Livreur ajouté.');
    }
    setCourierModal(false);
  };

  const openNewZone = () => {
    setEditingZone(null);
    setZLabel('');
    setZGroup('tana');
    setZFee(5000);
    setZDelay('2 à 4 h');
    setZoneModal(true);
  };

  const openEditZone = (z: DeliveryZone) => {
    setEditingZone(z);
    setZLabel(z.label);
    setZGroup(z.group);
    setZFee(z.feeAr);
    setZDelay(z.delay);
    setZoneModal(true);
  };

  const handleSaveZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zLabel.trim()) return;
    if (editingZone) {
      onUpdateZone({ ...editingZone, label: zLabel.trim(), group: zGroup, feeAr: Number(zFee) || 0, delay: zDelay.trim() });
      onNotify('Zone modifiée.');
    } else {
      onAddZone({ id: `z-${Date.now()}`, label: zLabel.trim(), group: zGroup, feeAr: Number(zFee) || 0, delay: zDelay.trim() });
      onNotify('Zone ajoutée.');
    }
    setZoneModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Livreurs, tournées & Mobile Money
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Suivi des motards, colis province, espèces à reverser et validation des paiements.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('livreurs')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'livreurs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Livreurs ({state.couriers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('livraisons')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'livraisons' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Tournées ({activeDeliveries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('paiements')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'paiements' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Paiements ({pendingPayments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('tarifs')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'tarifs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Grille zones
          </button>
        </div>
      </div>

      {tab !== 'tarifs' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PeriodFilter value={period} onChange={setPeriod} />
          <span className="text-xs text-slate-500">
            {scopedOrders.length} commande{scopedOrders.length > 1 ? 's' : ''} sur la période
          </span>
        </div>
      )}

      {tab === 'livreurs' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-slate-600 tabular-nums">
                Total espèces / restes à reverser par les livreurs :{' '}
                <strong className="font-mono text-amber-700">
                  {formatAr(totalCashWithCouriers)}
                </strong>
              </p>
              <button
                type="button"
                onClick={() => setCashToReturnOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  cashToReturnOnly
                    ? 'border-amber-600 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Cash à reverser uniquement
                <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {couriersWithCodCount}
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={openNewCourier}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter un livreur
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {displayedCourierStats.map(({ courier, active, delivered, codOrders, codAmount, feesEarned }) => (
              <div
                key={courier.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {DELIVERY_MODE_LABELS[courier.type]} ·{' '}
                      <span className="font-mono">{courier.phone}</span>
                    </p>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                      {courier.name}
                    </h3>
                    <p className="text-xs text-slate-500">{courier.zoneLabel}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => openEditCourier(courier)}
                      className="text-slate-600 hover:text-[#0F4C3A] font-medium"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCourier(courier.id);
                        onNotify('Livreur supprimé.');
                      }}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500">En cours / Livrées</span>
                    <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {active} / {delivered}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Frais générés</span>
                    <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatAr(feesEarned)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Cash à reverser</span>
                    <p
                      className={`font-mono font-semibold tabular-nums mt-0.5 ${
                        codAmount > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatAr(codAmount)}
                    </p>
                  </div>
                </div>

                {codOrders.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <p className="text-[11px] font-medium text-slate-500">
                      Commandes en attente de reversement
                    </p>
                    {codOrders.map((o) => (
                      <div
                        key={o.id}
                        className="flex items-center justify-between gap-2 text-xs py-1"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectOrder(o)}
                          className="text-slate-700 hover:text-[#0F4C3A] text-left truncate"
                        >
                          <span className="font-mono">{o.reference}</span> · {o.customerName} (
                          {formatAr(getOrderRemaining(o))})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSettleCourierOrder(o.id);
                            onNotify(`Reversement ${o.reference} encaissé en caisse.`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0F4C3A] text-white rounded-md hover:bg-[#0B3A2C] whitespace-nowrap shrink-0"
                        >
                          <Check className="w-3 h-3" />
                          Reverser
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {displayedCourierStats.length === 0 && (
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                Aucun livreur n’a de cash à reverser sur la période sélectionnée.
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'paiements' && (
        <div className="space-y-6">
          <div className="border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--border-color)] overflow-hidden">
            {(['mvola', 'orange_money', 'airtel_money', 'cash_livraison'] as PaymentMethod[]).map(
              (method) => {
                const s = paymentSummary[method];
                return (
                  <div key={method} className="bg-white p-3.5 sm:p-5">
                    <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                      {PAYMENT_METHOD_LABELS[method]}
                    </p>
                    <p className="mt-1 sm:mt-2 text-base sm:text-xl font-bold font-mono text-slate-900 tabular-nums">
                      {formatAr(s.verified)}
                    </p>
                    <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
                      Reste : <span className="font-mono text-amber-700">{formatAr(s.pending)}</span>
                    </p>
                  </div>
                );
              },
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">
                Paiements à solder ({displayedPendingPayments.length})
              </h2>
              <button
                type="button"
                onClick={() => setCashToReturnOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  cashToReturnOnly
                    ? 'border-amber-600 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Cash à reverser uniquement
                <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {codPendingPaymentsCount}
                </span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Référence</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-4 text-right">Reste</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {displayedPendingPayments.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-6 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        {o.reference}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectOrder(o)}
                          className="font-medium text-slate-900 hover:text-[#0F4C3A]"
                        >
                          {o.customerName}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        {PAYMENT_METHOD_LABELS[o.paymentMethod]}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium">
                        <span className={PAYMENT_STATUS_LABELS[o.paymentStatus].colorClass}>
                          {PAYMENT_STATUS_LABELS[o.paymentStatus].label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatAr(getOrderRemaining(o))}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            onSettleCourierOrder(o.id);
                            onNotify(`Paiement soldé pour ${o.reference}.`);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Solder
                        </button>
                      </td>
                    </tr>
                  ))}
                  {displayedPendingPayments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                        {cashToReturnOnly
                          ? 'Aucun cash livreur à reverser sur cette période.'
                          : 'Tous les paiements actifs sont soldés.'}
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
                  const toCollect = getOrderRemaining(o);
                  return (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td onClick={() => onSelectOrder(o)} className="py-3.5 px-6 cursor-pointer">
                        <p className="font-mono text-xs text-slate-500 tabular-nums">{o.reference}</p>
                        <p className="font-medium text-slate-900">{o.customerName}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        <p className="font-medium">
                          {o.district}, {o.city}
                        </p>
                        <p className="text-slate-500">{o.addressNote || 'Sans repère particulier'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        <p>{DELIVERY_MODE_LABELS[o.deliveryMode]}</p>
                        <p className="text-slate-500">{o.courierName || 'À assigner'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap">
                        {toCollect === 0 ? (
                          <span className="text-emerald-700">Soldé ({formatAr(getOrderTotal(o))})</span>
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
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">
                Barème livraison Antananarivo & provinces
              </h2>
              <p className="text-xs text-slate-500">
                Personnalisez les tarifs appliqués automatiquement à vos commandes.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewZone}
              className="px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] whitespace-nowrap shrink-0"
            >
              + Ajouter zone
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {state.zones.map((z) => (
              <div
                key={z.id}
                className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">{z.label}</p>
                  <p className="text-xs text-slate-500">Délai estimé : {z.delay}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatAr(z.feeAr)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditZone(z)}
                    className="text-xs font-medium text-slate-600 hover:text-[#0F4C3A]"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteZone(z.id);
                      onNotify('Zone supprimée.');
                    }}
                    className="text-slate-400 hover:text-rose-600"
                    aria-label="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Courier modal */}
      {courierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSaveCourier}
            className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {editingCourier ? 'Modifier livreur' : 'Nouveau livreur'}
              </h2>
              <button type="button" onClick={() => setCourierModal(false)} className="p-1.5 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Nom / Coopérative *</span>
                <input
                  required
                  type="text"
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Téléphone</span>
                  <input
                    type="text"
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Tarif de base (Ar)</span>
                  <input
                    type="number"
                    min={0}
                    value={cFee}
                    onChange={(e) => setCFee(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Type de livraison</span>
                <select
                  value={cType}
                  onChange={(e) => setCType(e.target.value as DeliveryMode)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {(Object.keys(DELIVERY_MODE_LABELS) as DeliveryMode[]).map((dm) => (
                    <option key={dm} value={dm}>
                      {DELIVERY_MODE_LABELS[dm]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Secteur couvert</span>
                <input
                  type="text"
                  value={cZone}
                  onChange={(e) => setCZone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Note</span>
                <input
                  type="text"
                  value={cNote}
                  onChange={(e) => setCNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button type="button" onClick={() => setCourierModal(false)} className="px-3 py-2 text-sm text-slate-600">
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg">
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Zone modal */}
      {zoneModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSaveZone}
            className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {editingZone ? 'Modifier zone' : 'Nouvelle zone'}
              </h2>
              <button type="button" onClick={() => setZoneModal(false)} className="p-1.5 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Intitulé de la zone *</span>
                <input
                  required
                  type="text"
                  value={zLabel}
                  onChange={(e) => setZLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Groupe</span>
                  <select
                    value={zGroup}
                    onChange={(e) => setZGroup(e.target.value as 'tana' | 'peripherie' | 'province')}
                    className="w-full px-2 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="tana">Tana</option>
                    <option value="peripherie">Périphérie</option>
                    <option value="province">Province</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Tarif (Ar)</span>
                  <input
                    type="number"
                    min={0}
                    value={zFee}
                    onChange={(e) => setZFee(Number(e.target.value) || 0)}
                    className="w-full px-2 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Délai</span>
                  <input
                    type="text"
                    value={zDelay}
                    onChange={(e) => setZDelay(e.target.value)}
                    className="w-full px-2 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button type="button" onClick={() => setZoneModal(false)} className="px-3 py-2 text-sm text-slate-600">
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg">
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

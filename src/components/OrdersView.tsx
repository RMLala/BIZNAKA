import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BiznakaState,
  DeliveryMode,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  SocialChannel,
} from '../types/biznaka';
import {
  CHANNEL_LABELS,
  DELIVERY_MODE_LABELS,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  buildCourierMessage,
  buildCustomerMessage,
  formatAr,
  formatDateTime,
  getOrderSubtotal,
  getOrderTotal,
} from '../lib/format';
import { BiznakaLogo } from './BiznakaLogo';

interface OrdersViewProps {
  state: BiznakaState;
  selectedOrder: Order | null;
  newOrderOpen: boolean;
  onSelectOrder: (order: Order | null) => void;
  onSetNewOrderOpen: (open: boolean) => void;
  onAddOrder: (order: Order) => void;
  onUpdateOrder: (order: Order) => void;
  onDeleteOrder: (orderId: string) => void;
  onNotify: (msg: string) => void;
}

const STATUS_FILTERS: Array<{ id: OrderStatus | 'toutes'; label: string }> = [
  { id: 'toutes', label: 'Toutes' },
  { id: 'nouvelle', label: 'Nouvelles' },
  { id: 'confirmee', label: 'Confirmées' },
  { id: 'payee', label: 'Payées' },
  { id: 'en_livraison', label: 'En livraison' },
  { id: 'livree', label: 'Livrées' },
];

export function OrdersView({
  state,
  selectedOrder,
  newOrderOpen,
  onSelectOrder,
  onSetNewOrderOpen,
  onAddOrder,
  onUpdateOrder,
  onDeleteOrder,
  onNotify,
}: OrdersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'toutes'>('toutes');
  const [channelFilter, setChannelFilter] = useState<SocialChannel | 'tous'>('tous');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New order form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [channel, setChannel] = useState<SocialChannel>('facebook');
  const [city, setCity] = useState('Antananarivo');
  const [district, setDistrict] = useState('Ivandry');
  const [addressNote, setAddressNote] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('motard_tana');
  const [courierName, setCourierName] = useState('Rija Motard');
  const [zoneId, setZoneId] = useState(state.zones[1]?.id || state.zones[0]?.id || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mvola');
  const [paymentReference, setPaymentReference] = useState('');
  const [discountAr, setDiscountAr] = useState(0);
  const [note, setNote] = useState('');
  const [items, setItems] = useState<OrderItem[]>(() => {
    const first = state.products[0];
    return first
      ? [{ productId: first.id, name: first.name, sku: first.sku, variant: first.variant, qty: 1, unitPriceAr: first.priceAr }]
      : [];
  });

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.orders]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((order) => {
        if (statusFilter !== 'toutes' && order.status !== statusFilter) return false;
        if (channelFilter !== 'tous' && order.channel !== channelFilter) return false;
        if (!q) return true;
        return (
          order.reference.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.toLowerCase().includes(q) ||
          order.district.toLowerCase().includes(q) ||
          order.city.toLowerCase().includes(q)
        );
      });
  }, [state.orders, search, statusFilter, channelFilter]);

  const selectedZone = state.zones.find((z) => z.id === zoneId) || state.zones[0];
  const draftSubtotal = items.reduce((sum, i) => sum + i.qty * i.unitPriceAr, 0);
  const draftFee = deliveryMode === 'retrait_boutique' ? 0 : selectedZone?.feeAr || 0;
  const draftTotal = Math.max(0, draftSubtotal + draftFee - discountAr);

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      onNotify(label);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify('Impossible de copier automatiquement.');
    }
  };

  const handleAddItemRow = () => {
    const prod = state.products[0];
    if (!prod) return;
    setItems([
      ...items,
      {
        productId: prod.id,
        name: prod.name,
        sku: prod.sku,
        variant: prod.variant,
        qty: 1,
        unitPriceAr: prod.priceAr,
      },
    ]);
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim() || items.length === 0) return;

    const seq = 105 + state.orders.length;
    const now = new Date();
    const order: Order = {
      id: `o-${Date.now()}`,
      reference: `BZ-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}-${seq}`,
      createdAt: now.toISOString(),
      channel,
      status: paymentReference.trim() ? 'payee' : 'nouvelle',
      customerId: `c-${Date.now()}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      city: city.trim() || 'Antananarivo',
      district: district.trim() || 'Centre',
      addressNote: addressNote.trim(),
      deliveryMode,
      courierName: deliveryMode === 'retrait_boutique' ? 'Boutique' : courierName.trim(),
      deliveryFeeAr: draftFee,
      discountAr: Math.max(0, Number(discountAr) || 0),
      paymentMethod,
      paymentStatus: paymentReference.trim() ? 'verifie' : 'en_attente',
      paymentReference: paymentReference.trim(),
      items,
      note: note.trim(),
    };

    onAddOrder(order);
    onSetNewOrderOpen(false);
    setCustomerName('');
    setCustomerPhone('');
    setAddressNote('');
    setPaymentReference('');
    setDiscountAr(0);
    setNote('');
    onNotify(`Commande ${order.reference} enregistrée.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Commandes sociales</h1>
          <p className="mt-1 text-sm text-slate-500">
            Centralisez vos ventes Facebook Live, WhatsApp, Instagram et TikTok.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSetNewOrderOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Nouvelle commande
        </button>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === f.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Client, tél, quartier, réf..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full sm:w-64 focus:outline-none focus:border-[#0F4C3A]"
            />
          </div>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as SocialChannel | 'tous')}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
          >
            <option value="tous">Tous les réseaux</option>
            {(Object.keys(CHANNEL_LABELS) as SocialChannel[]).map((ch) => (
              <option key={ch} value={ch}>
                {CHANNEL_LABELS[ch]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-5">Référence</th>
                <th className="py-3 px-4">Client & téléphone</th>
                <th className="py-3 px-4">Destination</th>
                <th className="py-3 px-4">Réseau</th>
                <th className="py-3 px-4">Paiement</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredOrders.map((order) => {
                const statusMeta = ORDER_STATUS_META[order.status];
                const payMeta = PAYMENT_STATUS_LABELS[order.paymentStatus];
                return (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-5 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                      {order.reference}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900 whitespace-nowrap">
                        {order.customerName}
                      </p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {order.customerPhone}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {order.district}, {order.city}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {CHANNEL_LABELS[order.channel]}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <p className="text-slate-800">{PAYMENT_METHOD_LABELS[order.paymentMethod]}</p>
                      <p className={payMeta.colorClass}>{payMeta.label}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span className={statusMeta.colorClass}>{statusMeta.label}</span>
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-medium text-slate-900 whitespace-nowrap tabular-nums">
                      {formatAr(getOrderTotal(order))}
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    Aucune commande ne correspond à votre recherche.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order detail drawer */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]">
          <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 no-print">
              <div>
                <p className="text-xs font-mono text-slate-500 tabular-nums">
                  {selectedOrder.reference} · {formatDateTime(selectedOrder.createdAt)}
                </p>
                <h2 className="text-lg font-semibold text-slate-900">
                  {selectedOrder.customerName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectOrder(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Printable receipt header */}
              <div className="hidden print:flex items-center justify-between border-b border-slate-200 pb-4">
                <BiznakaLogo concept={state.settings.defaultLogo} size="md" />
                <div className="text-right text-xs">
                  <p className="font-semibold">{state.settings.shopName}</p>
                  <p>{state.settings.phone}</p>
                  <p>{selectedOrder.reference}</p>
                </div>
              </div>

              {/* Status & payment controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 no-print">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-600">Statut commande</span>
                  <select
                    value={selectedOrder.status}
                    onChange={(e) => {
                      onUpdateOrder({ ...selectedOrder, status: e.target.value as OrderStatus });
                      onNotify('Statut mis à jour.');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  >
                    {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-600">Statut paiement</span>
                  <select
                    value={selectedOrder.paymentStatus}
                    onChange={(e) => {
                      onUpdateOrder({
                        ...selectedOrder,
                        paymentStatus: e.target.value as PaymentStatus,
                      });
                      onNotify('Statut de paiement mis à jour.');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  >
                    {(Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[]).map((ps) => (
                      <option key={ps} value={ps}>
                        {PAYMENT_STATUS_LABELS[ps].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Customer & delivery details */}
              <div className="border-t border-slate-100 pt-5 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Téléphone</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {selectedOrder.customerPhone}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Réseau d’origine</span>
                  <span className="text-slate-900">{CHANNEL_LABELS[selectedOrder.channel]}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Livraison</span>
                  <span className="text-slate-900 text-right">
                    {DELIVERY_MODE_LABELS[selectedOrder.deliveryMode]}
                    {selectedOrder.courierName ? ` · ${selectedOrder.courierName}` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Adresse</span>
                  <span className="text-slate-900 text-right">
                    {selectedOrder.district}, {selectedOrder.city}
                  </span>
                </div>
                {selectedOrder.addressNote && (
                  <p className="text-xs text-slate-500 pt-1">{selectedOrder.addressNote}</p>
                )}
              </div>

              {/* Items */}
              <div className="border-t border-slate-100 pt-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-700">Articles commandés</h3>
                <div className="divide-y divide-slate-100">
                  {selectedOrder.items.map((item, idx) => (
                    <div key={`${item.sku}-${idx}`} className="py-2.5 flex justify-between gap-4 text-sm">
                      <div>
                        <p className="font-medium text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {item.qty} × {formatAr(item.unitPriceAr)} · {item.variant}
                        </p>
                      </div>
                      <span className="font-mono text-slate-900 tabular-nums whitespace-nowrap">
                        {formatAr(item.qty * item.unitPriceAr)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-slate-200 pt-3 space-y-1.5 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Sous-total</span>
                    <span className="font-mono tabular-nums">
                      {formatAr(getOrderSubtotal(selectedOrder))}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Frais de livraison</span>
                    <span className="font-mono tabular-nums">
                      {formatAr(selectedOrder.deliveryFeeAr)}
                    </span>
                  </div>
                  {selectedOrder.discountAr > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Remise</span>
                      <span className="font-mono tabular-nums">
                        -{formatAr(selectedOrder.discountAr)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-slate-900 pt-1">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">
                      {formatAr(getOrderTotal(selectedOrder))}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment reference */}
              <div className="border-t border-slate-100 pt-5 space-y-2 no-print">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-600">
                    Référence Mobile Money ({PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod]})
                  </span>
                  <input
                    type="text"
                    value={selectedOrder.paymentReference}
                    placeholder="Ex. MVL-88412093"
                    onChange={(e) =>
                      onUpdateOrder({ ...selectedOrder, paymentReference: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  />
                </label>
              </div>

              {/* Quick actions */}
              <div className="border-t border-slate-100 pt-5 space-y-2.5 no-print">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      buildCustomerMessage(selectedOrder, state.settings),
                      'cust',
                      'Message client copié pour WhatsApp / Messenger.',
                    )
                  }
                  className="w-full py-2.5 px-4 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors flex items-center justify-center gap-2"
                >
                  {copiedId === 'cust' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  Copier confirmation client (WhatsApp / DM)
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        buildCourierMessage(selectedOrder),
                        'cour',
                        'Fiche livreur copiée.',
                      )
                    }
                    className="py-2 px-3 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5"
                  >
                    {copiedId === 'cour' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Fiche livreur
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="py-2 px-3 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimer reçu
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteOrder(selectedOrder.id);
                    onSelectOrder(null);
                    onNotify('Commande supprimée.');
                  }}
                  className="w-full py-2 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Supprimer cette commande
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New order modal */}
      {newOrderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleCreateOrder}
            className="w-full max-w-2xl max-h-[90vh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Nouvelle commande sociale</h2>
              <button
                type="button"
                onClick={() => onSetNewOrderOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Nom du client *</span>
                  <input
                    required
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ex. Fanja Rakotobe"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Téléphone *</span>
                  <input
                    required
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="034 XX XXX XX"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Réseau social</span>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as SocialChannel)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  >
                    {(Object.keys(CHANNEL_LABELS) as SocialChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {CHANNEL_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Zone tarifaire</span>
                  <select
                    value={zoneId}
                    onChange={(e) => setZoneId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  >
                    {state.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.label} ({formatAr(z.feeAr)})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Quartier / Commune</span>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Ville</span>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Mode de livraison</span>
                  <select
                    value={deliveryMode}
                    onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  >
                    {(Object.keys(DELIVERY_MODE_LABELS) as DeliveryMode[]).map((dm) => (
                      <option key={dm} value={dm}>
                        {DELIVERY_MODE_LABELS[dm]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Livreur / Coopérative</span>
                  <input
                    type="text"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Repère d’adresse</span>
                <input
                  type="text"
                  value={addressNote}
                  onChange={(e) => setAddressNote(e.target.value)}
                  placeholder="Ex. Près de l’agence Cotisse / portail vert"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>

              {/* Line items */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Produits</span>
                  <button
                    type="button"
                    onClick={handleAddItemRow}
                    className="text-xs font-medium text-[#0F4C3A] hover:underline"
                  >
                    + Ajouter un article
                  </button>
                </div>
                {items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={item.productId}
                      onChange={(e) => {
                        const prod = state.products.find((p) => p.id === e.target.value);
                        if (!prod) return;
                        const next = [...items];
                        next[idx] = {
                          productId: prod.id,
                          name: prod.name,
                          sku: prod.sku,
                          variant: prod.variant,
                          qty: item.qty,
                          unitPriceAr: prod.priceAr,
                        };
                        setItems(next);
                      }}
                      className="col-span-7 px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
                    >
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatAr(p.priceAr)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...item, qty: Math.max(1, Number(e.target.value) || 1) };
                        setItems(next);
                      }}
                      className="col-span-2 px-2 py-2 text-xs font-mono text-center border border-slate-200 rounded-lg tabular-nums"
                    />
                    <span className="col-span-2 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {formatAr(item.qty * item.unitPriceAr)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                      aria-label="Retirer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Payment */}
              <div className="border-t border-slate-100 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Paiement</span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                      <option key={pm} value={pm}>
                        {PAYMENT_METHOD_LABELS[pm]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Réf. Mobile Money</span>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Optionnel"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Remise (Ar)</span>
                  <input
                    type="number"
                    min={0}
                    value={discountAr}
                    onChange={(e) => setDiscountAr(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 tabular-nums">
                Livraison : <span className="font-mono font-medium">{formatAr(draftFee)}</span> · Total :{' '}
                <span className="font-mono text-base font-bold text-slate-900">
                  {formatAr(draftTotal)}
                </span>
              </div>
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => onSetNewOrderOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap"
                >
                  Créer la commande
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

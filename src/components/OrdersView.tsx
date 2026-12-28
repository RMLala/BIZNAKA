import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Pencil,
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
  PeriodFilterValue,
  SaleType,
  SocialChannel,
} from '../types/biznaka';
import {
  CHANNEL_LABELS,
  DELIVERY_MODE_LABELS,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  SALE_TYPE_LABELS,
  buildCourierMessage,
  buildCustomerMessage,
  exportToCsv,
  formatAr,
  formatDateShort,
  formatDateTime,
  getOrderGrossMargin,
  getOrderRemaining,
  getOrderSubtotal,
  getOrderTotal,
} from '../lib/format';
import { DEFAULT_PERIOD, matchesPeriod } from '../lib/period';
import { PeriodFilter } from './PeriodFilter';
import { BiznakaLogo } from './BiznakaLogo';

interface OrdersViewProps {
  state: BiznakaState;
  initialStatusFilter?: OrderStatus | 'toutes' | 'actives';
  initialSaleTypeFilter?: SaleType | 'tous';
  prefillCustomer?: { name: string; phone: string; city: string; district: string; channel: SocialChannel } | null;
  selectedOrder: Order | null;
  newOrderOpen: boolean;
  onClearPrefill?: () => void;
  onSelectOrder: (order: Order | null) => void;
  onSetNewOrderOpen: (open: boolean) => void;
  onAddOrder: (order: Order) => void;
  onUpdateOrder: (order: Order) => void;
  onDeleteOrder: (orderId: string) => void;
  onNotify: (msg: string) => void;
}

const STATUS_FILTERS: Array<{ id: OrderStatus | 'toutes' | 'actives'; label: string }> = [
  { id: 'toutes', label: 'Toutes' },
  { id: 'actives', label: 'En cours' },
  { id: 'nouvelle', label: 'Nouvelles' },
  { id: 'confirmee', label: 'Confirmées' },
  { id: 'payee', label: 'Payées' },
  { id: 'en_livraison', label: 'En livraison' },
  { id: 'livree', label: 'Livrées' },
];

export function OrdersView({
  state,
  initialStatusFilter = 'toutes',
  initialSaleTypeFilter = 'tous',
  prefillCustomer,
  selectedOrder,
  newOrderOpen,
  onClearPrefill,
  onSelectOrder,
  onSetNewOrderOpen,
  onAddOrder,
  onUpdateOrder,
  onDeleteOrder,
  onNotify,
}: OrdersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'toutes' | 'actives'>(
    initialStatusFilter,
  );
  const [channelFilter, setChannelFilter] = useState<SocialChannel | 'tous'>('tous');
  const [saleTypeFilter, setSaleTypeFilter] = useState<SaleType | 'tous'>(initialSaleTypeFilter);
  const [period, setPeriod] = useState<PeriodFilterValue>(DEFAULT_PERIOD);
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'total'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Order create / edit modal state
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [channel, setChannel] = useState<SocialChannel>('direct');
  const [saleType, setSaleType] = useState<SaleType>('detail');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [city, setCity] = useState('Antananarivo');
  const [district, setDistrict] = useState('Ivandry');
  const [addressNote, setAddressNote] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('retrait_boutique');
  const [courierId, setCourierId] = useState(state.couriers[0]?.id || '');
  const [zoneId, setZoneId] = useState(state.zones[1]?.id || state.zones[0]?.id || '');
  const [customDeliveryFee, setCustomDeliveryFee] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mvola');
  const [amountPaidAr, setAmountPaidAr] = useState(0);
  const [paymentReference, setPaymentReference] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [discountAr, setDiscountAr] = useState(0);
  const [note, setNote] = useState('');
  const [items, setItems] = useState<OrderItem[]>([]);

  const resetFormForNew = () => {
    setEditingOrder(null);
    const first = state.products[0];
    setCustomerName('');
    setCustomerPhone('');
    setChannel('direct');
    setSaleType('detail');
    setOrderDate(new Date().toISOString().slice(0, 10));
    setCity('Antananarivo');
    setDistrict('Centre');
    setAddressNote('');
    setDeliveryMode('retrait_boutique');
    setCourierId(state.couriers[0]?.id || '');
    setZoneId(state.zones[0]?.id || '');
    setCustomDeliveryFee(0);
    setPaymentMethod('mvola');
    setAmountPaidAr(0);
    setPaymentReference('');
    setDueDate('');
    setDiscountAr(0);
    setNote('');
    setItems(
      first
        ? [
            {
              productId: first.id,
              name: first.name,
              sku: first.sku,
              variant: first.variant,
              qty: 1,
              unitPriceAr: first.priceAr,
              unitCostAr: first.costAr,
            },
          ]
        : [],
    );
  };

  useEffect(() => {
    if (newOrderOpen && !editingOrder) {
      if (items.length === 0) {
        resetFormForNew();
      }
      if (prefillCustomer) {
        setCustomerName(prefillCustomer.name);
        setCustomerPhone(prefillCustomer.phone);
        setCity(prefillCustomer.city);
        setDistrict(prefillCustomer.district);
        setChannel(prefillCustomer.channel);
        onClearPrefill?.();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newOrderOpen, prefillCustomer]);

  const openEditOrder = (order: Order) => {
    setEditingOrder(order);
    setCustomerName(order.customerName);
    setCustomerPhone(order.customerPhone);
    setChannel(order.channel);
    setSaleType(order.saleType || 'detail');
    setOrderDate(order.createdAt.slice(0, 10));
    setCity(order.city);
    setDistrict(order.district);
    setAddressNote(order.addressNote);
    setDeliveryMode(order.deliveryMode);
    setCourierId(order.courierId || '');
    setCustomDeliveryFee(order.deliveryFeeAr);
    setPaymentMethod(order.paymentMethod);
    setAmountPaidAr(order.amountPaidAr);
    setPaymentReference(order.paymentReference);
    setDueDate(order.dueDate || '');
    setDiscountAr(order.discountAr);
    setNote(order.note);
    setItems(order.items.map((i) => ({ ...i })));
    onSetNewOrderOpen(true);
  };

  const applySaleTypeToItems = (nextType: SaleType) => {
    setSaleType(nextType);
    setItems((prev) =>
      prev.map((item) => {
        const prod = state.products.find((p) => p.id === item.productId);
        if (!prod) return item;
        const unitPriceAr =
          nextType === 'gros' && prod.wholesalePriceAr ? prod.wholesalePriceAr : prod.priceAr;
        return { ...item, unitPriceAr, unitCostAr: prod.costAr };
      }),
    );
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.orders]
      .filter((order) => {
        if (!matchesPeriod(order.createdAt, period)) return false;
        if (statusFilter === 'actives') {
          if (order.status === 'livree' || order.status === 'annulee') return false;
        } else if (statusFilter !== 'toutes' && order.status !== statusFilter) {
          return false;
        }
        if (channelFilter !== 'tous' && order.channel !== channelFilter) return false;
        if (saleTypeFilter !== 'tous' && (order.saleType || 'detail') !== saleTypeFilter) return false;
        if (unpaidOnly && getOrderRemaining(order) <= 0) return false;
        if (!q) return true;
        return (
          order.reference.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.toLowerCase().includes(q) ||
          order.district.toLowerCase().includes(q) ||
          order.city.toLowerCase().includes(q) ||
          order.courierName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const cmp =
          sortBy === 'date'
            ? a.createdAt.localeCompare(b.createdAt)
            : getOrderTotal(a) - getOrderTotal(b);
        return sortDir === 'desc' ? -cmp : cmp;
      });
  }, [state.orders, search, statusFilter, channelFilter, saleTypeFilter, period, unpaidOnly, sortBy, sortDir]);

  const filteredTotals = useMemo(() => {
    const valid = filteredOrders.filter((o) => o.status !== 'annulee');
    return {
      count: valid.length,
      revenue: valid.reduce((s, o) => s + getOrderTotal(o), 0),
      margin: valid.reduce((s, o) => s + getOrderGrossMargin(o, state.products), 0),
      remaining: valid.reduce((s, o) => s + getOrderRemaining(o), 0),
    };
  }, [filteredOrders, state.products]);

  const selectedCourier = state.couriers.find((c) => c.id === courierId);
  const draftSubtotal = items.reduce((sum, i) => sum + i.qty * i.unitPriceAr, 0);
  const draftFee = deliveryMode === 'retrait_boutique' ? 0 : Math.max(0, Number(customDeliveryFee) || 0);
  const draftTotal = Math.max(0, draftSubtotal + draftFee - discountAr);

  const toggleSort = (col: 'date' | 'total') => {
    if (sortBy === col) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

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
        qty: saleType === 'gros' ? prod.wholesaleMinQty || 5 : 1,
        unitPriceAr:
          saleType === 'gros' && prod.wholesalePriceAr ? prod.wholesalePriceAr : prod.priceAr,
        unitCostAr: prod.costAr,
      },
    ]);
  };

  const handleSaveOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim() || items.length === 0) return;

    const paid = Math.min(draftTotal, Math.max(0, Number(amountPaidAr) || 0));
    const paymentStatus: PaymentStatus =
      paid >= draftTotal && draftTotal > 0 ? 'verifie' : paid > 0 ? 'partiel' : 'en_attente';

    if (editingOrder) {
      const updated: Order = {
        ...editingOrder,
        createdAt: orderDate ? `${orderDate}T${editingOrder.createdAt.slice(11) || '12:00:00.000Z'}` : editingOrder.createdAt,
        channel,
        saleType,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        city: city.trim() || 'Antananarivo',
        district: district.trim() || 'Centre',
        addressNote: addressNote.trim(),
        deliveryMode,
        courierId: deliveryMode === 'retrait_boutique' ? undefined : selectedCourier?.id,
        courierName: deliveryMode === 'retrait_boutique' ? 'Boutique' : selectedCourier?.name || '',
        courierSettled: paymentStatus === 'verifie',
        deliveryFeeAr: draftFee,
        discountAr: Math.max(0, Number(discountAr) || 0),
        paymentMethod,
        paymentStatus,
        amountPaidAr: paid,
        paymentReference: paymentReference.trim(),
        dueDate: dueDate || undefined,
        items,
        note: note.trim(),
      };
      onUpdateOrder(updated);
      if (selectedOrder?.id === updated.id) onSelectOrder(updated);
      onSetNewOrderOpen(false);
      setEditingOrder(null);
      onNotify(`Commande ${updated.reference} modifiée.`);
      return;
    }

    const seq = 105 + state.orders.length;
    const now = new Date();
    const createdIso = orderDate
      ? `${orderDate}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:00.000Z`
      : now.toISOString();

    const order: Order = {
      id: `o-${Date.now()}`,
      reference: `BZ-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}-${seq}`,
      createdAt: createdIso,
      channel,
      saleType,
      status: paymentStatus === 'verifie' ? 'payee' : 'nouvelle',
      customerId: `c-${Date.now()}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      city: city.trim() || 'Antananarivo',
      district: district.trim() || 'Centre',
      addressNote: addressNote.trim(),
      deliveryMode,
      courierId: deliveryMode === 'retrait_boutique' ? undefined : selectedCourier?.id,
      courierName: deliveryMode === 'retrait_boutique' ? 'Boutique' : selectedCourier?.name || '',
      courierSettled: paymentStatus === 'verifie',
      deliveryFeeAr: draftFee,
      discountAr: Math.max(0, Number(discountAr) || 0),
      paymentMethod,
      paymentStatus,
      amountPaidAr: paid,
      paymentReference: paymentReference.trim(),
      dueDate: dueDate || undefined,
      items,
      note: note.trim(),
    };

    onAddOrder(order);
    onSetNewOrderOpen(false);
    resetFormForNew();
    onNotify(`Vente ${order.reference} enregistrée.`);
  };

  const handleExportCsv = () => {
    exportToCsv(
      `biznaka-ventes-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Réf', 'Date', 'Type', 'Canal', 'Client', 'Téléphone', 'Ville', 'Quartier', 'Statut', 'Paiement', 'Total (Ar)', 'Marge (Ar)', 'Reste (Ar)'],
      filteredOrders.map((o) => [
        o.reference,
        o.createdAt.slice(0, 10),
        SALE_TYPE_LABELS[o.saleType || 'detail'],
        CHANNEL_LABELS[o.channel],
        o.customerName,
        o.customerPhone,
        o.city,
        o.district,
        ORDER_STATUS_META[o.status].label,
        PAYMENT_METHOD_LABELS[o.paymentMethod],
        getOrderTotal(o),
        getOrderGrossMargin(o, state.products),
        getOrderRemaining(o),
      ]),
    );
    onNotify('Ventes exportées en CSV.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Commandes & ventes directes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ventes directes (détail ou gros) et réseaux sociaux, avec édition complète, acomptes et marges.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white text-xs font-medium text-slate-700 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              resetFormForNew();
              onSetNewOrderOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nouvelle vente
          </button>
        </div>
      </div>

      {/* Period Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-slate-500">Ventes filtrées</p>
          <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
            {filteredTotals.count}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-slate-500">CA période</p>
          <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
            {formatAr(filteredTotals.revenue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-slate-500">Marge brute</p>
          <p className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums">
            {formatAr(filteredTotals.margin)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-slate-500">Solde à encaisser</p>
          <p className="mt-1 font-mono text-base font-bold text-amber-700 tabular-nums">
            {formatAr(filteredTotals.remaining)}
          </p>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="space-y-3">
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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Client, tél, quartier, livreur..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full focus:outline-none focus:border-[#0F4C3A]"
            />
          </div>
          <PeriodFilter value={period} onChange={setPeriod} />
          <select
            value={saleTypeFilter}
            onChange={(e) => setSaleTypeFilter(e.target.value as SaleType | 'tous')}
            className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="tous">Détail & Gros</option>
            <option value="detail">Détail uniquement</option>
            <option value="gros">Gros uniquement</option>
          </select>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as SocialChannel | 'tous')}
            className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="tous">Tous les canaux</option>
            {(Object.keys(CHANNEL_LABELS) as SocialChannel[]).map((ch) => (
              <option key={ch} value={ch}>
                {CHANNEL_LABELS[ch]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setUnpaidOnly((v) => !v)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap ${
              unpaidOnly
                ? 'border-amber-600 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Solde dû uniquement
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-5">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Référence
                    {sortBy === 'date' &&
                      (sortDir === 'desc' ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
                  </button>
                </th>
                <th className="py-3 px-4">Client & téléphone</th>
                <th className="py-3 px-4">Canal / Type</th>
                <th className="py-3 px-4">Destination</th>
                <th className="py-3 px-4">Paiement / Statut</th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('total')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Total / Reste
                    {sortBy === 'total' &&
                      (sortDir === 'desc' ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
                  </button>
                </th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredOrders.map((order) => {
                const statusMeta = ORDER_STATUS_META[order.status];
                const payMeta = PAYMENT_STATUS_LABELS[order.paymentStatus];
                const remaining = getOrderRemaining(order);
                return (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-5 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                      <p>{order.reference}</p>
                      <p className="text-[11px] text-slate-400">{formatDateShort(order.createdAt)}</p>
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
                      <p>{CHANNEL_LABELS[order.channel]}</p>
                      <p className="font-medium text-[#0F4C3A]">
                        {SALE_TYPE_LABELS[order.saleType || 'detail']}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <p>
                        {order.district}, {order.city}
                      </p>
                      <p className="text-slate-400">{order.courierName || 'Boutique'}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <p className={statusMeta.colorClass}>{statusMeta.label}</p>
                      <p className={payMeta.colorClass}>
                        {PAYMENT_METHOD_LABELS[order.paymentMethod]} · {payMeta.label}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono whitespace-nowrap tabular-nums">
                      <p className="font-medium text-slate-900">{formatAr(getOrderTotal(order))}</p>
                      {remaining > 0 && (
                        <p className="text-[11px] text-amber-700">Reste {formatAr(remaining)}</p>
                      )}
                    </td>
                    <td
                      className="py-3.5 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openEditOrder(order)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="w-3 h-3" />
                        Modifier
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    Aucune vente ne correspond à vos filtres.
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
                  {selectedOrder.reference} · {SALE_TYPE_LABELS[selectedOrder.saleType || 'detail']} ·{' '}
                  {formatDateTime(selectedOrder.createdAt)}
                </p>
                <h2 className="text-lg font-semibold text-slate-900">
                  {selectedOrder.customerName}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditOrder(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={() => onSelectOrder(null)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Printable receipt header */}
              <div className="hidden print:flex items-center justify-between border-b border-slate-200 pb-4">
                <BiznakaLogo size="md" />
                <div className="text-right text-xs">
                  <p className="font-semibold">{state.settings.shopName}</p>
                  <p>{state.settings.phone}</p>
                  <p>{selectedOrder.reference}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 no-print">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-600">Statut commande</span>
                  <select
                    value={selectedOrder.status}
                    onChange={(e) => {
                      onUpdateOrder({ ...selectedOrder, status: e.target.value as OrderStatus });
                      onNotify('Statut mis à jour.');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-600">Livreur assigné</span>
                  <select
                    value={selectedOrder.courierId || ''}
                    onChange={(e) => {
                      const cr = state.couriers.find((c) => c.id === e.target.value);
                      onUpdateOrder({
                        ...selectedOrder,
                        courierId: cr?.id,
                        courierName: cr?.name || '',
                      });
                      onNotify('Livreur mis à jour.');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="">Boutique / non assigné</option>
                    {state.couriers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Téléphone</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {selectedOrder.customerPhone}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Canal / Type</span>
                  <span className="text-slate-900">
                    {CHANNEL_LABELS[selectedOrder.channel]} ·{' '}
                    {SALE_TYPE_LABELS[selectedOrder.saleType || 'detail']}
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

              <div className="border-t border-slate-100 pt-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-700">Articles vendus</h3>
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
                    <span>Livraison</span>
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
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>Marge brute estimée</span>
                    <span className="font-mono font-semibold tabular-nums">
                      +{formatAr(getOrderGrossMargin(selectedOrder, state.products))}
                    </span>
                  </div>
                  {getOrderRemaining(selectedOrder) > 0 && (
                    <div className="flex justify-between text-sm font-semibold text-amber-700">
                      <span>Reste à payer</span>
                      <span className="font-mono tabular-nums">
                        {formatAr(getOrderRemaining(selectedOrder))}
                      </span>
                    </div>
                  )}
                </div>
              </div>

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
                  className="w-full py-2.5 px-4 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] flex items-center justify-center gap-2"
                >
                  {copiedId === 'cust' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  Copier confirmation client
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(buildCourierMessage(selectedOrder), 'cour', 'Fiche livreur copiée.')
                    }
                    className="py-2 px-3 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50 flex items-center justify-center gap-1.5"
                  >
                    {copiedId === 'cour' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Fiche livreur
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="py-2 px-3 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50 flex items-center justify-center gap-1.5"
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
                  className="w-full py-2 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Supprimer cette vente
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Order modal */}
      {newOrderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSaveOrder}
            className="w-full max-w-2xl max-h-[90vh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingOrder
                  ? `Modifier ${editingOrder.reference}`
                  : 'Nouvelle vente (directe ou réseau social)'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  onSetNewOrderOpen(false);
                  setEditingOrder(null);
                }}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Sale type switcher: Détail vs Gros */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => applySaleTypeToItems('detail')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    saleType === 'detail'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Vente au détail
                </button>
                <button
                  type="button"
                  onClick={() => applySaleTypeToItems('gros')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    saleType === 'gros'
                      ? 'bg-white text-[#0F4C3A] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Vente en gros (tarif pro)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Nom du client *</span>
                  <input
                    required
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ex. Client boutique / Fanja Rakotobe"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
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
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Canal de vente</span>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as SocialChannel)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(CHANNEL_LABELS) as SocialChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {CHANNEL_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Date de vente</span>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Mode de remise</span>
                  <select
                    value={deliveryMode}
                    onChange={(e) => {
                      const mode = e.target.value as DeliveryMode;
                      setDeliveryMode(mode);
                      if (mode === 'retrait_boutique') {
                        setCustomDeliveryFee(0);
                      } else if (customDeliveryFee === 0) {
                        const z = state.zones.find((x) => x.id === zoneId) || state.zones[0];
                        setCustomDeliveryFee(z?.feeAr || 5000);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(DELIVERY_MODE_LABELS) as DeliveryMode[]).map((dm) => (
                      <option key={dm} value={dm}>
                        {DELIVERY_MODE_LABELS[dm]}
                      </option>
                    ))}
                  </select>
                </label>
                {deliveryMode !== 'retrait_boutique' ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Zone tarifaire</span>
                    <select
                      value={zoneId}
                      onChange={(e) => {
                        setZoneId(e.target.value);
                        const z = state.zones.find((x) => x.id === e.target.value);
                        if (z) setCustomDeliveryFee(z.feeAr);
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    >
                      {state.zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.label} ({formatAr(z.feeAr)})
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="hidden sm:block" />
                )}
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Quartier</span>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Ville</span>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                {deliveryMode !== 'retrait_boutique' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">Livreur</span>
                      <select
                        value={courierId}
                        onChange={(e) => setCourierId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      >
                        <option value="">À assigner</option>
                        {state.couriers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({DELIVERY_MODE_LABELS[c.type]})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">Frais livraison (Ar)</span>
                      <input
                        type="number"
                        min={0}
                        value={customDeliveryFee}
                        onChange={(e) => setCustomDeliveryFee(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                      />
                    </label>
                  </>
                )}
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Repère d’adresse</span>
                <input
                  type="text"
                  value={addressNote}
                  onChange={(e) => setAddressNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>

              {/* Editable line items including unit price */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Articles ({saleType === 'gros' ? 'prix gros suggéré' : 'prix détail'} modifiable)
                  </span>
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
                          unitPriceAr:
                            saleType === 'gros' && prod.wholesalePriceAr
                              ? prod.wholesalePriceAr
                              : prod.priceAr,
                          unitCostAr: prod.costAr,
                        };
                        setItems(next);
                      }}
                      className="col-span-5 px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
                    >
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      title="Quantité"
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...item, qty: Math.max(1, Number(e.target.value) || 1) };
                        setItems(next);
                      }}
                      className="col-span-2 px-2 py-2 text-xs font-mono text-center border border-slate-200 rounded-lg tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.unitPriceAr}
                      title="Prix unitaire (Ar)"
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = {
                          ...item,
                          unitPriceAr: Math.max(0, Number(e.target.value) || 0),
                        };
                        setItems(next);
                      }}
                      className="col-span-4 px-2 py-2 text-xs font-mono text-right border border-slate-200 rounded-lg tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Paiement</span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                      <option key={pm} value={pm}>
                        {PAYMENT_METHOD_LABELS[pm]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Acompte / payé</span>
                  <input
                    type="number"
                    min={0}
                    max={draftTotal}
                    value={amountPaidAr}
                    onChange={(e) => setAmountPaidAr(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Réf. paiement</span>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Remise (Ar)</span>
                  <input
                    type="number"
                    min={0}
                    value={discountAr}
                    onChange={(e) => setDiscountAr(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Échéance (si crédit)</span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Note interne</span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 tabular-nums">
                Total :{' '}
                <span className="font-mono text-base font-bold text-slate-900">
                  {formatAr(draftTotal)}
                </span>
                {draftFee > 0 && (
                  <span className="ml-2 text-slate-500">(dont livr. {formatAr(draftFee)})</span>
                )}
              </div>
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onSetNewOrderOpen(false);
                    setEditingOrder(null);
                  }}
                  className="px-4 py-2 text-sm text-slate-600"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
                >
                  {editingOrder ? 'Enregistrer modifications' : 'Valider la vente'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

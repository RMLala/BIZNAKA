import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Banknote,
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BiznakaState,
  Courier,
  Customer,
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
  buildCourierMessage,
  buildCustomerMessage,
  exportToCsv,
  formatAr,
  formatDateShort,
  formatDateTime,
  getChannelLabel,
  getDeliveryModeLabel,
  getOrderGrossMargin,
  getOrderRemaining,
  getOrderStatusMeta,
  getOrderSubtotal,
  getOrderTotal,
  getPaymentMethodLabel,
  getPaymentStatusMeta,
  getSaleTypeLabel,
} from '../lib/format';
import { DEFAULT_PERIOD, matchesPeriod } from '../lib/period';
import { useI18n } from '../lib/i18n';
import { PeriodFilter } from './PeriodFilter';
import { BiznakaLogo } from './BiznakaLogo';
import { KpiInfoTip } from './KpiInfoTip';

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
  onSettleOrderPayment?: (orderId: string, amountAr: number, wallet: PaymentMethod, ref: string) => void;
  onAddCustomer?: (customer: Customer) => void;
  onAddCourier?: (courier: Courier) => void;
  onNotify: (msg: string) => void;
}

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
  onSettleOrderPayment,
  onAddCustomer,
  onAddCourier,
  onNotify,
}: OrdersViewProps) {
  const { t, lang, pick } = useI18n();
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
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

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

  // Balance settlement form state (inside detail drawer)
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleWallet, setSettleWallet] = useState<PaymentMethod>('mvola');
  const [settleRef, setSettleRef] = useState('');

  // Inline quick-create states for linked records
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcDistrict, setQcDistrict] = useState('');
  const [qcCity, setQcCity] = useState('Antananarivo');

  const [quickCourierOpen, setQuickCourierOpen] = useState(false);
  const [qcrName, setQcrName] = useState('');
  const [qcrPhone, setQcrPhone] = useState('');
  const [qcrFee, setQcrFee] = useState(5000);

  const statusFilters: Array<{ id: OrderStatus | 'toutes' | 'actives'; label: string }> = [
    { id: 'toutes', label: pick('Toutes', 'Rehetra') },
    { id: 'actives', label: pick('En cours', 'Efa mandeha') },
    { id: 'nouvelle', label: pick('Nouvelles', 'Vaovao') },
    { id: 'confirmee', label: pick('Confirmées', 'Voamarina') },
    { id: 'payee', label: pick('Payées', 'Voaloa') },
    { id: 'en_livraison', label: pick('En livraison', 'An-dalana') },
    { id: 'livree', label: pick('Livrées', 'Voaray') },
  ];

  useEffect(() => {
    if (selectedOrder) {
      setSettleAmount(getOrderRemaining(selectedOrder));
      setSettleWallet(selectedOrder.paymentMethod);
      setSettleRef('');
    }
  }, [selectedOrder?.id, selectedOrder?.amountPaidAr]);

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
              itemType: first.itemType || 'bien',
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
      onNotify(pick('Impossible de copier automatiquement.', 'Tsy azo nadika ho azy.'));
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
        itemType: prod.itemType || 'bien',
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
      onNotify(pick(`Commande ${updated.reference} modifiée.`, `Voaova ny baiko ${updated.reference}.`));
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
    onNotify(pick(`Vente ${order.reference} enregistrée.`, `Voarakitra ny varotra ${order.reference}.`));
  };

  const handleExportCsv = () => {
    exportToCsv(
      `biznaka-ventes-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        pick('Réf', 'Laharana'),
        pick('Date', 'Daty'),
        pick('Type', 'Karazana'),
        pick('Canal', 'Fantsona'),
        pick('Client', 'Mpanjifa'),
        pick('Téléphone', 'Finday'),
        pick('Ville', 'Tanàna'),
        pick('Quartier', 'Fokontany'),
        pick('Statut', 'Toetra'),
        pick('Paiement', 'Fandoavana'),
        `${pick('Total', 'Fitambarany')} (Ar)`,
        `${pick('Marge', 'Tombony')} (Ar)`,
        `${pick('Reste', 'Sisa')} (Ar)`,
      ],
      filteredOrders.map((o) => [
        o.reference,
        o.createdAt.slice(0, 10),
        getSaleTypeLabel(o.saleType || 'detail', lang),
        getChannelLabel(o.channel, lang),
        o.customerName,
        o.customerPhone,
        o.city,
        o.district,
        getOrderStatusMeta(o.status, lang).label,
        getPaymentMethodLabel(o.paymentMethod, lang),
        getOrderTotal(o),
        getOrderGrossMargin(o, state.products),
        getOrderRemaining(o),
      ]),
    );
    onNotify(pick('Ventes exportées en CSV.', 'Navoaka ho rakitra CSV ny varotra.'));
  };

  const escapeHtml = (raw: string) =>
    raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const buildStandaloneReceiptHtml = (order: Order): string => {
    const subtotal = getOrderSubtotal(order);
    const total = getOrderTotal(order);
    const remaining = getOrderRemaining(order);
    const rows = order.items
      .map(
        (item) =>
          `<tr>
            <td><strong>${escapeHtml(item.name)}</strong><br/><small>${escapeHtml(item.variant || item.sku)}</small></td>
            <td style="text-align:center">${item.qty}</td>
            <td style="text-align:right">${escapeHtml(formatAr(item.unitPriceAr))}</td>
            <td style="text-align:right"><strong>${escapeHtml(formatAr(item.qty * item.unitPriceAr))}</strong></td>
          </tr>`,
      )
      .join('');

    return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(pick('Reçu', 'Tapakila'))} ${escapeHtml(order.reference)} - ${escapeHtml(state.settings.shopName)}</title>
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:20px;background:#f8fafc;color:#0f172a}
    .sheet{max-width:540px;margin:0 auto;background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:22px}
    .head{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid #e2e8f0;padding-bottom:14px;margin-bottom:14px}
    .muted{color:#64748b;font-size:12px}
    h1{margin:0;font-size:18px}
    table{width:100%;border-collapse:collapse;margin:14px 0;font-size:13px}
    th,td{padding:8px 4px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}
    th{font-size:11px;text-transform:uppercase;color:#475569}
    .totals{border-top:2px solid #0f172a;padding-top:10px;font-size:13px}
    .row{display:flex;justify-content:space-between;margin:4px 0}
    .grand{font-size:16px;font-weight:700;margin-top:8px}
    .btn{margin-top:16px;padding:10px 14px;background:#0F4C3A;color:#fff;border:none;border-radius:8px;font-weight:600;cursor:pointer}
    @media print{body{background:#fff;padding:0}.sheet{border:none;max-width:none;padding:0}.no-print{display:none}}
  </style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <h1>${escapeHtml(state.settings.shopName)}</h1>
        <div class="muted">${escapeHtml(state.settings.city)} · ${escapeHtml(state.settings.phone)}</div>
        ${state.settings.mvolaNumber ? `<div class="muted">MVola : ${escapeHtml(state.settings.mvolaNumber)}</div>` : ''}
      </div>
      <div style="text-align:right">
        <div style="font-family:monospace;font-weight:700">${escapeHtml(order.reference)}</div>
        <div class="muted">${escapeHtml(formatDateTime(order.createdAt))}</div>
        <div class="muted">${escapeHtml(getSaleTypeLabel(order.saleType || 'detail', lang))} · ${escapeHtml(getChannelLabel(order.channel, lang))}</div>
      </div>
    </div>
    <div style="font-size:13px;margin-bottom:10px">
      <strong>${escapeHtml(pick('Client :', 'Mpanjifa :'))}</strong> ${escapeHtml(order.customerName)} (${escapeHtml(order.customerPhone)})<br/>
      <strong>${escapeHtml(pick('Adresse :', 'Adiresy :'))}</strong> ${escapeHtml(order.district)}, ${escapeHtml(order.city)}${order.addressNote ? ` — ${escapeHtml(order.addressNote)}` : ''}<br/>
      <strong>${escapeHtml(pick('Remise / Livraison :', 'Fomba fanolorana :'))}</strong> ${escapeHtml(getDeliveryModeLabel(order.deliveryMode, lang))}${order.courierName ? ` · ${escapeHtml(order.courierName)}` : ''}
    </div>
    <table>
      <thead><tr><th>${escapeHtml(pick('Article', 'Vokatra'))}</th><th style="text-align:center">${escapeHtml(pick('Qté', 'Isa'))}</th><th style="text-align:right">${escapeHtml(pick('P.U.', 'Vidiny'))}</th><th style="text-align:right">${escapeHtml(pick('Total', 'Fitambarany'))}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="totals">
      <div class="row"><span>${escapeHtml(pick('Sous-total articles', 'Fitambaran’ny vokatra'))}</span><span>${escapeHtml(formatAr(subtotal))}</span></div>
      ${order.discountAr > 0 ? `<div class="row"><span>${escapeHtml(pick('Remise', 'Fihenam-bidy'))}</span><span>-${escapeHtml(formatAr(order.discountAr))}</span></div>` : ''}
      <div class="row"><span>${escapeHtml(pick('Livraison', 'Faterina'))}</span><span>${escapeHtml(formatAr(order.deliveryFeeAr))}</span></div>
      <div class="row grand"><span>${escapeHtml(pick('TOTAL NET', 'FITAMBARANY'))}</span><span>${escapeHtml(formatAr(total))}</span></div>
      <div class="row"><span>${escapeHtml(pick('Payé', 'Efa voaloa'))} (${escapeHtml(getPaymentMethodLabel(order.paymentMethod, lang))}${order.paymentReference ? ` · ${escapeHtml(order.paymentReference)}` : ''})</span><span>${escapeHtml(formatAr(order.amountPaidAr))}</span></div>
      <div class="row"><strong>${escapeHtml(pick('Reste à payer', 'Sisa aloa'))}</strong><strong>${escapeHtml(formatAr(remaining))}</strong></div>
    </div>
    <p class="muted" style="text-align:center;margin-top:18px">${escapeHtml(pick('Merci pour votre confiance', 'Misaotra tamin’ny fitokisanao'))} — ${escapeHtml(state.settings.shopName)}</p>
    <button class="btn no-print" onclick="window.print()">${escapeHtml(pick('Imprimer / Enregistrer en PDF', 'Atonta / Tehirizo ho PDF'))}</button>
  </div>
</body>
</html>`;
  };

  const handleOpenReceipt = (order: Order) => {
    setReceiptOrder(order);
    window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // Fallback preview modal stays visible with download/share actions
      }
    }, 180);
  };

  const handleDownloadReceiptHtml = (order: Order) => {
    try {
      const html = buildStandaloneReceiptHtml(order);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `recu-${order.reference.toLowerCase()}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify(
        pick(
          `Reçu ${order.reference} téléchargé (ouvrable dans Chrome pour imprimer/PDF).`,
          `Voa-download ny tapakila ${order.reference} (azo sokafana amin’ny Chrome ho PDF).`,
        ),
      );
    } catch {
      onNotify(pick('Impossible de télécharger le reçu.', 'Tsy azo natao download ny tapakila.'));
    }
  };

  const handleShareReceipt = async (order: Order) => {
    const text = buildCustomerMessage(order, state.settings);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${pick('Reçu', 'Tapakila')} ${order.reference} - ${state.settings.shopName}`,
          text,
        });
        return;
      } catch {
        // Cancelled or unsupported in context — fall back to clipboard
      }
    }
    await handleCopy(
      text,
      `receipt-${order.id}`,
      pick('Reçu texte copié dans le presse-papiers.', 'Nadika ny lahatsoratra tapakila.'),
    );
  };

  return (
    <div className="space-y-6">
      <div className={receiptOrder ? 'space-y-5 sm:space-y-6 no-print' : 'space-y-5 sm:space-y-6'}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {pick('Commandes & ventes directes', 'Baiko & varotra mivantana')}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {pick(
                'Ventes directes (détail ou gros) et réseaux sociaux, avec édition complète, acomptes et marges.',
                'Varotra mivantana (tsinjarany na am-bongadiny) sy tambajotra sosialy, miaraka amin’ny fanovana, ampaham-bola ary tombombarotra.',
              )}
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
              {pick('Nouvelle vente', 'Varotra vaovao')}
            </button>
          </div>
        </div>

        {/* Period Summary KPIs with Formula InfoTooltips */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="flex items-center justify-between gap-1">
              <p className="text-slate-500">{pick('Ventes filtrées', 'Varotra voasivana')}</p>
              <KpiInfoTip
                title={pick('Ventes filtrées', 'Varotra voasivana')}
                formula={pick(
                  'Nombre de commandes non annulées correspondant aux filtres actifs (statut, canal, type, période)',
                  'Isan’ny baiko tsy nofoanana mifanaraka amin’ny sivana rehetra (toetra, fantsona, karazana, fotoana)',
                )}
              />
            </div>
            <p className="mt-1 font-mono text-sm sm:text-base font-bold text-slate-900 tabular-nums">
              {filteredTotals.count}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="flex items-center justify-between gap-1">
              <p className="text-slate-500">{pick('CA période', 'Vola miditra (CA)')}</p>
              <KpiInfoTip
                title={pick('Chiffre d’affaires filtré', 'Vola miditra voasivana')}
                formula={pick(
                  'Σ [(Qté × Prix unitaire) − Remise + Livraison] sur les commandes non annulées affichées',
                  'Σ [(Isa × Vidiny tsirairay) − Fihenam-bidy + Faterina] amin’ny baiko tsy nofoanana rehetra miseho',
                )}
              />
            </div>
            <p className="mt-1 font-mono text-sm sm:text-base font-bold text-slate-900 tabular-nums">
              {formatAr(filteredTotals.revenue)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="flex items-center justify-between gap-1">
              <p className="text-slate-500">{pick('Marge brute', 'Tombony madiodio')}</p>
              <KpiInfoTip
                title={pick('Marge brute filtrée', 'Tombony amin’ny varotra')}
                formula={pick(
                  'Σ [(Qté × Prix vente) − Remise − (Qté × Coût de revient)] sur les ventes filtrées',
                  'Σ [(Isa × Vidiny) − Fihenam-bidy − (Isa × Mason-karena)] amin’ny varotra miseho',
                )}
              />
            </div>
            <p className="mt-1 font-mono text-sm sm:text-base font-bold text-emerald-700 tabular-nums">
              {formatAr(filteredTotals.margin)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="flex items-center justify-between gap-1">
              <p className="text-slate-500">{pick('Solde à encaisser', 'Sisa mbola ho raisina')}</p>
              <KpiInfoTip
                title={pick('Solde à encaisser', 'Sisa tsy mbola voaloa')}
                formula={pick(
                  'Σ [Total commande − Montant déjà encaissé] sur les commandes filtrées non annulées',
                  'Σ [Fitambaran’ny baiko − Vola efa voaloa] amin’ny baiko miseho tsy nofoanana',
                )}
              />
            </div>
            <p className="mt-1 font-mono text-sm sm:text-base font-bold text-amber-700 tabular-nums">
              {formatAr(filteredTotals.remaining)}
            </p>
          </div>
        </div>

        {/* Filters toolbar */}
        <div className="space-y-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {statusFilters.map((f) => (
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
            <div className="relative w-full sm:flex-1 sm:min-w-[180px] sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={pick(
                  'Client, tél, quartier, livreur...',
                  'Mpanjifa, finday, toerana, mpanatitra...',
                )}
                className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full focus:outline-none focus:border-[#0F4C3A]"
              />
            </div>
            <PeriodFilter value={period} onChange={setPeriod} />
            <select
              value={saleTypeFilter}
              onChange={(e) => setSaleTypeFilter(e.target.value as SaleType | 'tous')}
              className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg"
            >
              <option value="tous">{pick('Détail & Gros', 'Tsinjarany & Am-bongadiny')}</option>
              <option value="detail">{pick('Détail uniquement', 'Tsinjarany ihany')}</option>
              <option value="gros">{pick('Gros uniquement', 'Am-bongadiny ihany')}</option>
            </select>
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as SocialChannel | 'tous')}
              className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg"
            >
              <option value="tous">{pick('Tous les canaux', 'Fantsona rehetra')}</option>
              {(Object.keys(CHANNEL_LABELS) as SocialChannel[]).map((ch) => (
                <option key={ch} value={ch}>
                  {getChannelLabel(ch, lang)}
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
              {pick('Solde dû uniquement', 'Tsy mbola voaloa ihany')}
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
                      {pick('Référence', 'Laharana')}
                      {sortBy === 'date' &&
                        (sortDir === 'desc' ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
                    </button>
                  </th>
                  <th className="py-3 px-4">{pick('Client & téléphone', 'Mpanjifa & finday')}</th>
                  <th className="py-3 px-4">{pick('Canal / Type', 'Fantsona / Karazana')}</th>
                  <th className="py-3 px-4">{pick('Destination', 'Toerana')}</th>
                  <th className="py-3 px-4">{pick('Paiement / Statut', 'Fandoavana / Toetra')}</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('total')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      {pick('Total / Reste', 'Fitambarany / Sisa')}
                      {sortBy === 'total' &&
                        (sortDir === 'desc' ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">{pick('Action', 'Hetsika')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredOrders.map((order) => {
                  const statusMeta = getOrderStatusMeta(order.status, lang);
                  const payMeta = getPaymentStatusMeta(order.paymentStatus, lang);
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
                        <p>{getChannelLabel(order.channel, lang)}</p>
                        <p className="font-medium text-[#0F4C3A]">
                          {getSaleTypeLabel(order.saleType || 'detail', lang)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <p>
                          {order.district}, {order.city}
                        </p>
                        <p className="text-slate-400">
                          {order.courierName || pick('Boutique', 'Fivarotana')}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <p className={statusMeta.colorClass}>{statusMeta.label}</p>
                        <p className={payMeta.colorClass}>
                          {getPaymentMethodLabel(order.paymentMethod, lang)} · {payMeta.label}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono whitespace-nowrap tabular-nums">
                        <p className="font-medium text-slate-900">{formatAr(getOrderTotal(order))}</p>
                        {remaining > 0 && (
                          <p className="text-[11px] text-amber-700">
                            {pick('Reste', 'Sisa')} {formatAr(remaining)}
                          </p>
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
                          {t('action_edit')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                      {pick('Aucune vente ne correspond à vos filtres.', 'Tsy misy varotra mifanaraka amin’ny sivana.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Order detail drawer */}
      {selectedOrder && (
        <div
          className={`fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]${
            receiptOrder ? ' no-print' : ''
          }`}
        >
          <div className="w-full sm:max-w-lg bg-white h-[100dvh] border-l border-slate-200 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 no-print">
              <div>
                <p className="text-xs font-mono text-slate-500 tabular-nums">
                  {selectedOrder.reference} · {getSaleTypeLabel(selectedOrder.saleType || 'detail', lang)} ·{' '}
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
                  {t('action_edit')}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectOrder(null)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label={t('action_close')}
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
                  <span className="text-xs font-medium text-slate-600">
                    {pick('Statut commande', 'Toetry ny baiko')}
                  </span>
                  <select
                    value={selectedOrder.status}
                    onChange={(e) => {
                      onUpdateOrder({ ...selectedOrder, status: e.target.value as OrderStatus });
                      onNotify(pick('Statut mis à jour.', 'Voaova ny toetry ny baiko.'));
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {getOrderStatusMeta(st, lang).label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-600">
                    {pick('Livreur assigné', 'Mpanatitra voatondro')}
                  </span>
                  <select
                    value={selectedOrder.courierId || ''}
                    onChange={(e) => {
                      const cr = state.couriers.find((c) => c.id === e.target.value);
                      onUpdateOrder({
                        ...selectedOrder,
                        courierId: cr?.id,
                        courierName: cr?.name || '',
                      });
                      onNotify(pick('Livreur mis à jour.', 'Voaova ny mpanatitra.'));
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="">{pick('Boutique / non assigné', 'Fivarotana / tsy voatondro')}</option>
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
                  <span className="text-slate-500">{pick('Téléphone', 'Finday')}</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {selectedOrder.customerPhone}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">{pick('Canal / Type', 'Fantsona / Karazana')}</span>
                  <span className="text-slate-900">
                    {getChannelLabel(selectedOrder.channel, lang)} ·{' '}
                    {getSaleTypeLabel(selectedOrder.saleType || 'detail', lang)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">{pick('Adresse', 'Adiresy')}</span>
                  <span className="text-slate-900 text-right">
                    {selectedOrder.district}, {selectedOrder.city}
                  </span>
                </div>
                {selectedOrder.addressNote && (
                  <p className="text-xs text-slate-500 pt-1">{selectedOrder.addressNote}</p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-700">
                  {pick('Articles vendus', 'Vokatra lafo')}
                </h3>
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
                    <span>{pick('Sous-total', 'Fitambaran’ny vokatra')}</span>
                    <span className="font-mono tabular-nums">
                      {formatAr(getOrderSubtotal(selectedOrder))}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{pick('Livraison', 'Faterina')}</span>
                    <span className="font-mono tabular-nums">
                      {formatAr(selectedOrder.deliveryFeeAr)}
                    </span>
                  </div>
                  {selectedOrder.discountAr > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{pick('Remise', 'Fihenam-bidy')}</span>
                      <span className="font-mono tabular-nums">
                        -{formatAr(selectedOrder.discountAr)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-slate-900 pt-1">
                    <span>{pick('Total', 'Fitambarany')}</span>
                    <span className="font-mono tabular-nums">
                      {formatAr(getOrderTotal(selectedOrder))}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>{pick('Marge brute estimée', 'Tombony tombanana')}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      +{formatAr(getOrderGrossMargin(selectedOrder, state.products))}
                    </span>
                  </div>
                  {getOrderRemaining(selectedOrder) > 0 && (
                    <div className="flex justify-between text-sm font-semibold text-amber-700">
                      <span>{pick('Reste à payer', 'Sisa aloa')}</span>
                      <span className="font-mono tabular-nums">
                        {formatAr(getOrderRemaining(selectedOrder))}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Balance payment settlement ("Payer le solde") */}
              {selectedOrder.status !== 'annulee' &&
                getOrderRemaining(selectedOrder) > 0 &&
                onSettleOrderPayment && (
                  <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 space-y-3 no-print">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                        <Banknote className="w-4 h-4 text-amber-700" />
                        {pick('Encaisser le solde', 'Handray ny sisa')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSettleAmount(getOrderRemaining(selectedOrder))}
                        className="text-[11px] font-medium text-amber-800 hover:underline"
                      >
                        {pick('Tout solder', 'Aloavy daholo')} ({formatAr(getOrderRemaining(selectedOrder))})
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-slate-700">
                          {pick('Montant (Ar)', 'Vola (Ar)')}
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={getOrderRemaining(selectedOrder)}
                          value={settleAmount}
                          onChange={(e) => setSettleAmount(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-amber-200 rounded-lg tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-slate-700">
                          {pick('Moyen', 'Fomba')}
                        </span>
                        <select
                          value={settleWallet}
                          onChange={(e) => setSettleWallet(e.target.value as PaymentMethod)}
                          className="w-full px-2.5 py-2 text-xs bg-white border border-amber-200 rounded-lg"
                        >
                          {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                            <option key={pm} value={pm}>
                              {getPaymentMethodLabel(pm, lang)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={settleRef}
                        onChange={(e) => setSettleRef(e.target.value)}
                        placeholder={pick('Réf. MVola / reçu (optionnel)', 'Laharana MVola / tapakila')}
                        className="flex-1 min-w-0 px-2.5 py-2 text-xs font-mono bg-white border border-amber-200 rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={settleAmount <= 0}
                        onClick={() => {
                          const capped = Math.min(getOrderRemaining(selectedOrder), Math.max(1, Number(settleAmount) || 0));
                          onSettleOrderPayment(selectedOrder.id, capped, settleWallet, settleRef.trim());
                          setSettleRef('');
                          onNotify(
                            pick(
                              `Paiement de ${formatAr(capped)} encaissé pour ${selectedOrder.reference}.`,
                              `Voaangona ny vola ${formatAr(capped)} ho an’ny ${selectedOrder.reference}.`,
                            ),
                          );
                        }}
                        className="px-4 py-2 bg-[#0F4C3A] text-white text-xs font-semibold rounded-lg hover:bg-[#0B3A2C] disabled:opacity-50 whitespace-nowrap"
                      >
                        {pick('Encaisser', 'Raiso')}
                      </button>
                    </div>
                  </div>
                )}

              {/* One-click restore for cancelled orders */}
              {selectedOrder.status === 'annulee' && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 no-print">
                  <div className="text-xs text-slate-600">
                    <p className="font-semibold text-slate-900">
                      {pick('Commande annulée', 'Baiko nofoanana')}
                    </p>
                    <p className="mt-0.5">
                      {pick(
                        'Restaurez-la pour reprendre le suivi et déduire à nouveau le stock.',
                        'Avereno mba hanohizana ny fanaraha-maso sy hanalana ny tahiry.',
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const restored: Order = { ...selectedOrder, status: 'nouvelle' };
                      onUpdateOrder(restored);
                      onSelectOrder(restored);
                      onNotify(
                        pick(
                          `Commande ${selectedOrder.reference} restaurée.`,
                          `Naverina ny baiko ${selectedOrder.reference}.`,
                        ),
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {pick('Restaurer', 'Avereno')}
                  </button>
                </div>
              )}

              <div className="border-t border-slate-100 pt-5 space-y-2.5 no-print">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      buildCustomerMessage(selectedOrder, state.settings),
                      'cust',
                      pick(
                        'Message client copié pour WhatsApp / Messenger.',
                        'Nadika ny hafatra ho an’ny mpanjifa (WhatsApp / Messenger).',
                      ),
                    )
                  }
                  className="w-full py-2.5 px-4 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] flex items-center justify-center gap-2"
                >
                  {copiedId === 'cust' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {pick('Copier confirmation client', 'Adika ny fanamarinana mpanjifa')}
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        buildCourierMessage(selectedOrder, lang),
                        'cour',
                        pick('Fiche livreur copiée.', 'Nadika ny taratasin’ny mpanatitra.'),
                      )
                    }
                    className="py-2 px-3 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50 flex items-center justify-center gap-1.5"
                  >
                    {copiedId === 'cour' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {pick('Fiche livreur', 'Taratasin’ny mpanatitra')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenReceipt(selectedOrder)}
                    className="py-2 px-3 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50 flex items-center justify-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {pick('Imprimer reçu', 'Atonta ny tapakila')}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteOrder(selectedOrder.id);
                    onSelectOrder(null);
                    onNotify(pick('Commande supprimée.', 'Voafafa ny baiko.'));
                  }}
                  className="w-full py-2 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {pick('Supprimer cette vente', 'Fafao ity varotra ity')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Receipt Preview Modal */}
      {receiptOrder && (
        <div
          id="biznaka-receipt-modal-backdrop"
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-[1px] overflow-y-auto"
        >
          <div
            id="biznaka-receipt-sheet"
            className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden my-auto"
          >
            {/* Controls bar (hidden on print) */}
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print">
              <span className="text-xs font-semibold text-slate-800">
                {pick('Aperçu du reçu', 'Topi-maso ny tapakila')} ·{' '}
                <span className="font-mono">{receiptOrder.reference}</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      window.print();
                    } catch {
                      onNotify(
                        pick(
                          'Utilisez « Télécharger (.html) » sur cet appareil.',
                          'Ampiasao ny bokotra « HTML » amin’ity fitaovana ity.',
                        ),
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {pick('Imprimer / PDF', 'Atonta / PDF')}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadReceiptHtml(receiptOrder)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  HTML
                </button>
                <button
                  type="button"
                  onClick={() => handleShareReceipt(receiptOrder)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {pick('Partager', 'Zarao')}
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptOrder(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label={t('action_close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Clean Printable Body */}
            <div className="p-5 sm:p-6 space-y-4 bg-white text-slate-900 text-xs">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="space-y-1">
                  <BiznakaLogo size="sm" />
                  <p className="font-semibold text-sm text-slate-900 pt-1">
                    {state.settings.shopName}
                  </p>
                  <p className="text-slate-600">
                    {state.settings.city} · {state.settings.phone}
                  </p>
                  {state.settings.mvolaNumber && (
                    <p className="text-slate-500 font-mono">MVola : {state.settings.mvolaNumber}</p>
                  )}
                </div>
                <div className="text-right space-y-0.5">
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {receiptOrder.reference}
                  </p>
                  <p className="text-slate-500">{formatDateTime(receiptOrder.createdAt)}</p>
                  <p className="text-slate-600">
                    {getSaleTypeLabel(receiptOrder.saleType || 'detail', lang)} ·{' '}
                    {getChannelLabel(receiptOrder.channel, lang)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50/60 p-3 rounded-lg border border-slate-200">
                <div>
                  <p className="text-[11px] text-slate-500">{pick('Client', 'Mpanjifa')}</p>
                  <p className="font-semibold text-slate-900">{receiptOrder.customerName}</p>
                  <p className="font-mono text-slate-600">{receiptOrder.customerPhone}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">
                    {pick('Livraison / Remise', 'Fomba fanolorana')}
                  </p>
                  <p className="font-medium text-slate-900">
                    {getDeliveryModeLabel(receiptOrder.deliveryMode, lang)}
                    {receiptOrder.courierName ? ` (${receiptOrder.courierName})` : ''}
                  </p>
                  <p className="text-slate-600">
                    {receiptOrder.district}, {receiptOrder.city}
                  </p>
                </div>
              </div>

              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 pr-2">{pick('Article', 'Vokatra')}</th>
                    <th className="py-2 px-2 text-center">{pick('Qté', 'Isa')}</th>
                    <th className="py-2 px-2 text-right">{pick('P.U.', 'Vidiny')}</th>
                    <th className="py-2 pl-2 text-right">{pick('Total', 'Fitambarany')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receiptOrder.items.map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td className="py-2 pr-2">
                        <p className="font-medium text-slate-900">{item.name}</p>
                        <p className="text-[11px] text-slate-500">{item.variant || item.sku}</p>
                      </td>
                      <td className="py-2 px-2 text-center font-mono tabular-nums">{item.qty}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatAr(item.unitPriceAr)}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono font-semibold tabular-nums">
                        {formatAr(item.qty * item.unitPriceAr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t-2 border-slate-200 pt-3 space-y-1.5 tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>{pick('Sous-total', 'Fitambaran’ny vokatra')}</span>
                  <span className="font-mono">{formatAr(getOrderSubtotal(receiptOrder))}</span>
                </div>
                {receiptOrder.discountAr > 0 && (
                  <div className="flex justify-between text-rose-700">
                    <span>{pick('Remise', 'Fihenam-bidy')}</span>
                    <span className="font-mono">-{formatAr(receiptOrder.discountAr)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{pick('Frais de livraison', 'Saran’ny faterina')}</span>
                  <span className="font-mono">{formatAr(receiptOrder.deliveryFeeAr)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                  <span>{pick('TOTAL NET', 'FITAMBARANY')}</span>
                  <span className="font-mono">{formatAr(getOrderTotal(receiptOrder))}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>
                    {pick('Payé', 'Efa voaloa')} ({getPaymentMethodLabel(receiptOrder.paymentMethod, lang)}
                    {receiptOrder.paymentReference ? ` · ${receiptOrder.paymentReference}` : ''})
                  </span>
                  <span className="font-mono">{formatAr(receiptOrder.amountPaidAr)}</span>
                </div>
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>{pick('Reste à payer', 'Sisa aloa')}</span>
                  <span className="font-mono">{formatAr(getOrderRemaining(receiptOrder))}</span>
                </div>
              </div>

              <p className="text-center text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                {pick('Merci pour votre confiance', 'Misaotra tamin’ny fitokisanao')} — {state.settings.shopName}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Order modal */}
      {newOrderOpen && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]${
            receiptOrder ? ' no-print' : ''
          }`}
        >
          <form
            onSubmit={handleSaveOrder}
            className="w-full max-w-2xl max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                {editingOrder
                  ? `${pick('Modifier', 'Hanova')} ${editingOrder.reference}`
                  : pick('Nouvelle vente (directe ou réseau social)', 'Varotra vaovao (mivantana na tambajotra sosialy)')}
              </h2>
              <button
                type="button"
                onClick={() => {
                  onSetNewOrderOpen(false);
                  setEditingOrder(null);
                }}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"
                aria-label={t('action_close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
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
                  {pick('Vente au détail', 'Varotra tsinjarany')}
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
                  {pick('Vente en gros (tarif pro)', 'Varotra am-bongadiny')}
                </button>
              </div>

              {/* Linked existing customer picker + inline quick-create */}
              <div className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Client existant (optionnel)', 'Mpanjifa efa misy (safidy)')}
                  </span>
                  {onAddCustomer && (
                    <button
                      type="button"
                      onClick={() => setQuickCustOpen((v) => !v)}
                      className="text-xs font-medium text-[#0F4C3A] hover:underline"
                    >
                      {quickCustOpen
                        ? pick('Fermer création rapide', 'Hidio')
                        : pick('+ Nouveau client', '+ Mpanjifa vaovao')}
                    </button>
                  )}
                </div>
                {!quickCustOpen ? (
                  <select
                    value=""
                    onChange={(e) => {
                      const found = state.customers.find((c) => c.id === e.target.value);
                      if (!found) return;
                      setCustomerName(found.name);
                      setCustomerPhone(found.phone);
                      setCity(found.city || 'Antananarivo');
                      setDistrict(found.district || '');
                      setChannel(found.preferredChannel || 'direct');
                      onNotify(
                        pick(
                          `Client « ${found.name} » sélectionné.`,
                          `Voafidy ny mpanjifa « ${found.name} ».`,
                        ),
                      );
                    }}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="">
                      {pick(
                        `Choisir dans le répertoire (${state.customers.length} clients)...`,
                        `Hisafidy amin’ny lisitra (${state.customers.length} mpanjifa)...`,
                      )}
                    </option>
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.phone} ({c.district || c.city})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <input
                      type="text"
                      value={qcName}
                      onChange={(e) => setQcName(e.target.value)}
                      placeholder={pick('Nom complet *', 'Anarana feno *')}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={qcPhone}
                      onChange={(e) => setQcPhone(e.target.value)}
                      placeholder={pick('Téléphone *', 'Finday *')}
                      className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={qcDistrict}
                      onChange={(e) => setQcDistrict(e.target.value)}
                      placeholder={pick('Quartier', 'Fokontany')}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={qcCity}
                        onChange={(e) => setQcCity(e.target.value)}
                        placeholder={pick('Ville', 'Tanàna')}
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!qcName.trim() || !qcPhone.trim() || !onAddCustomer) return;
                          const created: Customer = {
                            id: `c-${Date.now()}`,
                            name: qcName.trim(),
                            phone: qcPhone.trim(),
                            socialHandle: '',
                            preferredChannel: channel,
                            city: qcCity.trim() || 'Antananarivo',
                            district: qcDistrict.trim() || 'Centre',
                            note: '',
                            createdAt: new Date().toISOString(),
                          };
                          onAddCustomer(created);
                          setCustomerName(created.name);
                          setCustomerPhone(created.phone);
                          setCity(created.city);
                          setDistrict(created.district);
                          setQcName('');
                          setQcPhone('');
                          setQcDistrict('');
                          setQuickCustOpen(false);
                          onNotify(
                            pick(
                              `Client « ${created.name} » créé et sélectionné.`,
                              `Voasoratra sy voafidy ny mpanjifa « ${created.name} ».`,
                            ),
                          );
                        }}
                        className="px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg whitespace-nowrap"
                      >
                        {pick('Créer', 'Forony')}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Nom du client *', 'Anaran’ny mpanjifa *')}
                  </span>
                  <input
                    required
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={pick('Ex. Client boutique / Fanja Rakotobe', 'Oh. Mpanjifa mivantana / Fanja')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Téléphone *', 'Finday *')}
                  </span>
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
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Canal de vente', 'Fantsona fivarotana')}
                  </span>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as SocialChannel)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(CHANNEL_LABELS) as SocialChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {getChannelLabel(ch, lang)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Date de vente', 'Datin’ny varotra')}
                  </span>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Mode de remise', 'Fomba fanolorana')}
                  </span>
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
                        {getDeliveryModeLabel(dm, lang)}
                      </option>
                    ))}
                  </select>
                </label>
                {deliveryMode !== 'retrait_boutique' ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">
                      {pick('Zone tarifaire', 'Faritra & sarany')}
                    </span>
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
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Quartier', 'Fokontany')}
                  </span>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Ville', 'Tanàna')}
                  </span>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                {deliveryMode !== 'retrait_boutique' && (
                  <>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-700">
                          {pick('Livreur', 'Mpanatitra')}
                        </span>
                        {onAddCourier && (
                          <button
                            type="button"
                            onClick={() => setQuickCourierOpen((v) => !v)}
                            className="text-[11px] font-medium text-[#0F4C3A] hover:underline"
                          >
                            {quickCourierOpen
                              ? t('action_close')
                              : pick('+ Nouveau livreur', '+ Mpanatitra vaovao')}
                          </button>
                        )}
                      </div>
                      <select
                        value={courierId}
                        onChange={(e) => setCourierId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      >
                        <option value="">{pick('À assigner', 'Mbola hotondroina')}</option>
                        {state.couriers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({getDeliveryModeLabel(c.type, lang)})
                          </option>
                        ))}
                      </select>
                      {quickCourierOpen && onAddCourier && (
                        <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                          <input
                            type="text"
                            value={qcrName}
                            onChange={(e) => setQcrName(e.target.value)}
                            placeholder={pick('Nom livreur / coopérative *', 'Anaran’ny mpanatitra *')}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={qcrPhone}
                              onChange={(e) => setQcrPhone(e.target.value)}
                              placeholder={pick('Tél.', 'Finday')}
                              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                            />
                            <input
                              type="number"
                              min={0}
                              value={qcrFee}
                              onChange={(e) => setQcrFee(Math.max(0, Number(e.target.value) || 0))}
                              placeholder={pick('Frais', 'Sarany')}
                              className="w-20 px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!qcrName.trim()) return;
                                const created: Courier = {
                                  id: `cr-${Date.now()}`,
                                  name: qcrName.trim(),
                                  phone: qcrPhone.trim(),
                                  type: deliveryMode,
                                  zoneLabel: district || city || 'Tana',
                                  defaultFeeAr: qcrFee,
                                  active: true,
                                  note: '',
                                };
                                onAddCourier(created);
                                setCourierId(created.id);
                                setCustomDeliveryFee(created.defaultFeeAr);
                                setQcrName('');
                                setQcrPhone('');
                                setQuickCourierOpen(false);
                                onNotify(
                                  pick(
                                    `Livreur « ${created.name} » ajouté.`,
                                    `Tafiditra ny mpanatitra « ${created.name} ».`,
                                  ),
                                );
                              }}
                              className="px-2.5 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg"
                            >
                              {pick('Créer', 'Forony')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">
                        {pick('Frais livraison (Ar)', 'Saran’ny faterina (Ar)')}
                      </span>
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
                <span className="text-xs font-medium text-slate-700">
                  {pick('Repère d’adresse', 'Famantarana ny toerana')}
                </span>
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
                    {pick('Articles', 'Vokatra')} (
                    {saleType === 'gros'
                      ? pick('prix gros suggéré modifiable', 'vidiny am-bongadiny azo ovaina')
                      : pick('prix détail modifiable', 'vidiny tsinjarany azo ovaina')}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={handleAddItemRow}
                    className="text-xs font-medium text-[#0F4C3A] hover:underline"
                  >
                    {pick('+ Ajouter un article', '+ Hanampy vokatra')}
                  </button>
                </div>
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center p-2 sm:p-0 rounded-lg sm:rounded-none bg-slate-50/70 sm:bg-transparent border border-slate-100 sm:border-0"
                  >
                    <select
                      value={item.productId}
                      onChange={(e) => {
                        const prod = state.products.find((p) => p.id === e.target.value);
                        if (!prod) return;
                        const next = [...items];
                        next[idx] = {
                          productId: prod.id,
                          name: prod.name,
                          itemType: prod.itemType || 'bien',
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
                      className="col-span-12 sm:col-span-5 px-2.5 py-2 text-xs border border-slate-200 rounded-lg min-w-0"
                    >
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.itemType === 'service' ? `[${pick('Service', 'Serivisy')}] ${p.name}` : p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      title={pick('Quantité', 'Isa')}
                      aria-label={pick('Quantité', 'Isa')}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...item, qty: Math.max(1, Number(e.target.value) || 1) };
                        setItems(next);
                      }}
                      className="col-span-3 sm:col-span-2 px-2 py-2 text-xs font-mono text-center border border-slate-200 rounded-lg tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.unitPriceAr}
                      title={pick('Prix unitaire (Ar)', 'Vidiny tsirairay (Ar)')}
                      aria-label={pick('Prix unitaire (Ar)', 'Vidiny tsirairay (Ar)')}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = {
                          ...item,
                          unitPriceAr: Math.max(0, Number(e.target.value) || 0),
                        };
                        setItems(next);
                      }}
                      className="col-span-7 sm:col-span-4 px-2 py-2 text-xs font-mono text-right border border-slate-200 rounded-lg tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      aria-label={t('action_delete')}
                      className="col-span-2 sm:col-span-1 p-1.5 text-slate-400 hover:text-rose-600 flex justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Paiement', 'Fandoavana')}
                  </span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                      <option key={pm} value={pm}>
                        {getPaymentMethodLabel(pm, lang)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Acompte / payé', 'Ampahany / voaloa')}
                  </span>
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
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Réf. paiement', 'Laharana fandoavana')}
                  </span>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Remise (Ar)', 'Fihenam-bidy (Ar)')}
                  </span>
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
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Échéance (si crédit)', 'Fepotoana (raha trosa)')}
                  </span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Note interne', 'Fanamarihana anatiny')}
                  </span>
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
                {pick('Total :', 'Fitambarany :')}{' '}
                <span className="font-mono text-base font-bold text-slate-900">
                  {formatAr(draftTotal)}
                </span>
                {draftFee > 0 && (
                  <span className="ml-2 text-slate-500">
                    ({pick('dont livr.', 'ao ny faterina')} {formatAr(draftFee)})
                  </span>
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
                  {t('action_cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
                >
                  {editingOrder ? t('action_save') : pick('Valider la vente', 'Raiketo ny varotra')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

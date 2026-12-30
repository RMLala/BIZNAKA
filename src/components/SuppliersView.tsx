import { useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BiznakaState,
  PeriodFilterValue,
  PurchaseItem,
  PurchaseOrder,
  PurchaseStatus,
  Supplier,
} from '../types/biznaka';
import {
  PURCHASE_STATUS_META,
  formatAr,
  formatForeign,
  getOriginLabel,
  getPurchaseLandedTotalAr,
  getPurchaseMerchandiseAr,
  getPurchaseStatusMeta,
  getPurchaseUnitLandedCostAr,
} from '../lib/format';
import { DEFAULT_PERIOD, matchesPeriod } from '../lib/period';
import { PeriodFilter } from './PeriodFilter';
import { useI18n } from '../lib/i18n';
import { KpiInfoTip } from './KpiInfoTip';

interface SuppliersViewProps {
  state: BiznakaState;
  initialTab?: 'achats' | 'fournisseurs';
  onAddSupplier: (s: Supplier) => void;
  onUpdateSupplier: (s: Supplier) => void;
  onDeleteSupplier: (id: string) => void;
  onAddPurchase: (po: PurchaseOrder) => void;
  onUpdatePurchase: (po: PurchaseOrder) => void;
  onReceivePurchase: (poId: string) => void;
  onDeletePurchase: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function SuppliersView({
  state,
  initialTab = 'achats',
  onAddSupplier,
  onUpdateSupplier,
  onDeleteSupplier,
  onAddPurchase,
  onUpdatePurchase,
  onReceivePurchase,
  onDeletePurchase,
  onNotify,
}: SuppliersViewProps) {
  const { t, lang, pick } = useI18n();
  const [tab, setTab] = useState<'achats' | 'fournisseurs'>(initialTab);
  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState<'tous' | 'madagascar' | 'chine' | 'autre_import'>('tous');
  const [statusFilter, setStatusFilter] = useState<PurchaseStatus | 'tous'>('tous');
  const [period, setPeriod] = useState<PeriodFilterValue>(DEFAULT_PERIOD);

  // Supplier modal
  const [supplierModal, setSupplierModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [sName, setSName] = useState('');
  const [sOrigin, setSOrigin] = useState<'madagascar' | 'chine' | 'autre_import'>('chine');
  const [sCity, setSCity] = useState('Guangzhou');
  const [sCountry, setSCountry] = useState('Chine');
  const [sContact, setSContact] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sHandle, setSHandle] = useState('');
  const [sCurrency, setSCurrency] = useState<'MGA' | 'CNY' | 'USD'>('CNY');
  const [sLeadTime, setSLeadTime] = useState(20);
  const [sNote, setSNote] = useState('');

  // Purchase Order modal (create + edit)
  const [poModal, setPoModal] = useState(false);
  const [editingPo, setEditingPo] = useState<PurchaseOrder | null>(null);
  const [poSupplierId, setPoSupplierId] = useState(state.suppliers[0]?.id || '');
  const [poCurrency, setPoCurrency] = useState<'MGA' | 'CNY' | 'USD'>('CNY');
  const [poRate, setPoRate] = useState(state.settings.defaultCnyRate || 640);
  const [poStatus, setPoStatus] = useState<PurchaseStatus>('commande');
  const [poOrderDate, setPoOrderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [poShipping, setPoShipping] = useState(250000);
  const [poCustoms, setPoCustoms] = useState(90000);
  const [poOther, setPoOther] = useState(0);
  const [poPaid, setPoPaid] = useState(0);
  const [poCargo, setPoCargo] = useState('MadaCargo Aérien');
  const [poTracking, setPoTracking] = useState('');
  const [poEta, setPoEta] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [poNote, setPoNote] = useState('');
  const physicalProducts = useMemo(
    () => state.products.filter((p) => p.itemType !== 'service'),
    [state.products],
  );
  const selectedPoSupplier = useMemo(
    () => state.suppliers.find((s) => s.id === poSupplierId),
    [state.suppliers, poSupplierId],
  );
  const isLocalPo = selectedPoSupplier?.origin === 'madagascar';

  const [poItems, setPoItems] = useState<PurchaseItem[]>(() => {
    const p = state.products.find((x) => x.itemType !== 'service') || state.products[0];
    return p ? [{ productId: p.id, name: p.name, qty: 10, unitCostForeign: 65 }] : [];
  });
  const [quickSupOpen, setQuickSupOpen] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [quickSupOrigin, setQuickSupOrigin] = useState<'madagascar' | 'chine' | 'autre_import'>('chine');

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.suppliers.filter((s) => {
      if (originFilter !== 'tous' && s.origin !== originFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.country.toLowerCase().includes(q) ||
        s.contactName.toLowerCase().includes(q)
      );
    });
  }, [state.suppliers, search, originFilter]);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.purchases]
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate))
      .filter((po) => {
        if (!matchesPeriod(po.orderDate, period)) return false;
        if (originFilter !== 'tous' && po.origin !== originFilter) return false;
        if (statusFilter !== 'tous' && po.status !== statusFilter) return false;
        if (!q) return true;
        return (
          po.reference.toLowerCase().includes(q) ||
          po.supplierName.toLowerCase().includes(q) ||
          po.cargoName.toLowerCase().includes(q) ||
          po.trackingCode.toLowerCase().includes(q)
        );
      });
  }, [state.purchases, period, search, originFilter, statusFilter]);

  const stats = useMemo(() => {
    const scoped = state.purchases.filter((p) => matchesPeriod(p.orderDate, period));
    const inTransit = scoped.filter(
      (p) => p.status === 'commande' || p.status === 'en_transit' || p.status === 'dedouanement',
    );
    const totalInTransitAr = inTransit.reduce((s, p) => s + getPurchaseLandedTotalAr(p), 0);
    const chinaSuppliers = state.suppliers.filter((s) => s.origin === 'chine').length;
    const localSuppliers = state.suppliers.filter((s) => s.origin === 'madagascar').length;
    const unpaidSuppliers = scoped
      .filter((p) => p.status !== 'annule')
      .reduce((s, p) => s + Math.max(0, getPurchaseLandedTotalAr(p) - p.amountPaidAr), 0);
    return {
      inTransitCount: inTransit.length,
      totalInTransitAr,
      chinaSuppliers,
      localSuppliers,
      unpaidSuppliers,
    };
  }, [state.purchases, state.suppliers, period]);

  const openNewSupplier = () => {
    setEditingSupplier(null);
    setSName('');
    setSOrigin('chine');
    setSCity('Guangzhou');
    setSCountry('Chine');
    setSContact('');
    setSPhone('');
    setSHandle('');
    setSCurrency('CNY');
    setSLeadTime(20);
    setSNote('');
    setSupplierModal(true);
  };

  const openEditSupplier = (s: Supplier) => {
    setEditingSupplier(s);
    setSName(s.name);
    setSOrigin(s.origin);
    setSCity(s.city);
    setSCountry(s.country);
    setSContact(s.contactName);
    setSPhone(s.phone);
    setSHandle(s.channelHandle);
    setSCurrency(s.currency);
    setSLeadTime(s.leadTimeDays);
    setSNote(s.note);
    setSupplierModal(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) return;
    if (editingSupplier) {
      onUpdateSupplier({
        ...editingSupplier,
        name: sName.trim(),
        origin: sOrigin,
        city: sCity.trim(),
        country: sCountry.trim(),
        contactName: sContact.trim(),
        phone: sPhone.trim(),
        channelHandle: sHandle.trim(),
        currency: sCurrency,
        leadTimeDays: Number(sLeadTime) || 0,
        note: sNote.trim(),
      });
      onNotify(pick('Fournisseur mis à jour.', 'Voaova ny mpamatsy.'));
    } else {
      onAddSupplier({
        id: `s-${Date.now()}`,
        name: sName.trim(),
        origin: sOrigin,
        city: sCity.trim(),
        country: sCountry.trim(),
        contactName: sContact.trim(),
        phone: sPhone.trim(),
        channelHandle: sHandle.trim(),
        currency: sCurrency,
        leadTimeDays: Number(sLeadTime) || 0,
        note: sNote.trim(),
        createdAt: new Date().toISOString(),
      });
      onNotify(pick('Fournisseur ajouté.', 'Tafiditra ny mpamatsy.'));
    }
    setSupplierModal(false);
  };

  const draftMerchAr = poItems.reduce(
    (s, i) => s + i.qty * i.unitCostForeign * (poCurrency === 'MGA' ? 1 : poRate || 1),
    0,
  );
  const draftLandedAr = Math.round(draftMerchAr + poShipping + poCustoms + poOther);

  const handleOpenPoModal = () => {
    setEditingPo(null);
    const first = state.suppliers[0];
    if (first) {
      setPoSupplierId(first.id);
      setPoCurrency(first.currency);
      setPoRate(
        first.currency === 'CNY'
          ? state.settings.defaultCnyRate
          : first.currency === 'USD'
            ? state.settings.defaultUsdRate
            : 1,
      );
      setPoShipping(first.origin === 'madagascar' ? 15000 : 250000);
      setPoCustoms(first.origin === 'madagascar' ? 0 : 90000);
      setPoCargo(
        first.origin === 'madagascar'
          ? pick('Retrait atelier / livraison locale', 'Alaina aty an-toerana')
          : 'MadaCargo Aérien',
      );
    }
    setPoStatus('commande');
    setPoOrderDate(new Date().toISOString().slice(0, 10));
    setPoOther(0);
    setPoPaid(0);
    setPoTracking('');
    setPoNote('');
    const d = new Date();
    d.setDate(d.getDate() + (first?.origin === 'madagascar' ? 3 : 14));
    setPoEta(d.toISOString().slice(0, 10));
    const p = physicalProducts[0];
    setPoItems(
      p
        ? [
            {
              productId: p.id,
              name: p.name,
              qty: 10,
              unitCostForeign: first?.currency === 'MGA' ? p.costAr || 25000 : 65,
            },
          ]
        : [],
    );
    setPoModal(true);
  };

  const openEditPo = (po: PurchaseOrder) => {
    setEditingPo(po);
    setPoSupplierId(po.supplierId);
    setPoCurrency(po.currency);
    setPoRate(po.exchangeRateToAr || 1);
    setPoStatus(po.status);
    setPoOrderDate(po.orderDate.slice(0, 10));
    setPoShipping(po.shippingFeeAr || 0);
    setPoCustoms(po.customsFeeAr || 0);
    setPoOther(po.otherFeeAr || 0);
    setPoPaid(po.amountPaidAr || 0);
    setPoCargo(po.cargoName || '');
    setPoTracking(po.trackingCode || '');
    setPoEta(po.etaDate || '');
    setPoNote(po.note || '');
    setPoItems(po.items.map((i) => ({ ...i })));
    setPoModal(true);
  };

  const handleSavePo = (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = state.suppliers.find((s) => s.id === poSupplierId);
    if (!supplier || poItems.length === 0) return;

    const orderDateIso = poOrderDate ? new Date(`${poOrderDate}T09:00:00`).toISOString() : new Date().toISOString();

    if (editingPo) {
      onUpdatePurchase({
        ...editingPo,
        supplierId: supplier.id,
        supplierName: supplier.name,
        origin: supplier.origin,
        currency: poCurrency,
        exchangeRateToAr: poCurrency === 'MGA' ? 1 : poRate,
        shippingFeeAr: Number(poShipping) || 0,
        customsFeeAr: Number(poCustoms) || 0,
        otherFeeAr: Number(poOther) || 0,
        status: poStatus,
        orderDate: orderDateIso,
        etaDate: poEta,
        dueDate: poEta,
        amountPaidAr: Math.max(0, Number(poPaid) || 0),
        trackingCode: poTracking.trim(),
        cargoName: poCargo.trim(),
        items: poItems,
        note: poNote.trim(),
      });
      setPoModal(false);
      setEditingPo(null);
      onNotify(
        pick(
          `Approvisionnement ${editingPo.reference} modifié.`,
          `Voaova ny fividianana entana ${editingPo.reference}.`,
        ),
      );
      return;
    }

    const now = new Date();
    const prefix = supplier.origin === 'chine' ? 'IMP-CN' : supplier.origin === 'madagascar' ? 'LOC-MG' : 'IMP';
    const ref = `${prefix}-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}-${10 + state.purchases.length}`;

    onAddPurchase({
      id: `po-${Date.now()}`,
      reference: ref,
      supplierId: supplier.id,
      supplierName: supplier.name,
      origin: supplier.origin,
      currency: poCurrency,
      exchangeRateToAr: poCurrency === 'MGA' ? 1 : poRate,
      shippingFeeAr: Number(poShipping) || 0,
      customsFeeAr: Number(poCustoms) || 0,
      otherFeeAr: Number(poOther) || 0,
      status: poStatus,
      orderDate: orderDateIso,
      etaDate: poEta,
      amountPaidAr: Math.max(0, Number(poPaid) || 0),
      dueDate: poEta,
      trackingCode: poTracking.trim(),
      cargoName: poCargo.trim(),
      items: poItems,
      note: poNote.trim(),
    });
    setPoModal(false);
    setPoTracking('');
    setPoNote('');
    setPoPaid(0);
    onNotify(pick(`Approvisionnement ${ref} créé.`, `Voasoratra ny fividianana entana ${ref}.`));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t('nav_suppliers')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {pick(
              'Gérez vos fournisseurs locaux (Madagascar) et vos imports Chine, les frais de transport/douane et le coût de revient unitaire réel en Ariary.',
              'Mitantana ny mpamatsy eto Madagasikara sy avy any Sina, ny saran-dalana/fadintseranana ary ny mason-karena tena izy amin’ny Ariary (Ar).',
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={openNewSupplier}
            className="px-3.5 py-2 border border-slate-200 bg-white text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            {pick('+ Fournisseur', '+ Mpamatsy')}
          </button>
          <button
            type="button"
            onClick={handleOpenPoModal}
            className="px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] whitespace-nowrap"
          >
            {pick('+ Nouvel arrivage', '+ Entana ho tonga')}
          </button>
        </div>
      </div>

      {/* KPI Strip with InfoTooltips */}
      <div className="border border-slate-200 rounded-xl grid grid-cols-2 sm:grid-cols-3 gap-px bg-[var(--border-color)] overflow-hidden">
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setTab('achats');
            setStatusFilter('en_transit');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTab('achats');
              setStatusFilter('en_transit');
            }
          }}
          className="bg-white p-3.5 sm:p-5 text-left hover:bg-slate-50 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F4C3A]"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] sm:text-xs text-slate-500">
              {pick('Lots en cours / transit', 'Entana an-dalana / miditra')}
            </p>
            <KpiInfoTip
              title={pick('Lots en cours / transit', 'Entana an-dalana / miditra')}
              formula={pick(
                'Nombre d’achats dont le statut est « Commandé », « En transit » ou « Dédouanement » ; montant = Σ (Marchandises × Taux + Fret + Douane + Autres)',
                'Isan’ny fividianana misy toetra « Voafandrika », « An-dalana » na « Fadintseranana » ; sandany = Σ (Entana × Taha + Fitaterana + Fadintseranana + Hafa)',
              )}
            />
          </div>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {stats.inTransitCount}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs font-mono text-slate-500 truncate tabular-nums">
            {pick('Rendu', 'Tonga an-toerana')} : {formatAr(stats.totalInTransitAr)}
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setTab('fournisseurs');
            setOriginFilter('tous');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTab('fournisseurs');
              setOriginFilter('tous');
            }
          }}
          className="bg-white p-3.5 sm:p-5 text-left hover:bg-slate-50 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F4C3A]"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] sm:text-xs text-slate-500">
              {pick('Fournisseurs (MG / Chine)', 'Mpamatsy (MG / Sina)')}
            </p>
            <KpiInfoTip
              title={pick('Répertoire fournisseurs', 'Lisitry ny mpamatsy')}
              formula={pick(
                'Nombre de fournisseurs locaux (Madagascar) / Nombre de fournisseurs basés en Chine + taux CNY configuré',
                'Isan’ny mpamatsy eto Madagasikara / Isan’ny mpamatsy any Sina + tahan’ny CNY ampiasaina',
              )}
            />
          </div>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-bold font-mono text-[#0F4C3A] tabular-nums">
            {stats.localSuppliers} / {stats.chinaSuppliers}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
            1 ¥ = {state.settings.defaultCnyRate} Ar
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] sm:text-xs text-slate-500">
              {pick('Solde achats à payer', 'Sisa mbola aloa amin’ny mpamatsy')}
            </p>
            <KpiInfoTip
              title={pick('Solde achats à payer', 'Trosa amin’ny mpamatsy')}
              formula={pick(
                'Σ [(Marchandises + Fret + Douane + Autres frais) − Acomptes payés] sur les commandes non annulées de la période',
                'Σ [(Entana + Fitaterana + Fadintseranana + Hafa) − Ampaham-bola efa voaloa] amin’ny fividianana tsy nofoanana',
              )}
            />
          </div>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-bold font-mono text-amber-700 tabular-nums">
            {formatAr(stats.unpaidSuppliers)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500">
            {pick('Fournisseurs, cargo & douane', 'Mpamatsy, kargo & fadintseranana')}
          </p>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('achats')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'achats' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {pick('Arrivages & commandes', 'Entana miditra & baiko')} ({state.purchases.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('fournisseurs')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'fournisseurs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {pick('Répertoire fournisseurs', 'Lisitry ny mpamatsy')} ({state.suppliers.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pick('Réf., fournisseur, cargo...', 'Laharana, mpamatsy, kargo...')}
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-52 focus:outline-none focus:border-[#0F4C3A]"
            />
          </div>
          <select
            value={originFilter}
            onChange={(e) =>
              setOriginFilter(e.target.value as 'tous' | 'madagascar' | 'chine' | 'autre_import')
            }
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="tous">{pick('Toutes origines', 'Fiaviana rehetra')}</option>
            <option value="chine">{getOriginLabel('chine', lang)}</option>
            <option value="madagascar">{getOriginLabel('madagascar', lang)}</option>
            <option value="autre_import">{getOriginLabel('autre_import', lang)}</option>
          </select>
          {tab === 'achats' && (
            <>
              <PeriodFilter value={period} onChange={setPeriod} />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PurchaseStatus | 'tous')}
                className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                <option value="tous">{pick('Tous statuts', 'Toetra rehetra')}</option>
                {(Object.keys(PURCHASE_STATUS_META) as PurchaseStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {getPurchaseStatusMeta(st, lang).label}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {tab === 'achats' ? (
        <div className="space-y-4">
          {filteredPurchases.map((po) => {
            const merchAr = getPurchaseMerchandiseAr(po);
            const totalLanded = getPurchaseLandedTotalAr(po);
            const remaining = Math.max(0, totalLanded - po.amountPaidAr);
            const stMeta = getPurchaseStatusMeta(po.status, lang);
            return (
              <div
                key={po.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono text-slate-700">{po.reference}</span> ·{' '}
                      {getOriginLabel(po.origin, lang)} ·{' '}
                      <span className={`font-medium ${stMeta.colorClass}`}>{stMeta.label}</span>
                    </p>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                      {po.supplierName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {po.cargoName || pick('Transport local', 'Fitaterana eto an-toerana')}
                      {po.trackingCode ? ` · ${pick('Suivi', 'Fanaraha-maso')} ${po.trackingCode}` : ''} ·{' '}
                      {pick('Arrivée prévue :', 'Fahatongavana tombanana :')}{' '}
                      <span className="font-mono">{po.etaDate || '—'}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {po.status !== 'recu' && po.status !== 'annule' && (
                      <>
                        <select
                          value={po.status}
                          onChange={(e) => {
                            onUpdatePurchase({ ...po, status: e.target.value as PurchaseStatus });
                            onNotify(
                              pick(
                                'Statut d’arrivage mis à jour.',
                                'Voaova ny toetry ny entana miditra.',
                              ),
                            );
                          }}
                          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                        >
                          <option value="brouillon">{getPurchaseStatusMeta('brouillon', lang).label}</option>
                          <option value="commande">{getPurchaseStatusMeta('commande', lang).label}</option>
                          <option value="en_transit">{getPurchaseStatusMeta('en_transit', lang).label}</option>
                          <option value="dedouanement">{getPurchaseStatusMeta('dedouanement', lang).label}</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            onReceivePurchase(po.id);
                            onNotify(
                              pick(
                                `Lot ${po.reference} réceptionné : stock et coût de revient mis à jour !`,
                                `Voaray ny andiany ${po.reference} : navaozina ny tahiry sy ny mason-karena !`,
                              ),
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {pick('Réceptionner en stock', 'Ampidiro ao amin’ny tahiry')}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditPo(po)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 text-xs font-medium text-slate-700 rounded-lg hover:bg-slate-50"
                      aria-label={t('action_edit')}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      {t('action_edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeletePurchase(po.id);
                        onNotify(pick('Arrivage supprimé.', 'Voafafa ny fividianana entana.'));
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                      aria-label={t('action_delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Items + landed unit cost */}
                <div className="border-t border-slate-100 pt-3 divide-y divide-slate-100 text-xs">
                  {po.items.map((item, idx) => {
                    const unitLanded = getPurchaseUnitLandedCostAr(po, item.unitCostForeign);
                    return (
                      <div key={idx} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="font-medium text-slate-800">
                          {item.qty} × {item.name}
                        </span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {pick('Achat', 'Vidiny')} {formatForeign(item.unitCostForeign, po.currency)}/u →{' '}
                          {pick('Revient réel', 'Mason-karena tena izy')}{' '}
                          <strong className="text-slate-900">{formatAr(unitLanded)}/u</strong>
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-slate-100 pt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">{pick('Marchandise', 'Vidin’ny entana')}</span>
                    <p className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatAr(merchAr)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">
                      {pick('Fret + douane + autres', 'Fitaterana + fadintseranana')}
                    </span>
                    <p className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatAr(po.shippingFeeAr + po.customsFeeAr + po.otherFeeAr)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">
                      {pick('Coût total rendu', 'Total tonga an-toerana')}
                    </span>
                    <p className="font-mono font-bold text-[#0F4C3A] tabular-nums">
                      {formatAr(totalLanded)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">{pick('Reste dû', 'Sisa mbola aloa')}</span>
                    <p
                      className={`font-mono font-semibold tabular-nums ${
                        remaining > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {remaining > 0 ? formatAr(remaining) : pick('Soldé', 'Voaloa daholo')}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredPurchases.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              {pick('Aucun arrivage correspondant.', 'Tsy misy entana miditra hita.')}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-5">{pick('Fournisseur', 'Mpamatsy')}</th>
                  <th className="py-3 px-4">{pick('Origine', 'Fiaviana')}</th>
                  <th className="py-3 px-4">{pick('Contact', 'Fifandraisana')}</th>
                  <th className="py-3 px-4">{pick('Devise & délai', 'Vola & fe-potoana')}</th>
                  <th className="py-3 px-5 text-right">{pick('Actions', 'Hetsika')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSuppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900">{s.name}</p>
                      <p className="text-xs text-slate-500">
                        {s.city}, {s.country}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">
                      {getOriginLabel(s.origin, lang)}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <p className="text-slate-800">{s.contactName || '—'}</p>
                      <p className="font-mono text-slate-500">{s.channelHandle || s.phone}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-700 tabular-nums">
                      {s.currency} · ~{s.leadTimeDays} {pick('j', 'andro')}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-3 text-xs">
                      <button
                        type="button"
                        onClick={() => openEditSupplier(s)}
                        className="font-medium text-slate-700 hover:text-[#0F4C3A]"
                      >
                        {t('action_edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSupplier(s.id);
                          onNotify(pick('Fournisseur supprimé.', 'Voafafa ny mpamatsy.'));
                        }}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        {t('action_delete')}
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredSuppliers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      {pick('Aucun fournisseur trouvé.', 'Tsy misy mpamatsy hita.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Supplier modal */}
      {supplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSaveSupplier}
            className="w-full max-w-lg max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {editingSupplier
                  ? pick('Modifier fournisseur', 'Hanova mpamatsy')
                  : pick('Nouveau fournisseur', 'Mpamatsy vaovao')}
              </h2>
              <button
                type="button"
                onClick={() => setSupplierModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label={t('action_close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {pick('Nom / Usine *', 'Anarana / Orinasa *')}
                </span>
                <input
                  required
                  type="text"
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Origine', 'Fiaviana')}
                  </span>
                  <select
                    value={sOrigin}
                    onChange={(e) => {
                      const val = e.target.value as 'madagascar' | 'chine' | 'autre_import';
                      setSOrigin(val);
                      if (val === 'madagascar') {
                        setSCountry('Madagascar');
                        setSCurrency('MGA');
                      } else if (val === 'chine') {
                        setSCountry('Chine');
                        setSCurrency('CNY');
                      }
                    }}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="chine">{getOriginLabel('chine', lang)}</option>
                    <option value="madagascar">{getOriginLabel('madagascar', lang)}</option>
                    <option value="autre_import">{getOriginLabel('autre_import', lang)}</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Devise', 'Vola ampiasaina')}
                  </span>
                  <select
                    value={sCurrency}
                    onChange={(e) => setSCurrency(e.target.value as 'MGA' | 'CNY' | 'USD')}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="CNY">CNY (¥)</option>
                    <option value="USD">USD ($)</option>
                    <option value="MGA">MGA (Ar)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Délai (jours)', 'Fe-potoana (andro)')}
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={sLeadTime}
                    onChange={(e) => setSLeadTime(Number(e.target.value) || 1)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Ville', 'Tanàna')}
                  </span>
                  <input
                    type="text"
                    value={sCity}
                    onChange={(e) => setSCity(e.target.value)}
                    placeholder="Yiwu, Guangzhou, Tana..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Pays', 'Firenena')}
                  </span>
                  <input
                    type="text"
                    value={sCountry}
                    onChange={(e) => setSCountry(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Nom du contact', 'Anaran’ny mpandray andraikitra')}
                  </span>
                  <input
                    type="text"
                    value={sContact}
                    onChange={(e) => setSContact(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">WeChat / WhatsApp</span>
                  <input
                    type="text"
                    value={sHandle}
                    onChange={(e) => setSHandle(e.target.value)}
                    placeholder="WeChat ID / +86..."
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {pick('Note / Transitaire habituel', 'Fanamarihana / Mpandefa mahazatra')}
                </span>
                <input
                  type="text"
                  value={sNote}
                  onChange={(e) => setSNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSupplierModal(false)}
                className="px-3 py-2 text-sm text-slate-600"
              >
                {t('action_cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
              >
                {t('action_save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Purchase Order / Import China modal (create + edit) */}
      {poModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSavePo}
            className="w-full max-w-2xl max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                {editingPo
                  ? `${pick('Modifier arrivage', 'Hanova entana miditra')} ${editingPo.reference}`
                  : pick('Nouvel arrivage / commande fournisseur', 'Entana vaovao avy amin’ny mpamatsy')}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setPoModal(false);
                  setEditingPo(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"
                aria-label={t('action_close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Date commande', 'Datin’ny baiko')}
                  </span>
                  <input
                    type="date"
                    value={poOrderDate}
                    onChange={(e) => setPoOrderDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Statut', 'Toetra')}
                  </span>
                  <select
                    value={poStatus}
                    onChange={(e) => setPoStatus(e.target.value as PurchaseStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(PURCHASE_STATUS_META) as PurchaseStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {getPurchaseStatusMeta(st, lang).label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">
                      {pick('Fournisseur *', 'Mpamatsy *')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickSupOpen((v) => !v)}
                      className="text-[11px] font-medium text-[#0F4C3A] hover:underline"
                    >
                      {quickSupOpen
                        ? t('action_close')
                        : pick('+ Nouveau fournisseur', '+ Mpamatsy vaovao')}
                    </button>
                  </div>
                  <select
                    value={poSupplierId}
                    onChange={(e) => {
                      const s = state.suppliers.find((x) => x.id === e.target.value);
                      setPoSupplierId(e.target.value);
                      if (s) {
                        setPoCurrency(s.currency);
                        setPoRate(
                          s.currency === 'CNY'
                            ? state.settings.defaultCnyRate
                            : s.currency === 'USD'
                              ? state.settings.defaultUsdRate
                              : 1,
                        );
                        if (s.origin === 'madagascar') {
                          setPoCustoms(0);
                          setPoCargo(pick('Retrait atelier / livraison locale', 'Alaina aty an-toerana'));
                        } else if (poCargo === 'Retrait atelier / livraison locale' || poCargo === 'Alaina aty an-toerana') {
                          setPoCargo('MadaCargo Aérien');
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({getOriginLabel(s.origin, lang)})
                      </option>
                    ))}
                  </select>
                  {quickSupOpen && (
                    <div className="mt-1.5 space-y-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <input
                        type="text"
                        value={quickSupName}
                        onChange={(e) => setQuickSupName(e.target.value)}
                        placeholder={pick('Nom fournisseur / usine *', 'Anaran’ny mpamatsy / orinasa *')}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                      <div className="flex gap-1.5">
                        <select
                          value={quickSupOrigin}
                          onChange={(e) =>
                            setQuickSupOrigin(e.target.value as 'madagascar' | 'chine' | 'autre_import')
                          }
                          className="flex-1 min-w-0 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          <option value="chine">{getOriginLabel('chine', lang)} (CNY)</option>
                          <option value="madagascar">{getOriginLabel('madagascar', lang)} (Ar)</option>
                          <option value="autre_import">{getOriginLabel('autre_import', lang)} (USD)</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = quickSupName.trim();
                            if (!trimmed) return;
                            const currency: 'MGA' | 'CNY' | 'USD' =
                              quickSupOrigin === 'chine'
                                ? 'CNY'
                                : quickSupOrigin === 'madagascar'
                                  ? 'MGA'
                                  : 'USD';
                            const sup: Supplier = {
                              id: `s-${Date.now()}`,
                              name: trimmed,
                              origin: quickSupOrigin,
                              city: quickSupOrigin === 'chine' ? 'Guangzhou' : 'Antananarivo',
                              country: quickSupOrigin === 'chine' ? 'Chine' : 'Madagascar',
                              contactName: '',
                              phone: '',
                              channelHandle: '',
                              currency,
                              leadTimeDays: quickSupOrigin === 'chine' ? 20 : 2,
                              note: '',
                              createdAt: new Date().toISOString(),
                            };
                            onAddSupplier(sup);
                            setPoSupplierId(sup.id);
                            setPoCurrency(sup.currency);
                            setPoRate(
                              sup.currency === 'CNY'
                                ? state.settings.defaultCnyRate
                                : sup.currency === 'USD'
                                  ? state.settings.defaultUsdRate
                                  : 1,
                            );
                            setQuickSupName('');
                            setQuickSupOpen(false);
                            onNotify(
                              pick(
                                `Fournisseur « ${sup.name} » ajouté et sélectionné.`,
                                `Tafiditra sy voafidy ny mpamatsy « ${sup.name} ».`,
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
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">
                      {pick('Devise', 'Vola')}
                    </span>
                    <select
                      value={poCurrency}
                      onChange={(e) => setPoCurrency(e.target.value as 'MGA' | 'CNY' | 'USD')}
                      className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg"
                    >
                      <option value="CNY">CNY (¥)</option>
                      <option value="USD">USD ($)</option>
                      <option value="MGA">MGA (Ar)</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">
                      {pick('Taux → Ar', 'Taha → Ar')}
                    </span>
                    <input
                      type="number"
                      min={1}
                      disabled={poCurrency === 'MGA'}
                      value={poCurrency === 'MGA' ? 1 : poRate}
                      onChange={(e) => setPoRate(Number(e.target.value) || 1)}
                      className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50 tabular-nums"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Cargo / Transitaire', 'Kargo / Mpandefa')}
                  </span>
                  <input
                    type="text"
                    value={poCargo}
                    onChange={(e) => setPoCargo(e.target.value)}
                    placeholder="MadaCargo Aérien / Maritime"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('N° suivi / ETA', 'Tracking / ETA')}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={poTracking}
                      onChange={(e) => setPoTracking(e.target.value)}
                      placeholder="Tracking"
                      className="px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                    <input
                      type="date"
                      value={poEta}
                      onChange={(e) => setPoEta(e.target.value)}
                      className="px-2 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                </label>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-slate-700">
                    {pick('Articles physiques commandés', 'Entana ara-batana nofandrihana')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const p = physicalProducts[0];
                      if (!p) return;
                      setPoItems([
                        ...poItems,
                        {
                          productId: p.id,
                          name: p.name,
                          qty: 10,
                          unitCostForeign: poCurrency === 'MGA' ? p.costAr || 25000 : 50,
                        },
                      ]);
                    }}
                    className="text-xs font-medium text-[#0F4C3A] hover:underline"
                  >
                    {pick('+ Ligne article', '+ Hanampy vokatra')}
                  </button>
                </div>
                {poItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center p-2 sm:p-0 rounded-lg sm:rounded-none bg-slate-50/70 sm:bg-transparent border border-slate-100 sm:border-0"
                  >
                    <select
                      value={item.productId}
                      onChange={(e) => {
                        const prod = physicalProducts.find((p) => p.id === e.target.value);
                        if (!prod) return;
                        const next = [...poItems];
                        next[idx] = { ...item, productId: prod.id, name: prod.name };
                        setPoItems(next);
                      }}
                      className="col-span-12 sm:col-span-6 px-2.5 py-2 text-xs border border-slate-200 rounded-lg min-w-0"
                    >
                      {physicalProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      aria-label={pick('Quantité', 'Isa')}
                      onChange={(e) => {
                        const next = [...poItems];
                        next[idx] = { ...item, qty: Math.max(1, Number(e.target.value) || 1) };
                        setPoItems(next);
                      }}
                      className="col-span-3 sm:col-span-2 px-2 py-2 text-xs font-mono text-center border border-slate-200 rounded-lg tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={item.unitCostForeign}
                      aria-label={`${pick('Prix unitaire', 'Vidiny tsirairay')} ${poCurrency}`}
                      onChange={(e) => {
                        const next = [...poItems];
                        next[idx] = {
                          ...item,
                          unitCostForeign: Math.max(0, Number(e.target.value) || 0),
                        };
                        setPoItems(next);
                      }}
                      placeholder={`PU ${poCurrency}`}
                      className="col-span-7 sm:col-span-3 px-2 py-2 text-xs font-mono border border-slate-200 rounded-lg tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setPoItems(poItems.filter((_, i) => i !== idx))}
                      aria-label={t('action_delete')}
                      className="col-span-2 sm:col-span-1 p-1.5 text-slate-400 hover:text-rose-600 flex justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className={`border-t border-slate-100 pt-3 grid grid-cols-2 ${isLocalPo ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-3`}>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {isLocalPo
                      ? pick('Transport local (Ar)', 'Fitaterana eto an-toerana (Ar)')
                      : pick('Fret / Cargo (Ar)', 'Kargo / Fitaterana (Ar)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={poShipping}
                    onChange={(e) => setPoShipping(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                {!isLocalPo && (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">
                      {pick('Douane (Ar)', 'Fadintseranana (Ar)')}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={poCustoms}
                      onChange={(e) => setPoCustoms(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg tabular-nums"
                    />
                  </label>
                )}
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Autres frais (Ar)', 'Saram-pitantanana hafa (Ar)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={poOther}
                    onChange={(e) => setPoOther(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Acompte payé (Ar)', 'Ampahany efa voaloa (Ar)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={poPaid}
                    onChange={(e) => setPoPaid(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {pick('Note / Observations', 'Fanamarihana')}
                </span>
                <input
                  type="text"
                  value={poNote}
                  onChange={(e) => setPoNote(e.target.value)}
                  placeholder={pick('Colis fragile, facture jointe...', 'Entana mora vaky, misy faktiora...')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 tabular-nums">
                {pick('Coût total rendu :', 'Total tonga an-toerana :')}{' '}
                <span className="font-mono text-base font-bold text-[#0F4C3A]">
                  {formatAr(draftLandedAr)}
                </span>
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setPoModal(false);
                    setEditingPo(null);
                  }}
                  className="px-3 py-2 text-sm text-slate-600"
                >
                  {t('action_cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
                >
                  {editingPo ? t('action_save') : pick('Créer l’arrivage', 'Raiketo ny fividianana')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

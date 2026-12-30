import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BiznakaState,
  CashTransaction,
  ManualDebt,
  Order,
  PaymentMethod,
  PeriodFilterValue,
  PurchaseOrder,
  TreasuryCategory,
  TreasuryDirection,
} from '../types/biznaka';
import {
  PAYMENT_METHOD_LABELS,
  TREASURY_CATEGORY_LABELS,
  exportToCsv,
  formatAr,
  formatDateShort,
  getOrderRemaining,
  getOrderTotal,
  getPurchaseLandedTotalAr,
} from '../lib/format';
import { DEFAULT_PERIOD, matchesPeriod } from '../lib/period';
import { PeriodFilter } from './PeriodFilter';

interface FinanceViewProps {
  state: BiznakaState;
  initialTab?: 'journal' | 'creances' | 'dettes';
  initialDirectionFilter?: TreasuryDirection | 'tous';
  onAddTransaction: (tx: CashTransaction) => void;
  onUpdateTransaction: (tx: CashTransaction) => void;
  onDeleteTransaction: (txId: string) => void;
  onAddManualDebt: (debt: ManualDebt) => void;
  onUpdateManualDebt: (debt: ManualDebt) => void;
  onSettleOrderPayment: (orderId: string, amountAr: number, wallet: PaymentMethod, ref: string) => void;
  onSettlePurchasePayment: (poId: string, amountAr: number, wallet: PaymentMethod, ref: string) => void;
  onSettleManualDebt: (debtId: string, amountAr: number, wallet: PaymentMethod) => void;
  onDeleteManualDebt: (debtId: string) => void;
  onOpenOrder: (order: Order) => void;
  onNotify: (msg: string) => void;
}

const WALLETS: PaymentMethod[] = [
  'mvola',
  'orange_money',
  'airtel_money',
  'cash_livraison',
  'banque',
];

export function FinanceView({
  state,
  initialTab = 'journal',
  initialDirectionFilter = 'tous',
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onAddManualDebt,
  onUpdateManualDebt,
  onSettleOrderPayment,
  onSettlePurchasePayment,
  onSettleManualDebt,
  onDeleteManualDebt,
  onOpenOrder,
  onNotify,
}: FinanceViewProps) {
  const [tab, setTab] = useState<'journal' | 'creances' | 'dettes'>(initialTab);
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState<PeriodFilterValue>(DEFAULT_PERIOD);
  const [walletFilter, setWalletFilter] = useState<PaymentMethod | 'tous'>('tous');
  const [directionFilter, setDirectionFilter] = useState<TreasuryDirection | 'tous'>(initialDirectionFilter);
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  // Transaction modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<CashTransaction | null>(null);
  const [txDirection, setTxDirection] = useState<TreasuryDirection>('out');
  const [txCategory, setTxCategory] = useState<TreasuryCategory>('publicite_sociale');
  const [txWallet, setTxWallet] = useState<PaymentMethod>('mvola');
  const [txAmount, setTxAmount] = useState(50000);
  const [txLabel, setTxLabel] = useState('');
  const [txRef, setTxRef] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));

  // Manual debt/receivable modal (create + edit)
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<ManualDebt | null>(null);
  const [debtKind, setDebtKind] = useState<'creance' | 'dette'>('creance');
  const [debtParty, setDebtParty] = useState('');
  const [debtPhone, setDebtPhone] = useState('');
  const [debtLabel, setDebtLabel] = useState('');
  const [debtTotal, setDebtTotal] = useState(100000);
  const [debtPaid, setDebtPaid] = useState(0);
  const [debtDue, setDebtDue] = useState(new Date().toISOString().slice(0, 10));
  const [debtNote, setDebtNote] = useState('');

  // Quick settle modal
  const [settleTarget, setSettleTarget] = useState<{
    type: 'order' | 'purchase' | 'manual';
    id: string;
    title: string;
    remaining: number;
    defaultWallet: PaymentMethod;
  } | null>(null);
  const [settleAmount, setSettleAmount] = useState(0);
  const [settleWallet, setSettleWallet] = useState<PaymentMethod>('mvola');
  const [settleRef, setSettleRef] = useState('');

  // Compute live wallet balances
  const walletBalances = useMemo(() => {
    const map: Record<PaymentMethod, number> = {
      mvola: 0,
      orange_money: 0,
      airtel_money: 0,
      cash_livraison: 0,
      banque: 0,
    };
    for (const tx of state.transactions) {
      map[tx.wallet] += tx.direction === 'in' ? tx.amountAr : -tx.amountAr;
    }
    return map;
  }, [state.transactions]);

  const totalCash = WALLETS.reduce((sum, w) => sum + walletBalances[w], 0);

  // Receivables (Créances clients)
  const orderReceivables = useMemo(
    () =>
      state.orders
        .map((o) => ({ order: o, remaining: getOrderRemaining(o), total: getOrderTotal(o) }))
        .filter((x) => x.order.status !== 'annulee' && x.remaining > 0),
    [state.orders],
  );
  const manualReceivables = useMemo(
    () => state.manualDebts.filter((d) => d.kind === 'creance' && d.totalAr - d.paidAr > 0),
    [state.manualDebts],
  );
  const totalReceivables =
    orderReceivables.reduce((s, r) => s + r.remaining, 0) +
    manualReceivables.reduce((s, d) => s + (d.totalAr - d.paidAr), 0);

  // Payables (Dettes fournisseurs / charges)
  const purchaseDebts = useMemo(
    () =>
      state.purchases
        .filter((po) => po.status !== 'annule')
        .map((po) => {
          const total = getPurchaseLandedTotalAr(po);
          return { po, total, remaining: Math.max(0, total - (po.amountPaidAr || 0)) };
        })
        .filter((x) => x.remaining > 0),
    [state.purchases],
  );
  const manualPayables = useMemo(
    () => state.manualDebts.filter((d) => d.kind === 'dette' && d.totalAr - d.paidAr > 0),
    [state.manualDebts],
  );
  const totalDebts =
    purchaseDebts.reduce((s, p) => s + p.remaining, 0) +
    manualPayables.reduce((s, d) => s + (d.totalAr - d.paidAr), 0);

  const netPosition = totalCash + totalReceivables - totalDebts;

  // Filtered journal
  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.transactions]
      .filter((t) => {
        if (!matchesPeriod(t.date, period)) return false;
        if (walletFilter !== 'tous' && t.wallet !== walletFilter) return false;
        if (directionFilter !== 'tous' && t.direction !== directionFilter) return false;
        if (!q) return true;
        return (
          t.label.toLowerCase().includes(q) ||
          t.reference.toLowerCase().includes(q) ||
          TREASURY_CATEGORY_LABELS[t.category].toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const cmp = sortBy === 'date' ? a.date.localeCompare(b.date) : a.amountAr - b.amountAr;
        return sortDir === 'desc' ? -cmp : cmp;
      });
  }, [state.transactions, period, search, walletFilter, directionFilter, sortBy, sortDir]);

  const periodFlow = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const t of filteredTx) {
      if (t.direction === 'in') totalIn += t.amountAr;
      else totalOut += t.amountAr;
    }
    return { totalIn, totalOut, net: totalIn - totalOut };
  }, [filteredTx]);

  const toggleSort = (col: 'date' | 'amount') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const openNewTx = (direction: TreasuryDirection = 'out') => {
    setEditingTx(null);
    setTxDirection(direction);
    setTxCategory(direction === 'in' ? 'vente' : 'publicite_sociale');
    setTxWallet('mvola');
    setTxAmount(50000);
    setTxLabel('');
    setTxRef('');
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxModalOpen(true);
  };

  const openEditTx = (tx: CashTransaction) => {
    setEditingTx(tx);
    setTxDirection(tx.direction);
    setTxCategory(tx.category);
    setTxWallet(tx.wallet);
    setTxAmount(tx.amountAr);
    setTxLabel(tx.label);
    setTxRef(tx.reference);
    setTxDate(tx.date.slice(0, 10));
    setTxModalOpen(true);
  };

  const handleSaveTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txLabel.trim() || txAmount <= 0) return;
    if (editingTx) {
      onUpdateTransaction({
        ...editingTx,
        direction: txDirection,
        category: txCategory,
        wallet: txWallet,
        amountAr: Number(txAmount),
        label: txLabel.trim(),
        reference: txRef.trim(),
        date: new Date(txDate).toISOString(),
      });
      onNotify('Mouvement modifié.');
    } else {
      onAddTransaction({
        id: `t-${Date.now()}`,
        date: new Date(txDate).toISOString(),
        direction: txDirection,
        category: txCategory,
        wallet: txWallet,
        amountAr: Number(txAmount),
        label: txLabel.trim(),
        reference: txRef.trim(),
      });
      onNotify('Mouvement enregistré dans la trésorerie.');
    }
    setTxModalOpen(false);
  };

  const openNewDebt = (kind: 'creance' | 'dette') => {
    setEditingDebt(null);
    setDebtKind(kind);
    setDebtParty('');
    setDebtPhone('');
    setDebtLabel('');
    setDebtTotal(100000);
    setDebtPaid(0);
    setDebtDue(new Date().toISOString().slice(0, 10));
    setDebtNote('');
    setDebtModalOpen(true);
  };

  const openEditDebt = (d: ManualDebt) => {
    setEditingDebt(d);
    setDebtKind(d.kind);
    setDebtParty(d.partyName);
    setDebtPhone(d.phone);
    setDebtLabel(d.label);
    setDebtTotal(d.totalAr);
    setDebtPaid(d.paidAr);
    setDebtDue(d.dueDate || '');
    setDebtNote(d.note || '');
    setDebtModalOpen(true);
  };

  const handleSaveDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtParty.trim() || !debtLabel.trim() || debtTotal <= 0) return;
    if (editingDebt) {
      onUpdateManualDebt({
        ...editingDebt,
        kind: debtKind,
        partyName: debtParty.trim(),
        phone: debtPhone.trim(),
        label: debtLabel.trim(),
        totalAr: Number(debtTotal),
        paidAr: Math.min(Number(debtTotal), Math.max(0, Number(debtPaid) || 0)),
        dueDate: debtDue,
        note: debtNote.trim(),
      });
      setDebtModalOpen(false);
      setEditingDebt(null);
      onNotify(debtKind === 'creance' ? 'Créance modifiée.' : 'Dette modifiée.');
      return;
    }
    onAddManualDebt({
      id: `d-${Date.now()}`,
      kind: debtKind,
      partyName: debtParty.trim(),
      phone: debtPhone.trim(),
      label: debtLabel.trim(),
      totalAr: Number(debtTotal),
      paidAr: Math.min(Number(debtTotal), Math.max(0, Number(debtPaid) || 0)),
      dueDate: debtDue,
      note: debtNote.trim(),
      createdAt: new Date().toISOString(),
    });
    setDebtModalOpen(false);
    setDebtParty('');
    setDebtPhone('');
    setDebtLabel('');
    setDebtNote('');
    onNotify(debtKind === 'creance' ? 'Créance ajoutée.' : 'Dette ajoutée.');
  };

  const openSettle = (
    type: 'order' | 'purchase' | 'manual',
    id: string,
    title: string,
    remaining: number,
    defaultWallet: PaymentMethod = 'mvola',
  ) => {
    setSettleTarget({ type, id, title, remaining, defaultWallet });
    setSettleAmount(remaining);
    setSettleWallet(defaultWallet);
    setSettleRef('');
  };

  const handleConfirmSettle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget || settleAmount <= 0) return;
    const amt = Math.min(settleTarget.remaining, Number(settleAmount));
    if (settleTarget.type === 'order') {
      onSettleOrderPayment(settleTarget.id, amt, settleWallet, settleRef.trim());
    } else if (settleTarget.type === 'purchase') {
      onSettlePurchasePayment(settleTarget.id, amt, settleWallet, settleRef.trim());
    } else {
      onSettleManualDebt(settleTarget.id, amt, settleWallet);
    }
    onNotify(`Règlement de ${formatAr(amt)} enregistré.`);
    setSettleTarget(null);
  };

  const handleExportJournal = () => {
    exportToCsv(
      `biznaka-tresorerie-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Sens', 'Catégorie', 'Compte', 'Libellé', 'Référence', 'Montant (Ar)'],
      filteredTx.map((t) => [
        t.date.slice(0, 10),
        t.direction === 'in' ? 'Entrée' : 'Sortie',
        TREASURY_CATEGORY_LABELS[t.category],
        PAYMENT_METHOD_LABELS[t.wallet],
        t.label,
        t.reference,
        t.direction === 'in' ? t.amountAr : -t.amountAr,
      ]),
    );
    onNotify('Journal exporté en CSV.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Trésorerie, créances & dettes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Suivez vos soldes MVola, Orange Money, Airtel Money, espèces, impayés clients et dettes transit/fournisseurs.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => openNewTx('in')}
            className="px-3.5 py-2 border border-slate-200 bg-white text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            + Entrée
          </button>
          <button
            type="button"
            onClick={() => openNewTx('out')}
            className="px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] whitespace-nowrap"
          >
            + Dépense
          </button>
        </div>
      </div>

      {/* Clickable KPI strip */}
      <div className="border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--border-color)] overflow-hidden">
        <button
          type="button"
          onClick={() => setTab('journal')}
          className="bg-white p-3.5 sm:p-5 text-left hover:bg-slate-50 transition-colors"
        >
          <p className="text-[11px] sm:text-xs text-slate-500">Trésorerie disponible</p>
          <p className="mt-1 sm:mt-2 text-base sm:text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {formatAr(totalCash)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500">5 comptes cumulés</p>
        </button>
        <button
          type="button"
          onClick={() => setTab('creances')}
          className="bg-white p-3.5 sm:p-5 text-left hover:bg-slate-50 transition-colors"
        >
          <p className="text-[11px] sm:text-xs text-slate-500">Créances à encaisser</p>
          <p className="mt-1 sm:mt-2 text-base sm:text-2xl font-bold font-mono text-[#0F4C3A] tabular-nums">
            {formatAr(totalReceivables)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
            {orderReceivables.length + manualReceivables.length} dossier(s)
          </p>
        </button>
        <button
          type="button"
          onClick={() => setTab('dettes')}
          className="bg-white p-3.5 sm:p-5 text-left hover:bg-slate-50 transition-colors"
        >
          <p className="text-[11px] sm:text-xs text-slate-500">Dettes à régler</p>
          <p className="mt-1 sm:mt-2 text-base sm:text-2xl font-bold font-mono text-amber-700 tabular-nums">
            {formatAr(totalDebts)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
            {purchaseDebts.length + manualPayables.length} échéance(s)
          </p>
        </button>
        <div className="bg-white p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-slate-500">Position nette estimée</p>
          <p
            className={`mt-1 sm:mt-2 text-base sm:text-2xl font-bold font-mono tabular-nums ${
              netPosition >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            {formatAr(netPosition)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 truncate">
            Dispo + créances − dettes
          </p>
        </div>
      </div>

      {/* Wallets strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {WALLETS.map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => {
              setTab('journal');
              setWalletFilter(walletFilter === w ? 'tous' : w);
            }}
            className={`bg-white border rounded-xl p-3.5 sm:p-4 text-left transition-colors min-w-0 ${
              walletFilter === w ? 'border-[#0F4C3A]' : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <p className="text-xs text-slate-500 truncate">{PAYMENT_METHOD_LABELS[w]}</p>
            <p
              className={`mt-1.5 text-sm font-bold font-mono tabular-nums break-words ${
                walletBalances[w] >= 0 ? 'text-slate-900' : 'text-rose-700'
              }`}
            >
              {formatAr(walletBalances[w])}
            </p>
          </button>
        ))}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full self-start">
          <button
            type="button"
            onClick={() => setTab('journal')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'journal' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Journal de caisse
          </button>
          <button
            type="button"
            onClick={() => setTab('creances')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'creances' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Créances ({orderReceivables.length + manualReceivables.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('dettes')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'dettes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Dettes ({purchaseDebts.length + manualPayables.length})
          </button>
        </div>

        {tab === 'journal' ? (
          <button
            type="button"
            onClick={handleExportJournal}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-[#0F4C3A] self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter CSV
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openNewDebt(tab === 'creances' ? 'creance' : 'dette')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C3A] hover:underline self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            {tab === 'creances' ? 'Ajouter créance manuelle' : 'Ajouter dette manuelle'}
          </button>
        )}
      </div>

      {tab === 'journal' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 flex-wrap">
            <div className="relative w-full sm:flex-1 sm:min-w-[180px] sm:max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher libellé, référence..."
                className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full focus:outline-none focus:border-[#0F4C3A]"
              />
            </div>
            <PeriodFilter value={period} onChange={setPeriod} />
            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as TreasuryDirection | 'tous')}
              className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            >
              <option value="tous">Entrées & sorties</option>
              <option value="in">Entrées uniquement</option>
              <option value="out">Sorties uniquement</option>
            </select>
            <select
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value as PaymentMethod | 'tous')}
              className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            >
              <option value="tous">Tous les comptes</option>
              {WALLETS.map((w) => (
                <option key={w} value={w}>
                  {PAYMENT_METHOD_LABELS[w]}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs">
            <span className="text-slate-500">
              {filteredTx.length} mouvement{filteredTx.length > 1 ? 's' : ''}
            </span>
            <span className="text-slate-600 tabular-nums">
              Entrées : <strong className="font-mono text-emerald-700">+{formatAr(periodFlow.totalIn)}</strong>
            </span>
            <span className="text-slate-600 tabular-nums">
              Sorties : <strong className="font-mono text-rose-700">-{formatAr(periodFlow.totalOut)}</strong>
            </span>
            <span className="text-slate-600 tabular-nums">
              Flux net :{' '}
              <strong className={`font-mono ${periodFlow.net >= 0 ? 'text-[#0F4C3A]' : 'text-rose-700'}`}>
                {periodFlow.net >= 0 ? '+' : ''}
                {formatAr(periodFlow.net)}
              </strong>
            </span>
          </div>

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
                        Date
                        {sortBy === 'date' &&
                          (sortDir === 'desc' ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
                      </button>
                    </th>
                    <th className="py-3 px-4">Libellé & catégorie</th>
                    <th className="py-3 px-4">Compte</th>
                    <th className="py-3 px-4">Réf.</th>
                    <th className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('amount')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Montant
                        {sortBy === 'amount' &&
                          (sortDir === 'desc' ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredTx.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => openEditTx(t)}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-3 px-5 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDateShort(t.date)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{t.label}</p>
                        <p className="text-xs text-slate-500">{TREASURY_CATEGORY_LABELS[t.category]}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {PAYMENT_METHOD_LABELS[t.wallet]}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {t.reference || '—'}
                      </td>
                      <td
                        className={`py-3 px-5 text-right font-mono font-medium whitespace-nowrap tabular-nums ${
                          t.direction === 'in' ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span>
                            {t.direction === 'in' ? '+' : '-'}
                            {formatAr(t.amountAr)}
                          </span>
                          <Pencil className="w-3 h-3 text-slate-400" />
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredTx.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                        Aucun mouvement trouvé.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'creances' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-5">Client / Débiteur</th>
                  <th className="py-3 px-4">Origine</th>
                  <th className="py-3 px-4">Échéance</th>
                  <th className="py-3 px-4 text-right">Reste à encaisser</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {orderReceivables.map(({ order, remaining, total }) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-5">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(order)}
                        className="font-medium text-slate-900 hover:text-[#0F4C3A] text-left"
                      >
                        {order.customerName}
                      </button>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">
                        {order.customerPhone} · Total {formatAr(total)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 font-mono">
                      {order.reference}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 font-mono tabular-nums">
                      {order.dueDate || 'À la livraison'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#0F4C3A] tabular-nums whitespace-nowrap">
                      {formatAr(remaining)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          openSettle(
                            'order',
                            order.id,
                            `Encaissement ${order.reference} (${order.customerName})`,
                            remaining,
                            order.paymentMethod,
                          )
                        }
                        className="px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                      >
                        Encaisser
                      </button>
                    </td>
                  </tr>
                ))}
                {manualReceivables.map((d) => {
                  const rem = d.totalAr - d.paidAr;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-slate-900">{d.partyName}</p>
                        <p className="text-xs text-slate-500">{d.label}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">Créance manuelle</td>
                      <td className="py-3.5 px-4 text-xs font-mono text-slate-600 tabular-nums">
                        {d.dueDate || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#0F4C3A] tabular-nums whitespace-nowrap">
                        {formatAr(rem)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openSettle('manual', d.id, `${d.partyName} — ${d.label}`, rem, 'mvola')}
                          className="px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                        >
                          Encaisser
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditDebt(d)}
                          className="px-2 py-1.5 text-slate-600 hover:text-[#0F4C3A] align-middle"
                          aria-label="Modifier la créance"
                        >
                          <Pencil className="w-3.5 h-3.5 inline" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteManualDebt(d.id)}
                          className="text-slate-400 hover:text-rose-600 align-middle"
                          aria-label="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {orderReceivables.length === 0 && manualReceivables.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      Aucune créance client en attente.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'dettes' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-5">Fournisseur / Transitaire</th>
                  <th className="py-3 px-4">Dossier</th>
                  <th className="py-3 px-4">Échéance</th>
                  <th className="py-3 px-4 text-right">Reste à payer</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {purchaseDebts.map(({ po, total, remaining }: { po: PurchaseOrder; total: number; remaining: number }) => (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900">{po.supplierName}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        Total rendu {formatAr(total)} · Payé {formatAr(po.amountPaidAr)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600">
                      {po.reference}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600 tabular-nums">
                      {po.dueDate || po.etaDate || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-amber-700 tabular-nums whitespace-nowrap">
                      {formatAr(remaining)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          openSettle(
                            'purchase',
                            po.id,
                            `Règlement ${po.reference} (${po.supplierName})`,
                            remaining,
                            'mvola',
                          )
                        }
                        className="px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800"
                      >
                        Régler
                      </button>
                    </td>
                  </tr>
                ))}
                {manualPayables.map((d) => {
                  const rem = d.totalAr - d.paidAr;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-slate-900">{d.partyName}</p>
                        <p className="text-xs text-slate-500">{d.label}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">Dette manuelle</td>
                      <td className="py-3.5 px-4 text-xs font-mono text-slate-600 tabular-nums">
                        {d.dueDate || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-amber-700 tabular-nums whitespace-nowrap">
                        {formatAr(rem)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openSettle('manual', d.id, `${d.partyName} — ${d.label}`, rem, 'mvola')}
                          className="px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800"
                        >
                          Régler
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditDebt(d)}
                          className="px-2 py-1.5 text-slate-600 hover:text-[#0F4C3A] align-middle"
                          aria-label="Modifier la dette"
                        >
                          <Pencil className="w-3.5 h-3.5 inline" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteManualDebt(d.id)}
                          className="text-slate-400 hover:text-rose-600 align-middle"
                          aria-label="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {purchaseDebts.length === 0 && manualPayables.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      Aucune dette à régler.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Transaction modal */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSaveTx}
            className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {editingTx ? 'Modifier mouvement' : txDirection === 'in' ? 'Nouvelle entrée' : 'Nouvelle dépense'}
              </h2>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setTxDirection('in')}
                  className={`py-1.5 text-xs font-medium rounded-md ${
                    txDirection === 'in' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Entrée (+)
                </button>
                <button
                  type="button"
                  onClick={() => setTxDirection('out')}
                  className={`py-1.5 text-xs font-medium rounded-md ${
                    txDirection === 'out' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Sortie (−)
                </button>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Libellé *</span>
                <input
                  required
                  type="text"
                  value={txLabel}
                  onChange={(e) => setTxLabel(e.target.value)}
                  placeholder="Ex. Boost Facebook Live du samedi"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Montant (Ar) *</span>
                  <input
                    required
                    type="number"
                    min={1}
                    value={txAmount}
                    onChange={(e) => setTxAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Date</span>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Compte</span>
                  <select
                    value={txWallet}
                    onChange={(e) => setTxWallet(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {WALLETS.map((w) => (
                      <option key={w} value={w}>
                        {PAYMENT_METHOD_LABELS[w]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Catégorie</span>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value as TreasuryCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(TREASURY_CATEGORY_LABELS) as TreasuryCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {TREASURY_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Référence (MVola / reçu)</span>
                <input
                  type="text"
                  value={txRef}
                  onChange={(e) => setTxRef(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </label>
            </div>
            <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
              {editingTx ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTransaction(editingTx.id);
                    setTxModalOpen(false);
                    onNotify('Mouvement supprimé.');
                  }}
                  className="text-xs font-medium text-rose-700 hover:underline"
                >
                  Supprimer
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="px-3 py-2 text-sm text-slate-600"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
                >
                  Enregistrer
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Manual debt/receivable modal (create + edit) */}
      {debtModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSaveDebt}
            className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {editingDebt
                  ? debtKind === 'creance'
                    ? 'Modifier la créance'
                    : 'Modifier la dette'
                  : debtKind === 'creance'
                    ? 'Nouvelle créance client'
                    : 'Nouvelle dette'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setDebtModalOpen(false);
                  setEditingDebt(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Nom / Société *</span>
                <input
                  required
                  type="text"
                  value={debtParty}
                  onChange={(e) => setDebtParty(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Objet *</span>
                <input
                  required
                  type="text"
                  value={debtLabel}
                  onChange={(e) => setDebtLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Total (Ar) *</span>
                  <input
                    required
                    type="number"
                    min={1}
                    value={debtTotal}
                    onChange={(e) => setDebtTotal(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Déjà payé</span>
                  <input
                    type="number"
                    min={0}
                    value={debtPaid}
                    onChange={(e) => setDebtPaid(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Échéance</span>
                  <input
                    type="date"
                    value={debtDue}
                    onChange={(e) => setDebtDue(e.target.value)}
                    className="w-full px-2 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Téléphone</span>
                <input
                  type="text"
                  value={debtPhone}
                  onChange={(e) => setDebtPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Note</span>
                <input
                  type="text"
                  value={debtNote}
                  onChange={(e) => setDebtNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>
            <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDebtModalOpen(false);
                  setEditingDebt(null);
                }}
                className="px-3 py-2 text-sm text-slate-600"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
              >
                {editingDebt ? 'Enregistrer' : 'Ajouter'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Settle payment modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleConfirmSettle}
            className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-slate-900">Enregistrer un règlement</h2>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <p className="text-sm text-slate-700">{settleTarget.title}</p>
              <p className="text-xs text-slate-500 tabular-nums">
                Solde restant : <span className="font-mono font-semibold text-slate-900">{formatAr(settleTarget.remaining)}</span>
              </p>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Montant versé (Ar)</span>
                  <input
                    required
                    type="number"
                    min={1}
                    max={settleTarget.remaining}
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Compte</span>
                  <select
                    value={settleWallet}
                    onChange={(e) => setSettleWallet(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {WALLETS.map((w) => (
                      <option key={w} value={w}>
                        {PAYMENT_METHOD_LABELS[w]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Référence paiement</span>
                <input
                  type="text"
                  value={settleRef}
                  onChange={(e) => setSettleRef(e.target.value)}
                  placeholder="Ex. MVL-XXXX"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </label>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="px-3 py-2 text-sm text-slate-600"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
              >
                Confirmer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

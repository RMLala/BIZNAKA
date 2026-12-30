import { useMemo, useState } from 'react';
import { Copy, Plus, Search, Trash2, X } from 'lucide-react';
import type { BiznakaState, Customer, Order, SocialChannel } from '../types/biznaka';
import {
  CHANNEL_LABELS,
  formatAr,
  formatDateShort,
  getChannelLabel,
  getOrderRemaining,
  getOrderStatusMeta,
  getOrderTotal,
} from '../lib/format';
import { useI18n } from '../lib/i18n';

interface CustomersViewProps {
  state: BiznakaState;
  onAddCustomer: (customer: Customer) => void;
  onUpdateCustomer: (customer: Customer) => void;
  onDeleteCustomer: (customerId: string) => void;
  onSelectOrder: (order: Order) => void;
  onCreateOrderForCustomer: (c: Customer) => void;
  onNotify: (msg: string) => void;
}

export function CustomersView({
  state,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onSelectOrder,
  onCreateOrderForCustomer,
  onNotify,
}: CustomersViewProps) {
  const { t, lang, pick } = useI18n();
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<SocialChannel | 'tous'>('tous');
  const [sortBy, setSortBy] = useState<'spent' | 'orders' | 'name'>('spent');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [socialHandle, setSocialHandle] = useState('');
  const [preferredChannel, setPreferredChannel] = useState<SocialChannel>('facebook');
  const [city, setCity] = useState('Antananarivo');
  const [district, setDistrict] = useState('');
  const [note, setNote] = useState('');

  const enrichedCustomers = useMemo(() => {
    const byPhone = new Map<
      string,
      { count: number; cancelled: number; spent: number; due: number; orders: Order[] }
    >();
    for (const order of state.orders) {
      const key = order.customerPhone.replace(/\s+/g, '');
      const current = byPhone.get(key) || {
        count: 0,
        cancelled: 0,
        spent: 0,
        due: 0,
        orders: [],
      };
      current.count += 1;
      current.orders.push(order);
      if (order.status === 'annulee') {
        current.cancelled += 1;
      } else {
        current.spent += getOrderTotal(order);
        current.due += getOrderRemaining(order);
      }
      byPhone.set(key, current);
    }

    const q = search.trim().toLowerCase();
    return state.customers
      .map((c) => {
        const stats = byPhone.get(c.phone.replace(/\s+/g, '')) || {
          count: 0,
          cancelled: 0,
          spent: 0,
          due: 0,
          orders: [],
        };
        return { ...c, ...stats };
      })
      .filter((c) => {
        if (channelFilter !== 'tous' && c.preferredChannel !== channelFilter) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.district.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'orders') return b.count - a.count;
        return b.spent - a.spent;
      });
  }, [state.customers, state.orders, search, channelFilter, sortBy]);

  const selectedCustomer = selectedId
    ? enrichedCustomers.find((c) => c.id === selectedId) || null
    : null;

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setSocialHandle('');
    setPreferredChannel('facebook');
    setCity('Antananarivo');
    setDistrict('');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setSocialHandle(c.socialHandle);
    setPreferredChannel(c.preferredChannel);
    setCity(c.city);
    setDistrict(c.district);
    setNote(c.note);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    if (editing) {
      onUpdateCustomer({
        ...editing,
        name: name.trim(),
        phone: phone.trim(),
        socialHandle: socialHandle.trim(),
        preferredChannel,
        city: city.trim() || 'Antananarivo',
        district: district.trim(),
        note: note.trim(),
      });
      onNotify(pick('Client mis à jour.', 'Voaova ny mombamomba ny mpanjifa.'));
    } else {
      onAddCustomer({
        id: `c-${Date.now()}`,
        name: name.trim(),
        phone: phone.trim(),
        socialHandle: socialHandle.trim(),
        preferredChannel,
        city: city.trim() || 'Antananarivo',
        district: district.trim(),
        note: note.trim(),
        createdAt: new Date().toISOString(),
      });
      onNotify(pick('Client ajouté au répertoire.', 'Tafiditra ao amin’ny lisitra ny mpanjifa.'));
    }
    setModalOpen(false);
  };

  const handleCopyPhone = async (p: string) => {
    try {
      await navigator.clipboard.writeText(p);
      onNotify(pick(`Numéro ${p} copié.`, `Nadika ny laharana ${p}.`));
    } catch {
      onNotify(pick('Copie impossible.', 'Tsy azo nadika.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {pick('Clients & fidélité', 'Mpanjifa & mahazatra')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {pick(
              'Historique d’achat, créances restantes et création rapide de commande.',
              'Tantaran’ny fividianana, trosa mbola ho raisina ary famoronana baiko haingana.',
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {pick('Nouveau client', 'Mpanjifa vaovao')}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:flex-1 sm:min-w-[180px] sm:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pick('Nom, téléphone, ville...', 'Anarana, finday, tanàna...')}
            className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full focus:outline-none focus:border-[#0F4C3A]"
          />
        </div>
        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value as SocialChannel | 'tous')}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="tous">{pick('Tous les canaux', 'Fantsona rehetra')}</option>
          {(Object.keys(CHANNEL_LABELS) as SocialChannel[]).map((ch) => (
            <option key={ch} value={ch}>
              {getChannelLabel(ch, lang)}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'spent' | 'orders' | 'name')}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="spent">{pick('Tri : Total dépensé', 'Alahatra : Vola laniny')}</option>
          <option value="orders">{pick('Tri : Nb. commandes', 'Alahatra : Isan’ny baiko')}</option>
          <option value="name">{pick('Tri : Nom (A–Z)', 'Alahatra : Anarana (A–Z)')}</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-5">{pick('Client', 'Mpanjifa')}</th>
                <th className="py-3 px-4">{pick('Téléphone', 'Finday')}</th>
                <th className="py-3 px-4">{pick('Canal favori', 'Fantsona mahazatra')}</th>
                <th className="py-3 px-4">{pick('Zone', 'Faritra')}</th>
                <th className="py-3 px-4 text-right">{pick('Commandes', 'Baiko')}</th>
                <th className="py-3 px-5 text-right">{pick('Total / Dû', 'Fitambarany / Sisa')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {enrichedCustomers.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className="hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <td className="py-3.5 px-5">
                    <p className="font-medium text-slate-900 whitespace-nowrap">{c.name}</p>
                    {c.socialHandle && (
                      <p className="text-xs text-slate-500 whitespace-nowrap">{c.socialHandle}</p>
                    )}
                  </td>
                  <td
                    className="py-3.5 px-4 whitespace-nowrap"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopyPhone(c.phone);
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 hover:text-[#0F4C3A] tabular-nums">
                      {c.phone}
                      <Copy className="w-3 h-3 opacity-60" />
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {getChannelLabel(c.preferredChannel, lang)}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {c.district ? `${c.district}, ` : ''}
                    {c.city}
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs tabular-nums whitespace-nowrap">
                    <span className="font-medium text-slate-900">{c.count}</span>
                    {c.cancelled > 0 && (
                      <span className="ml-1.5 text-rose-600">
                        ({c.cancelled} {pick('ann.', 'nof.')})
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono whitespace-nowrap tabular-nums">
                    <p className="font-medium text-slate-900">{formatAr(c.spent)}</p>
                    {c.due > 0 && (
                      <p className="text-[11px] text-amber-700">
                        {pick('Reste', 'Sisa')} {formatAr(c.due)}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
              {enrichedCustomers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                    {pick('Aucun client trouvé.', 'Tsy misy mpanjifa hita.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer detail drawer */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]">
          <div className="w-full sm:max-w-md bg-white h-[100dvh] border-l border-slate-200 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-xs text-slate-500 truncate">
                  {getChannelLabel(selectedCustomer.preferredChannel, lang)} · {selectedCustomer.city}
                </p>
                <h2 className="text-lg font-semibold text-slate-900 truncate">{selectedCustomer.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-2 text-slate-500 shrink-0"
                aria-label={t('action_close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-xs text-slate-500">
                    {pick('Total dépensé', 'Fitambaran’ny novidiana')}
                  </p>
                  <p className="mt-1 font-mono font-bold text-slate-900 tabular-nums">
                    {formatAr(selectedCustomer.spent)}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-xs text-slate-500">
                    {pick('Reste à encaisser', 'Sisa mbola ho raisina')}
                  </p>
                  <p
                    className={`mt-1 font-mono font-bold tabular-nums ${
                      selectedCustomer.due > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatAr(selectedCustomer.due)}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    onCreateOrderForCustomer(selectedCustomer);
                  }}
                  className="flex-1 py-2 px-3 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                >
                  {pick('+ Nouvelle commande', '+ Baiko vaovao')}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(selectedCustomer)}
                  className="py-2 px-3 border border-slate-200 text-xs font-medium text-slate-700 rounded-lg hover:bg-slate-50"
                >
                  {t('action_edit')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCustomer(selectedCustomer.id);
                    setSelectedId(null);
                    onNotify(pick('Client supprimé.', 'Voafafa ny mpanjifa.'));
                  }}
                  className="p-2 border border-slate-200 text-slate-400 hover:text-rose-600 rounded-lg"
                  aria-label={t('action_delete')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 text-xs text-slate-600 border-t border-slate-100 pt-4">
                <p>
                  <strong className="text-slate-800">{pick('Tél. :', 'Finday :')}</strong>{' '}
                  <span className="font-mono">{selectedCustomer.phone}</span>
                </p>
                <p>
                  <strong className="text-slate-800">{pick('Adresse :', 'Adiresy :')}</strong>{' '}
                  {selectedCustomer.district}, {selectedCustomer.city}
                </p>
                {selectedCustomer.note && <p>{selectedCustomer.note}</p>}
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2">
                <h3 className="text-xs font-semibold text-slate-700">
                  {pick('Historique', 'Tantara')} ({selectedCustomer.orders.length})
                </h3>
                {selectedCustomer.orders.map((o) => {
                  const stMeta = getOrderStatusMeta(o.status, lang);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(null);
                        onSelectOrder(o);
                      }}
                      className="w-full py-2.5 border-b border-slate-100 flex items-center justify-between text-left hover:bg-slate-50 text-xs"
                    >
                      <div>
                        <p className="font-mono text-slate-800">{o.reference}</p>
                        <p className={stMeta.colorClass}>
                          {formatDateShort(o.createdAt)} · {stMeta.label}
                        </p>
                      </div>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatAr(getOrderTotal(o))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Add/Edit */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {editing
                  ? pick('Modifier client', 'Hanova mpanjifa')
                  : pick('Nouveau client', 'Mpanjifa vaovao')}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label={t('action_close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {pick('Nom complet *', 'Anarana feno *')}
                </span>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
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
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="034 XX XXX XX"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Canal favori', 'Fantsona mahazatra')}
                  </span>
                  <select
                    value={preferredChannel}
                    onChange={(e) => setPreferredChannel(e.target.value as SocialChannel)}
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
                    {pick('Pseudo / lien social', 'Solon’anarana / kaonty')}
                  </span>
                  <input
                    type="text"
                    value={socialHandle}
                    onChange={(e) => setSocialHandle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Quartier', 'Fokontany / toerana')}
                  </span>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {pick('Note interne', 'Fanamarihana anatiny')}
                </span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>
            <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm text-slate-600"
              >
                {t('action_cancel')}
              </button>
              <button type="submit" className="px-5 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg">
                {t('action_save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

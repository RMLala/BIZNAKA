import { useMemo, useState } from 'react';
import { Copy, Plus, Search, X } from 'lucide-react';
import type { BiznakaState, Customer, SocialChannel } from '../types/biznaka';
import { CHANNEL_LABELS, formatAr, getOrderTotal } from '../lib/format';

interface CustomersViewProps {
  state: BiznakaState;
  onAddCustomer: (customer: Customer) => void;
  onNotify: (msg: string) => void;
}

export function CustomersView({ state, onAddCustomer, onNotify }: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<SocialChannel | 'tous'>('tous');
  const [modalOpen, setModalOpen] = useState(false);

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
      { count: number; delivered: number; cancelled: number; spent: number }
    >();
    for (const order of state.orders) {
      const key = order.customerPhone.replace(/\s+/g, '');
      const current = byPhone.get(key) || { count: 0, delivered: 0, cancelled: 0, spent: 0 };
      current.count += 1;
      if (order.status === 'annulee') {
        current.cancelled += 1;
      } else {
        current.spent += getOrderTotal(order);
        if (order.status === 'livree') current.delivered += 1;
      }
      byPhone.set(key, current);
    }

    const q = search.trim().toLowerCase();
    return state.customers
      .map((c) => {
        const stats = byPhone.get(c.phone.replace(/\s+/g, '')) || {
          count: 0,
          delivered: 0,
          cancelled: 0,
          spent: 0,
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
      .sort((a, b) => b.spent - a.spent);
  }, [state.customers, state.orders, search, channelFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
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
    setModalOpen(false);
    setName('');
    setPhone('');
    setSocialHandle('');
    setDistrict('');
    setNote('');
    onNotify('Client ajouté au répertoire.');
  };

  const handleCopyPhone = async (p: string) => {
    try {
      await navigator.clipboard.writeText(p);
      onNotify(`Numéro ${p} copié.`);
    } catch {
      onNotify('Copie impossible.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Clients & fidélité</h1>
          <p className="mt-1 text-sm text-slate-500">
            Historique d’achat, canal favori et fiabilité des commandes par client.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Nouveau client
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher nom, téléphone, ville..."
            className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full focus:outline-none focus:border-[#0F4C3A]"
          />
        </div>
        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value as SocialChannel | 'tous')}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
        >
          <option value="tous">Tous les canaux</option>
          {(Object.keys(CHANNEL_LABELS) as SocialChannel[]).map((ch) => (
            <option key={ch} value={ch}>
              {CHANNEL_LABELS[ch]}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-5">Client</th>
                <th className="py-3 px-4">Téléphone</th>
                <th className="py-3 px-4">Canal favori</th>
                <th className="py-3 px-4">Zone</th>
                <th className="py-3 px-4 text-right">Commandes</th>
                <th className="py-3 px-5 text-right">Total dépensé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {enrichedCustomers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3.5 px-5">
                    <p className="font-medium text-slate-900 whitespace-nowrap">{c.name}</p>
                    {c.socialHandle && (
                      <p className="text-xs text-slate-500 whitespace-nowrap">{c.socialHandle}</p>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(c.phone)}
                      className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 hover:text-[#0F4C3A] tabular-nums"
                    >
                      {c.phone}
                      <Copy className="w-3 h-3 opacity-60" />
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {CHANNEL_LABELS[c.preferredChannel]}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {c.district ? `${c.district}, ` : ''}
                    {c.city}
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs tabular-nums whitespace-nowrap">
                    <span className="font-medium text-slate-900">{c.count}</span>
                    {c.cancelled > 0 && (
                      <span className="ml-1.5 text-rose-600">({c.cancelled} ann.)</span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono font-medium text-slate-900 whitespace-nowrap tabular-nums">
                    {formatAr(c.spent)}
                  </td>
                </tr>
              ))}
              {enrichedCustomers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                    Aucun client trouvé.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Nouveau client</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Nom complet *</span>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Téléphone *</span>
                <input
                  required
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="034 XX XXX XX"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Canal favori</span>
                  <select
                    value={preferredChannel}
                    onChange={(e) => setPreferredChannel(e.target.value as SocialChannel)}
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
                  <span className="text-xs font-medium text-slate-700">Pseudo / lien social</span>
                  <input
                    type="text"
                    value={socialHandle}
                    onChange={(e) => setSocialHandle(e.target.value)}
                    placeholder="@compte"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Ville</span>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Quartier</span>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Note interne</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm text-slate-600"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

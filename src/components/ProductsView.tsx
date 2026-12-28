import { useMemo, useState } from 'react';
import {
  Copy,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BiznakaState, Product, SocialChannel } from '../types/biznaka';
import { CHANNEL_LABELS, buildSocialCaption, formatAr } from '../lib/format';

interface ProductsViewProps {
  state: BiznakaState;
  onAddProduct: (product: Product) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onNotify: (msg: string) => void;
}

export function ProductsView({
  state,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onNotify,
}: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('toutes');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Maroquinerie');
  const [variant, setVariant] = useState('');
  const [costAr, setCostAr] = useState(30000);
  const [priceAr, setPriceAr] = useState(65000);
  const [stock, setStock] = useState(10);
  const [minStock, setMinStock] = useState(4);
  const [description, setDescription] = useState('');

  const categories = useMemo(() => {
    const set = new Set(state.products.map((p) => p.category));
    return ['toutes', ...Array.from(set)];
  }, [state.products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      if (categoryFilter !== 'toutes' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [state.products, search, categoryFilter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSku(`BZ-NEW-${state.products.length + 1}`);
    setCategory('Mode');
    setVariant('Standard');
    setCostAr(30000);
    setPriceAr(65000);
    setStock(10);
    setMinStock(4);
    setDescription('');
    setCreating(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku);
    setCategory(p.category);
    setVariant(p.variant);
    setCostAr(p.costAr);
    setPriceAr(p.priceAr);
    setStock(p.stock);
    setMinStock(p.minStock);
    setDescription(p.description);
    setCreating(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      onUpdateProduct({
        ...editing,
        name: name.trim(),
        sku: sku.trim(),
        category: category.trim(),
        variant: variant.trim(),
        costAr: Number(costAr) || 0,
        priceAr: Number(priceAr) || 0,
        stock: Math.max(0, Number(stock) || 0),
        minStock: Math.max(0, Number(minStock) || 0),
        description: description.trim(),
      });
      onNotify('Produit mis à jour.');
    } else {
      onAddProduct({
        id: `p-${Date.now()}`,
        sku: sku.trim() || `BZ-${Date.now().toString().slice(-4)}`,
        name: name.trim(),
        category: category.trim() || 'Général',
        variant: variant.trim(),
        costAr: Number(costAr) || 0,
        priceAr: Number(priceAr) || 0,
        stock: Math.max(0, Number(stock) || 0),
        minStock: Math.max(0, Number(minStock) || 0),
        channels: ['facebook', 'whatsapp', 'instagram'] as SocialChannel[],
        active: true,
        description: description.trim(),
        createdAt: new Date().toISOString(),
      });
      onNotify('Produit ajouté au catalogue.');
    }
    setCreating(false);
  };

  const handleCopyCaption = async (p: Product) => {
    try {
      await navigator.clipboard.writeText(buildSocialCaption(p, state.settings));
      onNotify(`Texte de publication copié pour « ${p.name} ».`);
    } catch {
      onNotify('Copie impossible.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Catalogue & stock</h1>
          <p className="mt-1 text-sm text-slate-500">
            Suivez vos marges en Ariary, vos stocks critiques et vos légendes prêtes à publier.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Ajouter un produit
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 capitalize ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'toutes' ? 'Toutes' : cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom ou SKU..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full sm:w-56 focus:outline-none focus:border-[#0F4C3A]"
            />
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Grille
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Table
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((p) => {
            const margin = p.priceAr - p.costAr;
            const marginPct = p.priceAr > 0 ? Math.round((margin / p.priceAr) * 100) : 0;
            const isLow = p.stock <= p.minStock;

            return (
              <div
                key={p.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden relative">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-[#ECF4F1] text-[#0F4C3A] p-6 text-center">
                        <Package className="w-8 h-8 opacity-60 mb-2" />
                        <span className="text-xs font-medium">{p.category}</span>
                        <span className="text-[11px] opacity-70 mt-0.5 font-mono">{p.sku}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500">
                          {p.category} · <span className="font-mono">{p.sku}</span>
                        </p>
                        <h3 className="mt-0.5 text-base font-semibold text-slate-900">{p.name}</h3>
                        <p className="text-xs text-slate-500">{p.variant}</p>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-slate-100">
                      <span className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                        {formatAr(p.priceAr)}
                      </span>
                      <span className="text-xs text-emerald-700 font-mono tabular-nums">
                        +{formatAr(margin)} ({marginPct}%)
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={isLow ? 'font-medium text-amber-700 tabular-nums' : 'text-slate-600 tabular-nums'}>
                        Stock : {p.stock} {isLow ? '(bas)' : 'unités'}
                      </span>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateProduct({ ...p, stock: Math.max(0, p.stock - 1) })}
                          className="w-7 h-7 flex items-center justify-center rounded border border-slate-200 hover:bg-slate-50"
                          aria-label="Retirer 1"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateProduct({ ...p, stock: p.stock + 1 })}
                          className="w-7 h-7 flex items-center justify-center rounded border border-slate-200 hover:bg-slate-50"
                          aria-label="Ajouter 1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyCaption(p)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C3A] hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copier légende post
                  </button>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="text-slate-600 hover:text-slate-900 font-medium"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteProduct(p.id);
                        onNotify('Produit supprimé.');
                      }}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-5">Produit</th>
                  <th className="py-3 px-4">Canaux</th>
                  <th className="py-3 px-4 text-right">Coût</th>
                  <th className="py-3 px-4 text-right">Prix vente</th>
                  <th className="py-3 px-4 text-right">Marge</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((p) => {
                  const margin = p.priceAr - p.costAr;
                  const isLow = p.stock <= p.minStock;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500 font-mono">{p.sku} · {p.category}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        {p.channels.map((c) => CHANNEL_LABELS[c]).join(' · ')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatAr(p.costAr)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatAr(p.priceAr)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {formatAr(margin)}
                      </td>
                      <td className={`py-3.5 px-4 text-right font-mono text-xs tabular-nums ${isLow ? 'text-amber-700 font-semibold' : 'text-slate-700'}`}>
                        {p.stock}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-3 text-xs">
                        <button
                          type="button"
                          onClick={() => handleCopyCaption(p)}
                          className="text-[#0F4C3A] font-medium hover:underline"
                        >
                          Légende
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="text-slate-600 font-medium hover:text-slate-900"
                        >
                          Modifier
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Add/Edit */}
      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg bg-white rounded-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? 'Modifier le produit' : 'Nouveau produit'}
              </h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Nom du produit *</span>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Code SKU</span>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Catégorie</span>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Variante (taille, couleur)</span>
                <input
                  type="text"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Coût (Ar)</span>
                  <input
                    type="number"
                    min={0}
                    value={costAr}
                    onChange={(e) => setCostAr(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Vente (Ar)</span>
                  <input
                    type="number"
                    min={0}
                    value={priceAr}
                    onChange={(e) => setPriceAr(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Stock</span>
                  <input
                    type="number"
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Alerte</span>
                  <input
                    type="number"
                    min={0}
                    value={minStock}
                    onChange={(e) => setMinStock(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Description courte (réseaux sociaux)</span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
              >
                {editing ? 'Enregistrer' : 'Ajouter'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

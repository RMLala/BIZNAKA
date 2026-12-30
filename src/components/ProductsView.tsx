import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  ImagePlus,
  Minus,
  Package,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BiznakaState,
  Product,
  ProductCategory,
  ProductItemType,
  SocialChannel,
  Supplier,
} from '../types/biznaka';
import {
  buildSocialCaption,
  exportToCsv,
  formatAr,
  getChannelLabel,
  getOriginLabel,
} from '../lib/format';
import { useI18n } from '../lib/i18n';
import { compressProductImage } from '../lib/image';

interface ProductsViewProps {
  state: BiznakaState;
  initialLowStockOnly?: boolean;
  onAddProduct: (product: Product) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onAddCategory: (cat: ProductCategory) => void;
  onUpdateCategory: (cat: ProductCategory) => void;
  onDeleteCategory: (catId: string) => void;
  onAddSupplier?: (supplier: Supplier) => void;
  onNotify: (msg: string) => void;
}

export function ProductsView({
  state,
  initialLowStockOnly = false,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onAddSupplier,
  onNotify,
}: ProductsViewProps) {
  const { t, lang, pick } = useI18n();
  const [search, setSearch] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState<'tous' | ProductItemType>('tous');
  const [categoryFilter, setCategoryFilter] = useState('toutes');
  const [supplierFilter, setSupplierFilter] = useState('tous');
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStockOnly);
  const [sortBy, setSortBy] = useState<'name' | 'price' | 'stock' | 'margin'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);

  // Category manager modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [itemType, setItemType] = useState<ProductItemType>('bien');
  const [serviceDuration, setServiceDuration] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState(state.categories[0]?.name || 'Général');
  const [variant, setVariant] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [costAr, setCostAr] = useState(30000);
  const [priceAr, setPriceAr] = useState(65000);
  const [wholesalePriceAr, setWholesalePriceAr] = useState<number>(0);
  const [wholesaleMinQty, setWholesaleMinQty] = useState<number>(5);
  const [stock, setStock] = useState(10);
  const [minStock, setMinStock] = useState(4);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [imageInfo, setImageInfo] = useState<string | null>(null);
  const [imageSizeKb, setImageSizeKb] = useState<number | undefined>(undefined);
  const [compressing, setCompressing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Inline quick-create states inside product modal
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickSupOpen, setQuickSupOpen] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [quickSupOrigin, setQuickSupOrigin] = useState<'madagascar' | 'chine' | 'autre_import'>('chine');

  const categoryNames = useMemo(() => {
    const set = new Set<string>(state.categories.map((c) => c.name));
    state.products.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [state.categories, state.products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products
      .filter((p) => {
        const kind: ProductItemType = p.itemType === 'service' ? 'service' : 'bien';
        if (itemTypeFilter !== 'tous' && kind !== itemTypeFilter) return false;
        if (categoryFilter !== 'toutes' && p.category !== categoryFilter) return false;
        if (supplierFilter !== 'tous' && p.supplierId !== supplierFilter) return false;
        if (lowStockOnly && (kind === 'service' || p.stock > p.minStock)) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.variant.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
        else if (sortBy === 'price') cmp = a.priceAr - b.priceAr;
        else if (sortBy === 'stock') cmp = a.stock - b.stock;
        else cmp = (a.priceAr - a.costAr) - (b.priceAr - b.costAr);
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [state.products, search, itemTypeFilter, categoryFilter, supplierFilter, lowStockOnly, sortBy, sortDir]);

  const toggleSort = (col: 'name' | 'price' | 'stock' | 'margin') => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir(col === 'name' ? 'asc' : 'desc');
    }
  };

  const openCreate = () => {
    const defaultType: ProductItemType =
      state.settings.businessActivity === 'services' ? 'service' : 'bien';
    setEditing(null);
    setName('');
    setItemType(defaultType);
    setServiceDuration('');
    setSku(
      defaultType === 'service'
        ? `BZ-SRV-${state.products.length + 1}`
        : `BZ-NEW-${state.products.length + 1}`,
    );
    setCategory(
      defaultType === 'service'
        ? 'Services & Prestations'
        : state.categories[0]?.name || 'Général',
    );
    setVariant(
      defaultType === 'service'
        ? pick('Prestation standard', 'Tolotra mahazatra')
        : 'Standard',
    );
    setSupplierId(defaultType === 'service' ? '' : state.suppliers[0]?.id || '');
    setCostAr(defaultType === 'service' ? 0 : 30000);
    setPriceAr(defaultType === 'service' ? 50000 : 65000);
    setWholesalePriceAr(0);
    setWholesaleMinQty(5);
    setStock(defaultType === 'service' ? 0 : 10);
    setMinStock(defaultType === 'service' ? 0 : 4);
    setDescription('');
    setImageUrl(undefined);
    setImageInfo(null);
    setImageSizeKb(undefined);
    setCreating(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setItemType(p.itemType === 'service' ? 'service' : 'bien');
    setServiceDuration(p.serviceDuration || '');
    setSku(p.sku);
    setCategory(p.category);
    setVariant(p.variant);
    setSupplierId(p.supplierId || '');
    setCostAr(p.costAr);
    setPriceAr(p.priceAr);
    setWholesalePriceAr(p.wholesalePriceAr || 0);
    setWholesaleMinQty(p.wholesaleMinQty || 5);
    setStock(p.stock);
    setMinStock(p.minStock);
    setDescription(p.description);
    setImageUrl(p.imageUrl);
    setImageSizeKb(p.imageSizeKb);
    setImageInfo(
      p.imageSizeKb ? `${pick('Compressée', 'Voahena')} : ${p.imageSizeKb} Ko` : null,
    );
    setCreating(true);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const result = await compressProductImage(file, 520, 0.68);
      setImageUrl(result.dataUrl);
      setImageSizeKb(result.compressedKb);
      setImageInfo(
        `${result.originalKb} Ko → ${result.compressedKb} Ko (${result.width}×${result.height}px)`,
      );
      onNotify(
        pick(
          `Image compressée (${result.compressedKb} Ko).`,
          `Voahena ny sary (${result.compressedKb} Ko).`,
        ),
      );
    } catch {
      onNotify(
        pick('Impossible de compresser cette image.', 'Tsy azo ahena ity sary ity.'),
      );
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const isService = itemType === 'service';
    if (editing) {
      onUpdateProduct({
        ...editing,
        name: name.trim(),
        itemType,
        serviceDuration: isService ? serviceDuration.trim() : undefined,
        sku: sku.trim(),
        category: category.trim(),
        variant: variant.trim(),
        supplierId: isService ? undefined : supplierId || undefined,
        costAr: Number(costAr) || 0,
        priceAr: Number(priceAr) || 0,
        wholesalePriceAr: Number(wholesalePriceAr) > 0 ? Number(wholesalePriceAr) : undefined,
        wholesaleMinQty: Number(wholesaleMinQty) > 0 ? Number(wholesaleMinQty) : 5,
        stock: isService ? 0 : Math.max(0, Number(stock) || 0),
        minStock: isService ? 0 : Math.max(0, Number(minStock) || 0),
        imageUrl,
        imageSizeKb,
        description: description.trim(),
      });
      onNotify(
        isService
          ? pick('Service mis à jour.', 'Voaova ny serivisy.')
          : pick('Produit mis à jour.', 'Voaova ny vokatra.'),
      );
    } else {
      onAddProduct({
        id: `p-${Date.now()}`,
        sku: sku.trim() || `BZ-${Date.now().toString().slice(-4)}`,
        name: name.trim(),
        itemType,
        serviceDuration: isService ? serviceDuration.trim() : undefined,
        category: category.trim() || (isService ? 'Services & Prestations' : 'Général'),
        variant: variant.trim(),
        supplierId: isService ? undefined : supplierId || undefined,
        costAr: Number(costAr) || 0,
        priceAr: Number(priceAr) || 0,
        wholesalePriceAr: Number(wholesalePriceAr) > 0 ? Number(wholesalePriceAr) : undefined,
        wholesaleMinQty: Number(wholesaleMinQty) > 0 ? Number(wholesaleMinQty) : 5,
        stock: isService ? 0 : Math.max(0, Number(stock) || 0),
        minStock: isService ? 0 : Math.max(0, Number(minStock) || 0),
        imageUrl,
        imageSizeKb,
        channels: ['facebook', 'whatsapp', 'instagram'] as SocialChannel[],
        active: true,
        description: description.trim(),
        createdAt: new Date().toISOString(),
      });
      onNotify(
        isService
          ? pick('Service ajouté au catalogue.', 'Tafiditra ao amin’ny lisitra ny serivisy.')
          : pick('Produit ajouté au catalogue.', 'Tafiditra ao amin’ny lisitra ny vokatra.'),
      );
    }
    setCreating(false);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    if (editingCatId) {
      const existing = state.categories.find((c) => c.id === editingCatId);
      if (existing) {
        onUpdateCategory({ ...existing, name: newCatName.trim(), description: newCatDesc.trim() });
        onNotify(pick('Catégorie modifiée.', 'Voaova ny sokajy.'));
      }
    } else {
      onAddCategory({
        id: `cat-${Date.now()}`,
        name: newCatName.trim(),
        description: newCatDesc.trim(),
      });
      onNotify(pick('Catégorie ajoutée.', 'Niampy ny sokajy.'));
    }
    setNewCatName('');
    setNewCatDesc('');
    setEditingCatId(null);
  };

  const handleCopyCaption = async (p: Product) => {
    try {
      await navigator.clipboard.writeText(buildSocialCaption(p, state.settings));
      onNotify(
        pick(
          `Texte de publication copié pour « ${p.name} ».`,
          `Nadika ny lahatsoratra famoahana ho an’ny « ${p.name} ».`,
        ),
      );
    } catch {
      onNotify(pick('Copie impossible.', 'Tsy azo nadika.'));
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      `biznaka-catalogue-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'SKU',
        pick('Produit', 'Vokatra'),
        pick('Catégorie', 'Sokajy'),
        pick('Variante', 'Karazana'),
        `${pick('Coût', 'Mason-karena')} (Ar)`,
        `${pick('Prix', 'Vidiny')} (Ar)`,
        `${pick('Marge', 'Tombony')} (Ar)`,
        pick('Stock', 'Tahiry'),
      ],
      filtered.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.variant,
        p.costAr,
        p.priceAr,
        p.priceAr - p.costAr,
        p.stock,
      ]),
    );
    onNotify(
      pick(
        'Catalogue exporté en CSV.',
        'Navoaka ho rakitra CSV ny lisitry ny vokatra.',
      ),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t('nav_products')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {pick(
              'Photos compressées automatiquement, catégories personnalisables, fournisseurs et marges en Ariary.',
              'Sary ahena ho azy, sokajy azo ovaina, mpamatsy ary tombombarotra amin’ny Ariary (Ar).',
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 bg-white text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Tag className="w-3.5 h-3.5" />
            {pick('Catégories', 'Sokajy')} ({state.categories.length})
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {pick('Ajouter un produit', 'Hanampy vokatra')}
          </button>
        </div>
      </div>

      {/* Filters & Sorting — type bar separated from categories so nothing clips on small phones */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 max-w-full">
            {(
              [
                { id: 'tous' as const, label: pick('Tous', 'Rehetra') },
                { id: 'bien' as const, label: pick('Biens', 'Entana') },
                { id: 'service' as const, label: pick('Services', 'Serivisy') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setItemTypeFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  itemTypeFilter === opt.id
                    ? 'bg-white text-[#0F4C3A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {pick('Grille', 'Karatra')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {pick('Table', 'Tabilao')}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
          {['toutes', ...categoryNames].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'toutes' ? pick('Toutes', 'Rehetra') : cat}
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
              placeholder={pick('Nom, SKU, variante...', 'Anarana, SKU, karazana...')}
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full focus:outline-none focus:border-[#0F4C3A]"
            />
          </div>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="tous">{pick('Tous fournisseurs', 'Mpamatsy rehetra')}</option>
            {state.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [col, dir] = e.target.value.split(':') as [typeof sortBy, typeof sortDir];
              setSortBy(col);
              setSortDir(dir);
            }}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="name:asc">{pick('Tri : Nom (A–Z)', 'Alahatra : Anarana (A–Z)')}</option>
            <option value="price:desc">{pick('Tri : Prix décroissant', 'Alahatra : Vidiny ambony')}</option>
            <option value="price:asc">{pick('Tri : Prix croissant', 'Alahatra : Vidiny ambany')}</option>
            <option value="margin:desc">{pick('Tri : Meilleure marge', 'Alahatra : Tombony ambony')}</option>
            <option value="stock:asc">{pick('Tri : Stock le plus bas', 'Alahatra : Tahiry kely')}</option>
          </select>
          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              lowStockOnly
                ? 'border-amber-600 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {pick('Stock critique uniquement', 'Tahiry kely ihany')}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-[#0F4C3A] ml-auto"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((p) => {
            const margin = p.priceAr - p.costAr;
            const marginPct = p.priceAr > 0 ? Math.round((margin / p.priceAr) * 100) : 0;
            const isService = p.itemType === 'service';
            const isLow = !isService && p.stock <= p.minStock;
            const sup = state.suppliers.find((s) => s.id === p.supplierId);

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
                    <div>
                      <p className="text-xs text-slate-500">
                        {p.category} · <span className="font-mono">{p.sku}</span>
                      </p>
                      <h3 className="mt-0.5 text-base font-semibold text-slate-900">{p.name}</h3>
                      <p className="text-xs text-slate-500">
                        {p.variant}
                        {sup ? ` · ${sup.name}` : ''}
                      </p>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-slate-100">
                      <div>
                        <span className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                          {formatAr(p.priceAr)}
                        </span>
                        {p.wholesalePriceAr ? (
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {pick('Gros', 'Am-bongadiny')} : {formatAr(p.wholesalePriceAr)} (
                            {pick(`dès ${p.wholesaleMinQty || 5}`, `manomboka ${p.wholesaleMinQty || 5}`)})
                          </p>
                        ) : null}
                      </div>
                      <span className="text-xs text-emerald-700 font-mono tabular-nums">
                        +{formatAr(margin)} ({marginPct}%)
                      </span>
                    </div>

                    {isService ? (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#0F4C3A]">
                          {t('item_service')}
                          {p.serviceDuration ? ` · ${p.serviceDuration}` : ''}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {pick('Sans stock', 'Tsy misy tahiry')}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={
                            isLow ? 'font-medium text-amber-700 tabular-nums' : 'text-slate-600 tabular-nums'
                          }
                        >
                          {pick('Stock', 'Tahiry')} : {p.stock}{' '}
                          {isLow ? pick('(critique)', '(kely loatra)') : pick('unités', 'singa')}
                          {p.imageSizeKb ? ` · ${p.imageSizeKb} Ko` : ''}
                        </span>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onUpdateProduct({ ...p, stock: Math.max(0, p.stock - 1) })}
                            className="w-7 h-7 flex items-center justify-center rounded border border-slate-200 hover:bg-slate-50"
                            aria-label={pick('Retirer 1', 'Hiala 1')}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateProduct({ ...p, stock: p.stock + 1 })}
                            className="w-7 h-7 flex items-center justify-center rounded border border-slate-200 hover:bg-slate-50"
                            aria-label={pick('Ajouter 1', 'Hanampy 1')}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyCaption(p)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C3A] hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {pick('Copier légende post', 'Adika ny lahatsoratra')}
                  </button>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="text-slate-600 hover:text-slate-900 font-medium"
                    >
                      {t('action_edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteProduct(p.id);
                        onNotify(pick('Produit supprimé.', 'Voafafa ny vokatra.'));
                      }}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label={t('action_delete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="md:col-span-2 xl:col-span-3 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              {pick('Aucun produit ou service trouvé.', 'Tsy misy vokatra na serivisy hita.')}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-5">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      {pick('Produit', 'Vokatra')}
                      {sortBy === 'name' &&
                        (sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                    </button>
                  </th>
                  <th className="py-3 px-4">{pick('Fournisseur', 'Mpamatsy')}</th>
                  <th className="py-3 px-4">{pick('Canaux', 'Fantsona')}</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('price')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      {pick('Prix vente', 'Vidiny amidy')}
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('margin')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      {pick('Marge', 'Tombony')}
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('stock')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      {pick('Stock', 'Tahiry')}
                    </button>
                  </th>
                  <th className="py-3 px-5 text-right">{pick('Action', 'Hetsika')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((p) => {
                  const margin = p.priceAr - p.costAr;
                  const isLow = p.itemType !== 'service' && p.stock <= p.minStock;
                  const sup = state.suppliers.find((s) => s.id === p.supplierId);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {p.sku} · {p.category}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">{sup?.name || '—'}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        {p.channels.map((c) => getChannelLabel(c, lang)).join(' · ')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatAr(p.priceAr)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {formatAr(margin)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono text-xs tabular-nums ${
                          isLow ? 'text-amber-700 font-semibold' : 'text-slate-700'
                        }`}
                      >
                        {p.itemType === 'service' ? pick('Service', 'Serivisy') : p.stock}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-3 text-xs">
                        <button
                          type="button"
                          onClick={() => handleCopyCaption(p)}
                          className="text-[#0F4C3A] font-medium hover:underline"
                        >
                          {pick('Légende', 'Lahatsoratra')}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="text-slate-600 font-medium hover:text-slate-900"
                        >
                          {t('action_edit')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      {pick('Aucun produit ou service trouvé.', 'Tsy misy vokatra na serivisy hita.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Add/Edit Product with Image Compression */}
      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                {editing
                  ? pick('Modifier l’article', 'Hanova ny vokatra')
                  : pick('Nouvel article', 'Vokatra vaovao')}
              </h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label={t('action_close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {/* Compressed Image Upload */}
              <div className="flex items-center gap-4">
                <div className="w-24 h-20 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt={pick('Aperçu produit', 'Topi-maso ny sary')}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Package className="w-6 h-6 text-slate-400" />
                  )}
                </div>
                <div className="space-y-1.5 flex-1">
                  <button
                    type="button"
                    disabled={compressing}
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#0F4C3A]" />
                    {compressing
                      ? pick('Compression...', 'Mampihena ny sary...')
                      : pick('Importer & compresser une photo', 'Hampiditra & hampihena sary')}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    {imageInfo ||
                      pick(
                        'Redimensionnement auto 520px · JPEG léger (~20–55 Ko) pour synchro rapide.',
                        'Ovaina ho azy ho 520px · JPEG maivana (~20–55 Ko) mba halaky ny synchro.',
                      )}
                  </p>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl(undefined);
                        setImageInfo(null);
                        setImageSizeKb(undefined);
                      }}
                      className="text-[11px] text-rose-600 hover:underline"
                    >
                      {pick('Retirer l’image', 'Esory ny sary')}
                    </button>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImagePick}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Item type: Bien physique vs Service */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  {pick('Type d’élément', 'Karazana')}
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setItemType('bien')}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                      itemType === 'bien'
                        ? 'bg-white text-[#0F4C3A] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('item_bien')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemType('service')}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                      itemType === 'service'
                        ? 'bg-white text-[#0F4C3A] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('item_service')}
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {itemType === 'service'
                    ? pick('Nom du service / prestation *', 'Anaran’ny serivisy / asa *')
                    : pick('Nom du produit *', 'Anaran’ny vokatra *')}
                </span>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Code SKU', 'Kaody SKU')}
                  </span>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </label>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">
                      {pick('Catégorie', 'Sokajy')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickCatOpen((v) => !v)}
                      className="text-[11px] font-medium text-[#0F4C3A] hover:underline"
                    >
                      {quickCatOpen ? t('action_close') : pick('+ Nouvelle', '+ Vaovao')}
                    </button>
                  </div>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {categoryNames.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  {quickCatOpen && (
                    <div className="mt-1.5 flex gap-1.5">
                      <input
                        type="text"
                        value={quickCatName}
                        onChange={(e) => setQuickCatName(e.target.value)}
                        placeholder={pick('Nom catégorie', 'Anaran’ny sokajy')}
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = quickCatName.trim();
                          if (!trimmed) return;
                          onAddCategory({
                            id: `cat-${Date.now()}`,
                            name: trimmed,
                            description: '',
                          });
                          setCategory(trimmed);
                          setQuickCatName('');
                          setQuickCatOpen(false);
                          onNotify(
                            pick(
                              `Catégorie « ${trimmed} » ajoutée et sélectionnée.`,
                              `Tafiditra sy voafidy ny sokajy « ${trimmed} ».`,
                            ),
                          );
                        }}
                        className="px-2.5 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg whitespace-nowrap"
                      >
                        {pick('Créer', 'Forony')}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Variante', 'Karazana / refy')}
                  </span>
                  <input
                    type="text"
                    value={variant}
                    onChange={(e) => setVariant(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                {itemType !== 'service' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700">
                        {pick('Fournisseur', 'Mpamatsy')}
                      </span>
                      {onAddSupplier && (
                        <button
                          type="button"
                          onClick={() => setQuickSupOpen((v) => !v)}
                          className="text-[11px] font-medium text-[#0F4C3A] hover:underline"
                        >
                          {quickSupOpen ? t('action_close') : pick('+ Nouveau', '+ Vaovao')}
                        </button>
                      )}
                    </div>
                    <select
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    >
                      <option value="">{pick('Non assigné', 'Tsy voatondro')}</option>
                      {state.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    {quickSupOpen && onAddSupplier && (
                      <div className="mt-1.5 space-y-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200">
                        <input
                          type="text"
                          value={quickSupName}
                          onChange={(e) => setQuickSupName(e.target.value)}
                          placeholder={pick('Nom fournisseur *', 'Anaran’ny mpamatsy *')}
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
                            <option value="chine">{getOriginLabel('chine', lang)}</option>
                            <option value="madagascar">{getOriginLabel('madagascar', lang)}</option>
                            <option value="autre_import">{getOriginLabel('autre_import', lang)}</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = quickSupName.trim();
                              if (!trimmed) return;
                              const sup: Supplier = {
                                id: `s-${Date.now()}`,
                                name: trimmed,
                                origin: quickSupOrigin,
                                city: quickSupOrigin === 'chine' ? 'Guangzhou' : 'Antananarivo',
                                country: quickSupOrigin === 'chine' ? 'Chine' : 'Madagascar',
                                contactName: '',
                                phone: '',
                                channelHandle: '',
                                currency: quickSupOrigin === 'chine' ? 'CNY' : 'MGA',
                                leadTimeDays: quickSupOrigin === 'chine' ? 20 : 2,
                                note: '',
                                createdAt: new Date().toISOString(),
                              };
                              onAddSupplier(sup);
                              setSupplierId(sup.id);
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
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Coût (Ar)', 'Mason-karena (Ar)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={costAr}
                    onChange={(e) => setCostAr(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Vente (Ar)', 'Vidiny (Ar)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={priceAr}
                    onChange={(e) => setPriceAr(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                {itemType === 'service' ? (
                  <label className="block space-y-1 col-span-2">
                    <span className="text-xs font-medium text-slate-700">
                      {pick('Durée / unité', 'Faharetany / refy')}
                    </span>
                    <input
                      type="text"
                      value={serviceDuration}
                      onChange={(e) => setServiceDuration(e.target.value)}
                      placeholder={pick('Ex : Séance 2 h, Sous 24 h, Forfait', 'Oh : Adiny 2, 24 ora, Forfait')}
                      className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </label>
                ) : (
                  <>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">
                        {pick('Stock', 'Tahiry')}
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={stock}
                        onChange={(e) => setStock(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">
                        {pick('Alerte', 'Fampitandremana')}
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={minStock}
                        onChange={(e) => setMinStock(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                      />
                    </label>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Prix de gros (Ar, optionnel)', 'Vidiny am-bongadiny (Ar)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={wholesalePriceAr}
                    onChange={(e) => setWholesalePriceAr(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    {pick('Quantité min. gros', 'Isa farafahakeliny')}
                  </span>
                  <input
                    type="number"
                    min={2}
                    value={wholesaleMinQty}
                    onChange={(e) => setWholesaleMinQty(Math.max(2, Number(e.target.value) || 2))}
                    className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {pick('Description réseaux sociaux', 'Famaritana ho an’ny tambajotra sosialy')}
                </span>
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
                {t('action_cancel')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C]"
              >
                {editing ? t('action_save') : t('action_add')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Categories CRUD Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/40 backdrop-blur-[1px]">
          <div className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {pick('Personnaliser les catégories', 'Hamboatra ny sokajy')}
              </h2>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="p-1.5 text-slate-500"
                aria-label={t('action_close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              <form onSubmit={handleSaveCategory} className="space-y-3">
                <input
                  required
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder={pick(
                    'Nom de la catégorie (ex. High-tech, Bijoux)',
                    'Anaran’ny sokajy (oh. High-tech, Firavaka)',
                  )}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder={pick('Description courte (optionnel)', 'Famaritana fohy (safidy)')}
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg whitespace-nowrap"
                  >
                    {editingCatId ? t('action_edit') : t('action_add')}
                  </button>
                </div>
              </form>

              <div className="divide-y divide-slate-100 border-t border-slate-100 max-h-64 overflow-y-auto">
                {state.categories.map((cat) => (
                  <div key={cat.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{cat.name}</p>
                      {cat.description && (
                        <p className="text-xs text-slate-500 truncate">{cat.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setNewCatName(cat.name);
                          setNewCatDesc(cat.description);
                        }}
                        className="text-slate-600 hover:text-[#0F4C3A]"
                      >
                        {t('action_edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCategory(cat.id);
                          onNotify(pick('Catégorie supprimée.', 'Voafafa ny sokajy.'));
                        }}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label={t('action_delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

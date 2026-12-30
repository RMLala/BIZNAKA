import type {
  AppTheme,
  DeliveryMode,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  PurchaseOrder,
  PurchaseStatus,
  SaleType,
  ShopSettings,
  SocialChannel,
  TreasuryCategory,
} from '../types/biznaka';

export const THEME_OPTIONS: Array<{
  id: AppTheme;
  label: string;
  description: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'emerald',
    label: 'Émeraude Royal',
    description: 'Clair exécutif · Vert Madagascar & Or',
    swatches: ['#F5F6F7', '#0F4C3A', '#C27A14'],
  },
  {
    id: 'obsidian',
    label: 'Obsidienne Or',
    description: 'Mode sombre luxe · Ardoise & Champagne',
    swatches: ['#0B1117', '#D49A3A', '#34D399'],
  },
  {
    id: 'indigo',
    label: 'Indigo Exécutif',
    description: 'Clair moderne · Bleu profond & Bronze',
    swatches: ['#F4F6FA', '#1E3A5F', '#B4732A'],
  },
  {
    id: 'terracotta',
    label: 'Terre & Cuivre',
    description: 'Artisanal chic · Crème chaude & Latérite',
    swatches: ['#F7F4EF', '#7A3420', '#1E4D3B'],
  },
];

export function formatAr(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Ar`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function formatForeign(amount: number, currency: 'MGA' | 'CNY' | 'USD'): string {
  if (currency === 'MGA') return formatAr(amount);
  const formatted = Number(amount || 0).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency === 'CNY' ? `${formatted} ¥` : `${formatted} $`;
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getOrderSubtotal(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.qty * item.unitPriceAr, 0);
}

export function getOrderTotal(order: Order): number {
  return Math.max(0, getOrderSubtotal(order) + order.deliveryFeeAr - order.discountAr);
}

export function getOrderCostOfGoods(order: Order, products: Product[]): number {
  return order.items.reduce((sum, item) => {
    if (typeof item.unitCostAr === 'number' && item.unitCostAr > 0) {
      return sum + item.qty * item.unitCostAr;
    }
    const product = products.find((p) => p.id === item.productId);
    return sum + item.qty * (product?.costAr || 0);
  }, 0);
}

export function getOrderGrossMargin(order: Order, products: Product[]): number {
  const merchandiseNet = Math.max(0, getOrderSubtotal(order) - order.discountAr);
  return merchandiseNet - getOrderCostOfGoods(order, products);
}

export function getOrderRemaining(order: Order): number {
  if (order.status === 'annulee') return 0;
  return Math.max(0, getOrderTotal(order) - (order.amountPaidAr || 0));
}

export function getPurchaseMerchandiseAr(po: PurchaseOrder): number {
  const foreignTotal = po.items.reduce((sum, item) => sum + item.qty * item.unitCostForeign, 0);
  return Math.round(foreignTotal * (po.currency === 'MGA' ? 1 : po.exchangeRateToAr || 1));
}

export function getPurchaseLandedTotalAr(po: PurchaseOrder): number {
  return (
    getPurchaseMerchandiseAr(po) +
    (po.shippingFeeAr || 0) +
    (po.customsFeeAr || 0) +
    (po.otherFeeAr || 0)
  );
}

export function getPurchaseUnitLandedCostAr(po: PurchaseOrder, unitCostForeign: number): number {
  const merchTotalForeign = po.items.reduce((sum, i) => sum + i.qty * i.unitCostForeign, 0);
  const totalFeesAr = (po.shippingFeeAr || 0) + (po.customsFeeAr || 0) + (po.otherFeeAr || 0);
  const baseAr = unitCostForeign * (po.currency === 'MGA' ? 1 : po.exchangeRateToAr || 1);
  if (merchTotalForeign <= 0) return Math.round(baseAr);
  const share = unitCostForeign / merchTotalForeign;
  return Math.round(baseAr + totalFeesAr * share);
}

export const OPERATING_EXPENSE_CATEGORIES: TreasuryCategory[] = [
  'publicite_sociale',
  'emballage',
  'loyer_charges',
  'salaire',
  'livreur',
  'autre',
];

export const CHANNEL_LABELS: Record<SocialChannel, string> = {
  direct: 'Vente directe / Boutique',
  facebook: 'Facebook Live',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  tiktok: 'TikTok',
};

export const SALE_TYPE_LABELS: Record<SaleType, string> = {
  detail: 'Détail',
  gros: 'Gros',
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; colorClass: string }
> = {
  nouvelle: { label: 'Nouvelle', colorClass: 'text-slate-700' },
  confirmee: { label: 'Confirmée', colorClass: 'text-amber-700' },
  payee: { label: 'Payée', colorClass: 'text-emerald-700' },
  en_livraison: { label: 'En livraison', colorClass: 'text-sky-700' },
  livree: { label: 'Livrée', colorClass: 'text-emerald-800' },
  annulee: { label: 'Annulée', colorClass: 'text-rose-700' },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  mvola: 'MVola',
  orange_money: 'Orange Money',
  airtel_money: 'Airtel Money',
  cash_livraison: 'Espèces / Caisse',
  banque: 'Banque / Virement',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, { label: string; colorClass: string }> = {
  en_attente: { label: 'En attente', colorClass: 'text-amber-700' },
  partiel: { label: 'Acompte / partiel', colorClass: 'text-sky-700' },
  verifie: { label: 'Soldé & vérifié', colorClass: 'text-emerald-700' },
  echoue: { label: 'Non reçu', colorClass: 'text-rose-700' },
};

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  retrait_boutique: 'Vente / retrait boutique',
  motard_tana: 'Motard Tana',
  coursier_interne: 'Coursier interne',
  taxi_brousse: 'Colis taxi-brousse',
};

export const PURCHASE_STATUS_META: Record<PurchaseStatus, { label: string; colorClass: string }> = {
  brouillon: { label: 'Brouillon', colorClass: 'text-slate-600' },
  commande: { label: 'Commandé', colorClass: 'text-amber-700' },
  en_transit: { label: 'En transit', colorClass: 'text-sky-700' },
  dedouanement: { label: 'Dédouanement', colorClass: 'text-amber-800' },
  recu: { label: 'Reçu en stock', colorClass: 'text-emerald-700' },
  annule: { label: 'Annulé', colorClass: 'text-rose-700' },
};

export const ORIGIN_LABELS: Record<'madagascar' | 'chine' | 'autre_import', string> = {
  madagascar: 'Local Madagascar',
  chine: 'Import Chine',
  autre_import: 'Autre import',
};

export const TREASURY_CATEGORY_LABELS: Record<TreasuryCategory, string> = {
  vente: 'Vente boutique / sociale',
  creance_client: 'Encaissement créance client',
  achat_fournisseur: 'Achat / règlement fournisseur',
  transit_cargo: 'Fret, cargo & douane',
  livreur: 'Frais / reversement livreur',
  publicite_sociale: 'Publicité (Meta / TikTok Ads)',
  emballage: 'Emballage & sacs',
  loyer_charges: 'Loyer & charges',
  salaire: 'Salaires & primes',
  autre: 'Autre mouvement',
};

const THEME_OPTIONS_MG: Record<AppTheme, { label: string; description: string }> = {
  emerald: { label: 'Émeraude Royal', description: 'Mazava kanto · Maitso Madagascar & Volamena' },
  obsidian: { label: 'Obsidienne Or', description: 'Maizina raitra · Ardoise & Champagne' },
  indigo: { label: 'Indigo Exécutif', description: 'Mazava maoderina · Manga lalina & Alimo' },
  terracotta: { label: 'Terre & Cuivre', description: 'Endrika kanto · Fotsy mafana & Tanimena' },
};

const CHANNEL_LABELS_MG: Record<SocialChannel, string> = {
  direct: 'Varotra mivantana / Tranobarotra',
  facebook: 'Facebook Live',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  tiktok: 'TikTok',
};

const SALE_TYPE_LABELS_MG: Record<SaleType, string> = {
  detail: 'Antsinjarany',
  gros: 'Ambongadiny',
};

const ORDER_STATUS_MG: Record<OrderStatus, string> = {
  nouvelle: 'Vaovao',
  confirmee: 'Voamarina',
  payee: 'Voaloa',
  en_livraison: 'Eo am-panaterana',
  livree: 'Voatery / Tonga',
  annulee: 'Nofoanana',
};

const PAYMENT_METHOD_MG: Record<PaymentMethod, string> = {
  mvola: 'MVola',
  orange_money: 'Orange Money',
  airtel_money: 'Airtel Money',
  cash_livraison: 'Lelavola / Kazy',
  banque: 'Banky / Virement',
};

const PAYMENT_STATUS_MG: Record<PaymentStatus, string> = {
  en_attente: 'Miandry',
  partiel: 'Ampahany / Acompte',
  verifie: 'Voaloa & voamarina',
  echoue: 'Tsy voaray',
};

const DELIVERY_MODE_MG: Record<DeliveryMode, string> = {
  retrait_boutique: 'Alao any an-tsena',
  motard_tana: 'Mpitatitra moto Tana',
  coursier_interne: 'Mpitatitra anatiny',
  taxi_brousse: 'Entana taxi-brousse',
};

const PURCHASE_STATUS_MG: Record<PurchaseStatus, string> = {
  brouillon: 'Drafitra',
  commande: 'Nafarana',
  en_transit: 'An-dalana',
  dedouanement: 'Famoahana amin’ny fadintseranana',
  recu: 'Tonga tao amin’ny tahiry',
  annule: 'Nofoanana',
};

const ORIGIN_LABELS_MG: Record<'madagascar' | 'chine' | 'autre_import', string> = {
  madagascar: 'Eto an-toerana (MG)',
  chine: 'Avy any Sina',
  autre_import: 'Fafarana hafa',
};

const TREASURY_CATEGORY_MG: Record<TreasuryCategory, string> = {
  vente: 'Varotra tranobarotra / tambajotra',
  creance_client: 'Fandraisana trosan’ny mpanjifa',
  achat_fournisseur: 'Fividianana / fandoavana mpamatsy',
  transit_cargo: 'Saran-dalana, cargo & fadintseranana',
  livreur: 'Saran’ny mpitatitra / famerenam-bola',
  publicite_sociale: 'Dokam-barotra (Meta / TikTok Ads)',
  emballage: 'Fonosana & kitapo',
  loyer_charges: 'Hofan-trano & fandaniana',
  salaire: 'Karama & tambiny',
  autre: 'Fivezivezena hafa',
};

export function getThemeOptionCopy(theme: AppTheme, lang: 'fr' | 'mg'): { label: string; description: string } {
  const base = THEME_OPTIONS.find((x) => x.id === theme) || THEME_OPTIONS[0];
  if (lang === 'mg') return THEME_OPTIONS_MG[theme] || { label: base.label, description: base.description };
  return { label: base.label, description: base.description };
}

export function getChannelLabel(ch: SocialChannel, lang: 'fr' | 'mg'): string {
  return lang === 'mg' ? CHANNEL_LABELS_MG[ch] : CHANNEL_LABELS[ch];
}

export function getSaleTypeLabel(st: SaleType, lang: 'fr' | 'mg'): string {
  return lang === 'mg' ? SALE_TYPE_LABELS_MG[st] : SALE_TYPE_LABELS[st];
}

export function getOrderStatusMeta(status: OrderStatus, lang: 'fr' | 'mg'): { label: string; colorClass: string } {
  const meta = ORDER_STATUS_META[status];
  return lang === 'mg' ? { ...meta, label: ORDER_STATUS_MG[status] } : meta;
}

export function getPaymentMethodLabel(m: PaymentMethod, lang: 'fr' | 'mg'): string {
  return lang === 'mg' ? PAYMENT_METHOD_MG[m] : PAYMENT_METHOD_LABELS[m];
}

export function getPaymentStatusMeta(s: PaymentStatus, lang: 'fr' | 'mg'): { label: string; colorClass: string } {
  const meta = PAYMENT_STATUS_LABELS[s];
  return lang === 'mg' ? { ...meta, label: PAYMENT_STATUS_MG[s] } : meta;
}

export function getDeliveryModeLabel(d: DeliveryMode, lang: 'fr' | 'mg'): string {
  return lang === 'mg' ? DELIVERY_MODE_MG[d] : DELIVERY_MODE_LABELS[d];
}

export function getPurchaseStatusMeta(s: PurchaseStatus, lang: 'fr' | 'mg'): { label: string; colorClass: string } {
  const meta = PURCHASE_STATUS_META[s];
  return lang === 'mg' ? { ...meta, label: PURCHASE_STATUS_MG[s] } : meta;
}

export function getOriginLabel(o: 'madagascar' | 'chine' | 'autre_import', lang: 'fr' | 'mg'): string {
  return lang === 'mg' ? ORIGIN_LABELS_MG[o] : ORIGIN_LABELS[o];
}

export function getTreasuryCategoryLabel(c: TreasuryCategory, lang: 'fr' | 'mg'): string {
  return lang === 'mg' ? TREASURY_CATEGORY_MG[c] : TREASURY_CATEGORY_LABELS[c];
}

export function buildCustomerMessage(order: Order, settings: ShopSettings): string {
  const lang = settings.language === 'mg' ? 'mg' : 'fr';
  const lines = order.items.map(
    (item) =>
      `• ${item.qty} × ${item.name}${item.variant ? ` (${item.variant})` : ''} — ${formatAr(item.qty * item.unitPriceAr)}`,
  );
  const total = getOrderTotal(order);
  const remaining = getOrderRemaining(order);

  const paymentLine =
    order.paymentMethod === 'mvola'
      ? `MVola : ${settings.mvolaNumber}`
      : order.paymentMethod === 'orange_money'
        ? `Orange Money : ${settings.orangeMoneyNumber}`
        : order.paymentMethod === 'airtel_money'
          ? `Airtel Money : ${settings.airtelMoneyNumber}`
          : order.paymentMethod === 'banque'
            ? `${lang === 'mg' ? 'Banky' : 'Banque'} : ${settings.bankAccount}`
            : lang === 'mg'
              ? 'Fandoavana lelavola'
              : 'Paiement en espèces';

  if (lang === 'mg') {
    return [
      `Miarahaba ${order.customerName}, misaotra tamin’ny baiko tao amin’ny ${settings.shopName} !`,
      `Ref. : ${order.reference} (${getSaleTypeLabel(order.saleType || 'detail', 'mg')})`,
      '',
      ...lines,
      order.deliveryFeeAr > 0
        ? `Fanaterana (${order.district}, ${order.city}) : ${formatAr(order.deliveryFeeAr)}`
        : 'Alao any an-tsena : 0 Ar',
      order.discountAr > 0 ? `Fihenam-bidy : -${formatAr(order.discountAr)}` : '',
      `Totaly : ${formatAr(total)}`,
      order.amountPaidAr > 0 ? `Efa voaloa : ${formatAr(order.amountPaidAr)}` : '',
      remaining > 0 ? `Mbola tsy voaloa : ${formatAr(remaining)}` : 'Sata : Voaloa feno',
      '',
      `Fomba fandoavana : ${getPaymentMethodLabel(order.paymentMethod, 'mg')}`,
      paymentLine,
      order.paymentReference ? `Ref. voaray : ${order.paymentReference}` : '',
      '',
      `Fanaterana : ${getDeliveryModeLabel(order.deliveryMode, 'mg')}${order.courierName ? ` (${order.courierName})` : ''}`,
      `Fifandraisana : ${settings.phone}`,
    ]
      .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
      .join('\n');
  }

  return [
    `Bonjour ${order.customerName}, merci pour votre commande chez ${settings.shopName} !`,
    `Référence : ${order.reference} (${SALE_TYPE_LABELS[order.saleType || 'detail']})`,
    '',
    ...lines,
    order.deliveryFeeAr > 0
      ? `Livraison (${order.district}, ${order.city}) : ${formatAr(order.deliveryFeeAr)}`
      : 'Remise en main propre / retrait boutique : 0 Ar',
    order.discountAr > 0 ? `Remise : -${formatAr(order.discountAr)}` : '',
    `Total : ${formatAr(total)}`,
    order.amountPaidAr > 0 ? `Déjà réglé : ${formatAr(order.amountPaidAr)}` : '',
    remaining > 0 ? `Reste à payer : ${formatAr(remaining)}` : 'Statut : Soldé',
    '',
    `Paiement : ${PAYMENT_METHOD_LABELS[order.paymentMethod]}`,
    paymentLine,
    order.paymentReference ? `Référence reçue : ${order.paymentReference}` : '',
    '',
    `Mode : ${DELIVERY_MODE_LABELS[order.deliveryMode]}${order.courierName ? ` (${order.courierName})` : ''}`,
    `Contact : ${settings.phone}`,
  ]
    .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
    .join('\n');
}

export function buildCourierMessage(order: Order, lang: 'fr' | 'mg' = 'fr'): string {
  const remaining = getOrderRemaining(order);
  if (lang === 'mg') {
    const toCollect = remaining === 0 ? '0 Ar (efa voaloa feno)' : formatAr(remaining);
    return [
      `FANATERANA ${order.reference}`,
      `Mpanjifa : ${order.customerName} (${order.customerPhone})`,
      `Adiresy : ${order.district}, ${order.city}${order.addressNote ? ` — ${order.addressNote}` : ''}`,
      `Entana : ${order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}`,
      `Vola ho raisina : ${toCollect}`,
      order.note ? `Fanamarihana : ${order.note}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  const toCollect = remaining === 0 ? '0 Ar (déjà soldé)' : formatAr(remaining);
  return [
    `LIVRAISON ${order.reference}`,
    `Client : ${order.customerName} (${order.customerPhone})`,
    `Adresse : ${order.district}, ${order.city}${order.addressNote ? ` — ${order.addressNote}` : ''}`,
    `Articles : ${order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}`,
    `À encaisser : ${toCollect}`,
    order.note ? `Note : ${order.note}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildSocialCaption(product: Product, settings: ShopSettings): string {
  const lang = settings.language === 'mg' ? 'mg' : 'fr';
  const isService = product.itemType === 'service';
  if (lang === 'mg') {
    return [
      `${product.name} — ${formatAr(product.priceAr)}${product.wholesalePriceAr ? ` (Ambongadiny manomboka ${product.wholesaleMinQty || 5} : ${formatAr(product.wholesalePriceAr)})` : ''}`,
      product.description,
      '',
      `Karazany : ${product.variant}`,
      isService ? 'Serivisy azo atao araka ny fandaharam-potoana' : `Tahiry misy : ${product.stock}`,
      '',
      `Fandoavana : MVola (${settings.mvolaNumber}) · Orange Money · Airtel Money · Lelavola`,
      `Varotra mivantana · Fanaterana Tana & colis faritany rehetra`,
      `Manafara amin’ny MP na WhatsApp : ${settings.phone}`,
      '',
      `#${settings.shopName.replace(/\s+/g, '')} #Madagascar #TanaShopping #LivraisonTana`,
    ].join('\n');
  }
  return [
    `${product.name} — ${formatAr(product.priceAr)}${product.wholesalePriceAr ? ` (Gros dès ${product.wholesaleMinQty || 5} pcs : ${formatAr(product.wholesalePriceAr)})` : ''}`,
    product.description,
    '',
    `Variante : ${product.variant}`,
    isService ? 'Prestation disponible sur rendez-vous' : `Stock disponible : ${product.stock} pièce${product.stock > 1 ? 's' : ''}`,
    '',
    `Paiement : MVola (${settings.mvolaNumber}) · Orange Money · Airtel Money · Cash`,
    `Vente directe boutique · Livraison Tana & colis toutes provinces`,
    `Commandez en message privé ou WhatsApp : ${settings.phone}`,
    '',
    `#${settings.shopName.replace(/\s+/g, '')} #Madagascar #TanaShopping #LivraisonTana`,
  ].join('\n');
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",;\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

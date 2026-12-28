import type {
  DeliveryMode,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  ShopSettings,
  SocialChannel,
} from '../types/biznaka';

export function formatAr(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  return `${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Ar`;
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

export const CHANNEL_LABELS: Record<SocialChannel, string> = {
  facebook: 'Facebook Live',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  direct: 'Boutique directe',
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; colorClass: string; dotClass: string }
> = {
  nouvelle: { label: 'Nouvelle', colorClass: 'text-slate-700', dotClass: 'bg-slate-400' },
  confirmee: { label: 'Confirmée', colorClass: 'text-amber-700', dotClass: 'bg-amber-600' },
  payee: { label: 'Payée', colorClass: 'text-emerald-700', dotClass: 'bg-emerald-600' },
  en_livraison: { label: 'En livraison', colorClass: 'text-sky-700', dotClass: 'bg-sky-600' },
  livree: { label: 'Livrée', colorClass: 'text-emerald-800', dotClass: 'bg-emerald-700' },
  annulee: { label: 'Annulée', colorClass: 'text-rose-700', dotClass: 'bg-rose-600' },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  mvola: 'MVola',
  orange_money: 'Orange Money',
  airtel_money: 'Airtel Money',
  cash_livraison: 'Espèces à la livraison',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, { label: string; colorClass: string }> = {
  en_attente: { label: 'En attente', colorClass: 'text-amber-700' },
  verifie: { label: 'Vérifié', colorClass: 'text-emerald-700' },
  echoue: { label: 'Non reçu', colorClass: 'text-rose-700' },
};

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  motard_tana: 'Motard Tana',
  coursier_interne: 'Coursier interne',
  taxi_brousse: 'Colis taxi-brousse',
  retrait_boutique: 'Retrait boutique',
};

export function buildCustomerMessage(order: Order, settings: ShopSettings): string {
  const lines = order.items.map(
    (item) => `• ${item.qty} × ${item.name}${item.variant ? ` (${item.variant})` : ''} — ${formatAr(item.qty * item.unitPriceAr)}`,
  );
  const total = getOrderTotal(order);

  const paymentLine =
    order.paymentMethod === 'mvola'
      ? `MVola : ${settings.mvolaNumber}`
      : order.paymentMethod === 'orange_money'
        ? `Orange Money : ${settings.orangeMoneyNumber}`
        : order.paymentMethod === 'airtel_money'
          ? `Airtel Money : ${settings.airtelMoneyNumber}`
          : 'Paiement en espèces à la réception';

  return [
    `Bonjour ${order.customerName}, merci pour votre commande chez ${settings.shopName} !`,
    `Référence : ${order.reference}`,
    '',
    ...lines,
    `Livraison (${order.district}, ${order.city}) : ${formatAr(order.deliveryFeeAr)}`,
    order.discountAr > 0 ? `Remise : -${formatAr(order.discountAr)}` : '',
    `Total à régler : ${formatAr(total)}`,
    '',
    `Mode de paiement : ${PAYMENT_METHOD_LABELS[order.paymentMethod]}`,
    paymentLine,
    order.paymentReference ? `Référence reçue : ${order.paymentReference}` : '',
    '',
    `Livraison via : ${DELIVERY_MODE_LABELS[order.deliveryMode]} (${order.courierName || 'à confirmer'})`,
    `Contact boutique : ${settings.phone}`,
  ]
    .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
    .join('\n');
}

export function buildCourierMessage(order: Order): string {
  const total = getOrderTotal(order);
  const toCollect = order.paymentStatus === 'verifie' ? '0 Ar (déjà payé)' : formatAr(total);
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
  return [
    `${product.name} — ${formatAr(product.priceAr)}`,
    product.description,
    '',
    `Variante : ${product.variant}`,
    `Stock disponible : ${product.stock} pièce${product.stock > 1 ? 's' : ''}`,
    '',
    `Paiement : MVola (${settings.mvolaNumber}) · Orange Money · Airtel Money · Cash Tana`,
    `Livraison rapide Antananarivo & envoi colis toutes provinces`,
    `Commandez en message privé ou WhatsApp : ${settings.phone}`,
    '',
    `#${settings.shopName.replace(/\s+/g, '')} #Madagascar #TanaShopping #LivraisonTana`,
  ].join('\n');
}

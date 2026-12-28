export type SocialChannel = 'facebook' | 'whatsapp' | 'instagram' | 'tiktok' | 'direct';

export type OrderStatus =
  | 'nouvelle'
  | 'confirmee'
  | 'payee'
  | 'en_livraison'
  | 'livree'
  | 'annulee';

export type PaymentMethod = 'mvola' | 'orange_money' | 'airtel_money' | 'cash_livraison';

export type PaymentStatus = 'en_attente' | 'verifie' | 'echoue';

export type DeliveryMode = 'motard_tana' | 'coursier_interne' | 'taxi_brousse' | 'retrait_boutique';

export type LogoConceptId = 'ecusson' | 'bulle' | 'lamba';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  variant: string;
  costAr: number;
  priceAr: number;
  stock: number;
  minStock: number;
  imageUrl?: string;
  channels: SocialChannel[];
  active: boolean;
  description: string;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  sku: string;
  variant: string;
  qty: number;
  unitPriceAr: number;
}

export interface Order {
  id: string;
  reference: string;
  createdAt: string;
  channel: SocialChannel;
  status: OrderStatus;
  customerId: string;
  customerName: string;
  customerPhone: string;
  city: string;
  district: string;
  addressNote: string;
  deliveryMode: DeliveryMode;
  courierName: string;
  deliveryFeeAr: number;
  discountAr: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  items: OrderItem[];
  note: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  socialHandle: string;
  preferredChannel: SocialChannel;
  city: string;
  district: string;
  note: string;
  createdAt: string;
}

export interface DeliveryZone {
  id: string;
  label: string;
  group: 'tana' | 'peripherie' | 'province';
  feeAr: number;
  delay: string;
}

export interface ShopSettings {
  shopName: string;
  tagline: string;
  ownerName: string;
  phone: string;
  city: string;
  address: string;
  mvolaNumber: string;
  orangeMoneyNumber: string;
  airtelMoneyNumber: string;
  defaultLogo: LogoConceptId;
  receiptFooter: string;
}

export interface BiznakaState {
  products: Product[];
  orders: Order[];
  customers: Customer[];
  zones: DeliveryZone[];
  settings: ShopSettings;
  updatedAt: string;
}

export type AppSection =
  | 'dashboard'
  | 'orders'
  | 'products'
  | 'customers'
  | 'logistics'
  | 'brand';

export interface CloudConfigStatus {
  provider: string;
  cloudConfigured: boolean;
  licenseConfigured: boolean;
  mode: 'cloudflare' | 'local';
  configuredVars: Record<string, boolean>;
}

export type SocialChannel = 'facebook' | 'whatsapp' | 'instagram' | 'tiktok' | 'direct';

export type SaleType = 'detail' | 'gros';

export type AppTheme = 'emerald' | 'obsidian' | 'indigo' | 'terracotta';

export type AppLanguage = 'fr' | 'mg';

export type BusinessActivity = 'biens' | 'services' | 'mixte';

export type ProductItemType = 'bien' | 'service';

export type OrderStatus =
  | 'nouvelle'
  | 'confirmee'
  | 'payee'
  | 'en_livraison'
  | 'livree'
  | 'annulee';

export type PaymentMethod =
  | 'mvola'
  | 'orange_money'
  | 'airtel_money'
  | 'cash_livraison'
  | 'banque';

export type PaymentStatus = 'en_attente' | 'partiel' | 'verifie' | 'echoue';

export type DeliveryMode = 'motard_tana' | 'coursier_interne' | 'taxi_brousse' | 'retrait_boutique';

export type PeriodPreset =
  | 'all'
  | 'today'
  | '7d'
  | '30d'
  | '90d'
  | '6m'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

export interface PeriodFilterValue {
  preset: PeriodPreset;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
}

export interface ProductCategory {
  id: string;
  name: string;
  description: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  itemType?: ProductItemType;
  serviceDuration?: string;
  category: string;
  variant: string;
  costAr: number;
  priceAr: number;
  wholesalePriceAr?: number;
  wholesaleMinQty?: number;
  stock: number;
  minStock: number;
  supplierId?: string;
  imageUrl?: string;
  imageSizeKb?: number;
  channels: SocialChannel[];
  active: boolean;
  description: string;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  itemType?: ProductItemType;
  sku: string;
  variant: string;
  qty: number;
  unitPriceAr: number;
  unitCostAr?: number;
}

export interface Order {
  id: string;
  reference: string;
  createdAt: string;
  channel: SocialChannel;
  saleType: SaleType;
  status: OrderStatus;
  customerId: string;
  customerName: string;
  customerPhone: string;
  city: string;
  district: string;
  addressNote: string;
  deliveryMode: DeliveryMode;
  courierId?: string;
  courierName: string;
  courierSettled?: boolean;
  deliveryFeeAr: number;
  discountAr: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  amountPaidAr: number;
  paymentReference: string;
  dueDate?: string;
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

export interface Supplier {
  id: string;
  name: string;
  origin: 'madagascar' | 'chine' | 'autre_import';
  city: string;
  country: string;
  contactName: string;
  phone: string;
  channelHandle: string; // WeChat / WhatsApp / Alibaba
  currency: 'MGA' | 'CNY' | 'USD';
  leadTimeDays: number;
  note: string;
  createdAt: string;
}

export type PurchaseStatus =
  | 'brouillon'
  | 'commande'
  | 'en_transit'
  | 'dedouanement'
  | 'recu'
  | 'annule';

export interface PurchaseItem {
  productId: string;
  name: string;
  qty: number;
  unitCostForeign: number;
}

export interface PurchaseOrder {
  id: string;
  reference: string;
  supplierId: string;
  supplierName: string;
  origin: 'madagascar' | 'chine' | 'autre_import';
  currency: 'MGA' | 'CNY' | 'USD';
  exchangeRateToAr: number;
  shippingFeeAr: number;
  customsFeeAr: number;
  otherFeeAr: number;
  status: PurchaseStatus;
  orderDate: string;
  etaDate: string;
  receivedAt?: string;
  amountPaidAr: number;
  dueDate?: string;
  trackingCode: string;
  cargoName: string;
  items: PurchaseItem[];
  note: string;
}

export interface Courier {
  id: string;
  name: string;
  phone: string;
  type: DeliveryMode;
  zoneLabel: string;
  defaultFeeAr: number;
  active: boolean;
  note: string;
}

export type TreasuryDirection = 'in' | 'out';

export type TreasuryCategory =
  | 'vente'
  | 'creance_client'
  | 'achat_fournisseur'
  | 'transit_cargo'
  | 'livreur'
  | 'publicite_sociale'
  | 'emballage'
  | 'loyer_charges'
  | 'salaire'
  | 'autre';

export interface CashTransaction {
  id: string;
  date: string;
  direction: TreasuryDirection;
  category: TreasuryCategory;
  wallet: PaymentMethod;
  amountAr: number;
  label: string;
  reference: string;
  relatedId?: string;
}

export interface ManualDebt {
  id: string;
  kind: 'creance' | 'dette';
  partyName: string;
  phone: string;
  label: string;
  totalAr: number;
  paidAr: number;
  dueDate: string;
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
  ownerAvatarUrl?: string;
  ownerAvatarSizeKb?: number;
  phone: string;
  city: string;
  address: string;
  mvolaNumber: string;
  orangeMoneyNumber: string;
  airtelMoneyNumber: string;
  bankAccount: string;
  defaultCnyRate: number;
  defaultUsdRate: number;
  receiptFooter: string;
  theme?: AppTheme;
  language?: AppLanguage;
  businessActivity?: BusinessActivity;
  autoBackupOnOpen?: boolean;
  lastExportedAt?: string;
  githubRepo?: string;
}

export interface BiznakaState {
  categories: ProductCategory[];
  products: Product[];
  orders: Order[];
  customers: Customer[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  couriers: Courier[];
  transactions: CashTransaction[];
  manualDebts: ManualDebt[];
  zones: DeliveryZone[];
  settings: ShopSettings;
  updatedAt: string;
}

export type AppSection =
  | 'dashboard'
  | 'orders'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'finance'
  | 'logistics'
  | 'assistant'
  | 'settings'
  | 'guide';

export interface CloudConfigStatus {
  provider: string;
  workerUrl: string;
  productId: string;
  cloudConfigured: boolean;
  licenseConfigured: boolean;
  r2Supported?: boolean;
  mode: 'cloudflare' | 'local';
  protocol: string;
  trialHours: number;
}

export interface CloudQuotaInfo {
  ok: boolean;
  checkedAt?: string;
  d1?: {
    usedBytes: number;
    maxBytes: number;
    availableBytes: number;
    snapshotCount: number;
    percentUsed: number | null;
  };
  r2?: {
    available: boolean;
    usedBytes: number | null;
    maxBytes: number | null;
    availableBytes?: number;
    fileCount: number | null;
    maxFiles?: number;
    maxFileBytes?: number;
    percentUsed?: number | null;
    reason?: string;
  };
  message?: string;
}

export interface CloudFileMeta {
  fileId: string;
  revision: number;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  updatedAt: string;
}

export interface LicenseSession {
  installationId: string;
  token: string;
  cloudToken: string;
  cloudExpiresAt?: string;
  cloudEnabled?: boolean;
  kind?: string;
  licenseMode?: string;
  expiresAt?: string;
  expired?: boolean;
  revoked?: boolean;
  lastVerifiedAt?: string;
  revision: number;
  lastCloudSyncAt?: string;
  lastLocalBackupAt?: string;
  backupRevision?: number;
}

export interface SecurityConfig {
  pinHash?: string;
  pinSalt?: string;
  biometricEnabled?: boolean;
  biometricCredentialId?: string;
  autoLockMinutes: number; // 0 = disabled, otherwise 1..60
  dismissedSetup?: boolean;
  failedAttempts: number;
  lockedUntil?: number;
}

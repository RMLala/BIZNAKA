/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Globe,
  LayoutDashboard,
  Lock,
  Menu,
  MoreHorizontal,
  Package,
  Redo2,
  Settings,
  ShoppingBag,
  Sparkles,
  Truck,
  Undo2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  AppSection,
  BiznakaState,
  CashTransaction,
  Courier,
  Customer,
  DeliveryZone,
  LicenseSession,
  ManualDebt,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  PurchaseOrder,
  SaleType,
  SecurityConfig,
  ShopSettings,
  SocialChannel,
  Supplier,
  TreasuryDirection,
} from './types/biznaka';
import { INITIAL_STATE, MERCHANT_AVATAR_URL } from './data/seed';
import {
  formatDateShort,
  formatDateTime,
  getOrderRemaining,
  getOrderTotal,
  getPurchaseUnitLandedCostAr,
} from './lib/format';
import { I18nProvider, type TranslationKey, useI18n } from './lib/i18n';
import { loadSecurityConfig } from './lib/security';
import {
  buildLightSnapshotForD1,
  ensureValidCloudToken,
  getLicenseExpiryInfo,
  isLicenseSessionActive,
  isLicenseSessionExpired,
  loadLicenseSession,
  loadLocalState,
  pushSnapshotToCloud,
  runWithValidCloudToken,
  saveLicenseSession,
  saveLocalState,
  verifyCloudLicense,
} from './lib/storage';
import {
  checkGitHubReleaseUpdate,
  DEFAULT_GITHUB_REPO,
  isNativeAndroidApp,
  type AppUpdateCheckResult,
} from './lib/updater';
import { APP_NAME, APP_VERSION } from './lib/version';
import { BiznakaLogo } from './components/BiznakaLogo';
import { DashboardView, type DashboardJumpTarget } from './components/DashboardView';
import { OrdersView } from './components/OrdersView';
import { ProductsView } from './components/ProductsView';
import { CustomersView } from './components/CustomersView';
import { SuppliersView } from './components/SuppliersView';
import { FinanceView } from './components/FinanceView';
import { LogisticsView } from './components/LogisticsView';
import { SettingsCloudView } from './components/SettingsCloudView';
import { GuideView } from './components/GuideView';
import { AssistantView } from './components/AssistantView';
import { LockScreen } from './components/LockScreen';
import { LicenseGate } from './components/LicenseGate';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { OfflineIndicator } from './components/OfflineIndicator';

const THEME_META_COLORS: Record<string, string> = {
  emerald: '#0F4C3A',
  obsidian: '#0B1117',
  indigo: '#1E3A5F',
  terracotta: '#7A3420',
};

const NAV_ITEMS: Array<{ id: AppSection; labelKey: TranslationKey; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', labelKey: 'nav_dashboard', icon: LayoutDashboard },
  { id: 'orders', labelKey: 'nav_orders', icon: ShoppingBag },
  { id: 'products', labelKey: 'nav_products', icon: Package },
  { id: 'customers', labelKey: 'nav_customers', icon: Users },
  { id: 'suppliers', labelKey: 'nav_suppliers', icon: Globe },
  { id: 'finance', labelKey: 'nav_finance', icon: Wallet },
  { id: 'logistics', labelKey: 'nav_logistics', icon: Truck },
  { id: 'assistant', labelKey: 'nav_assistant', icon: Sparkles },
  { id: 'settings', labelKey: 'nav_settings', icon: Settings },
  { id: 'guide', labelKey: 'nav_guide', icon: BookOpen },
];

const MOBILE_PRIMARY_NAV: Array<{ id: AppSection; labelKey: TranslationKey; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', labelKey: 'nav_mobile_dashboard', icon: LayoutDashboard },
  { id: 'orders', labelKey: 'nav_mobile_orders', icon: ShoppingBag },
  { id: 'products', labelKey: 'nav_mobile_products', icon: Package },
  { id: 'finance', labelKey: 'nav_mobile_finance', icon: Wallet },
];

const MAX_UNDO_HISTORY = 15;

export default function App() {
  const [state, setState] = useState<BiznakaState>(() => loadLocalState());
  const [undoStack, setUndoStack] = useState<BiznakaState[]>([]);
  const [redoStack, setRedoStack] = useState<BiznakaState[]>([]);
  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(() => loadSecurityConfig());
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const cfg = loadSecurityConfig();
    if (cfg.pinHash) return true;
    return !cfg.dismissedSetup;
  });

  // License gate & read-only expired mode
  const [licenseSession, setLicenseSession] = useState<LicenseSession>(() => loadLicenseSession());
  const [readOnlyMode, setReadOnlyMode] = useState(false);

  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; canUndo?: boolean } | null>(null);

  // Contextual deep-link states when jumping from KPIs or cross-module links
  const [ordersInitialFilter, setOrdersInitialFilter] = useState<OrderStatus | 'toutes' | 'actives'>('toutes');
  const [ordersInitialSaleType, setOrdersInitialSaleType] = useState<SaleType | 'tous'>('tous');
  const [productsLowStockInit, setProductsLowStockInit] = useState(false);
  const [financeInitialTab, setFinanceInitialTab] = useState<'journal' | 'creances' | 'dettes'>('journal');
  const [financeInitialDirection, setFinanceInitialDirection] = useState<TreasuryDirection | 'tous'>('tous');
  const [logisticsInitialTab, setLogisticsInitialTab] = useState<'livreurs' | 'paiements' | 'livraisons'>('livreurs');
  const [suppliersInitialTab, setSuppliersInitialTab] = useState<'achats' | 'fournisseurs'>('achats');
  const [viewResetKey, setViewResetKey] = useState(0);
  const [prefillCustomer, setPrefillCustomer] = useState<{
    name: string;
    phone: string;
    city: string;
    district: string;
    channel: SocialChannel;
  } | null>(null);

  const licenseSessionRef = useRef(licenseSession);
  licenseSessionRef.current = licenseSession;
  const lastLicenseCheckRef = useRef(0);
  const licenseCheckInFlightRef = useRef(false);
  const autoBackupAttemptedRef = useRef(false);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateCheckResult | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  const licenseActive = isLicenseSessionActive(licenseSession);
  const licenseExpired = isLicenseSessionExpired(licenseSession);
  const effectiveReadOnly = readOnlyMode || !licenseActive;
  const activeLang: AppLanguage = state.settings.language === 'mg' ? 'mg' : 'fr';
  const activeLangRef = useRef(activeLang);
  activeLangRef.current = activeLang;

  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  useEffect(() => {
    document.documentElement.lang = activeLang;
  }, [activeLang]);

  // Auto-backup light snapshot to Cloudflare D1 once on open when enabled
  useEffect(() => {
    if (autoBackupAttemptedRef.current) return;
    if (state.settings.autoBackupOnOpen === false) return;
    if (!licenseActive || licenseSession.cloudEnabled === false || !licenseSession.cloudToken) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const lastSyncMs = licenseSession.lastCloudSyncAt
      ? new Date(licenseSession.lastCloudSyncAt).getTime()
      : 0;
    const updatedMs = new Date(state.updatedAt).getTime();
    if (lastSyncMs && updatedMs <= lastSyncMs + 5000) {
      autoBackupAttemptedRef.current = true;
      return;
    }

    autoBackupAttemptedRef.current = true;
    const snapshot = buildLightSnapshotForD1(state);
    void runWithValidCloudToken(licenseSession, (tok) =>
      pushSnapshotToCloud(snapshot, tok, licenseSession.revision),
    )
      .then(({ session: nextSess, result }) => {
        if (result?.synced) {
          const saved: LicenseSession = {
            ...nextSess,
            revision: result.revision ?? nextSess.revision,
            lastCloudSyncAt: result.syncedAt || new Date().toISOString(),
          };
          saveLicenseSession(saved);
          setLicenseSession(saved);
          setToast({
            message:
              activeLang === 'mg'
                ? 'Voatahiry ho azy tao amin’ny Cloudflare D1 ny angonao.'
                : 'Sauvegarde automatique effectuée sur Cloudflare D1.',
            canUndo: false,
          });
        }
      })
      .catch(() => {
        // Silent fallback on transient network issues
      });
  }, [licenseActive, licenseSession, state, activeLang]);

  // Check GitHub Releases once on open for Android APK updates (non-blocking)
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (!isNativeAndroidApp()) return;
    const repo = state.settings.githubRepo || DEFAULT_GITHUB_REPO;
    let cancelled = false;
    void checkGitHubReleaseUpdate(repo).then((res) => {
      if (!cancelled && res.ok && res.hasUpdate) {
        setAvailableUpdate(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [state.settings.githubRepo]);

  const runLicenseVerification = useCallback(async (force = false) => {
    const current = licenseSessionRef.current;
    if (!current.token || licenseCheckInFlightRef.current) return;
    const now = Date.now();
    if (!force && now - lastLicenseCheckRef.current < 5 * 60 * 1000) return;
    licenseCheckInFlightRef.current = true;
    lastLicenseCheckRef.current = now;

    try {
      const res = await verifyCloudLicense(current.installationId, current.token);
      if (res.offline) return;

      if (res.valid) {
        let next: LicenseSession = {
          ...current,
          kind: res.kind || current.kind,
          licenseMode: res.licenseMode || current.licenseMode,
          expiresAt: res.expiresAt || current.expiresAt,
          cloudEnabled: res.cloudEnabled,
          expired: false,
          revoked: false,
          lastVerifiedAt: new Date().toISOString(),
        };
        if (next.cloudEnabled !== false) {
          const ensured = await ensureValidCloudToken(next);
          next = ensured.session;
        }
        saveLicenseSession(next);
        setLicenseSession(next);
        return;
      }

      if (res.expired || res.revoked || res.invalid) {
        const next: LicenseSession = {
          ...current,
          token: '',
          cloudToken: '',
          cloudExpiresAt: undefined,
          expired: Boolean(res.expired),
          revoked: Boolean(res.revoked || res.invalid),
          lastVerifiedAt: new Date().toISOString(),
        };
        saveLicenseSession(next);
        setLicenseSession(next);
        setReadOnlyMode(true);
        setToast({
          message:
            activeLangRef.current === 'mg'
              ? res.revoked || res.invalid
                ? 'Licence nofoanana na fitaovana nesorina — mijery & mitahiry ihany sisa.'
                : 'Tapitra ny licence na ny andrana — mijery & mitahiry ihany sisa.'
              : res.revoked || res.invalid
                ? 'Licence révoquée ou appareil désactivé — passage en mode consultation & sauvegarde.'
                : 'Licence ou essai expiré — passage en mode consultation & sauvegarde.',
          canUndo: false,
        });
      }
    } catch {
      // Preserve session gracefully on unexpected transient error
    } finally {
      licenseCheckInFlightRef.current = false;
    }
  }, []);

  // Verify license on startup, foreground return (throttled 5 min), and network recovery
  useEffect(() => {
    void runLicenseVerification(true);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runLicenseVerification(false);
      }
    };
    const handleOnline = () => {
      void runLicenseVerification(true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [runLicenseVerification]);

  // Apply selected premium theme globally
  useEffect(() => {
    const activeTheme = state.settings.theme || 'emerald';
    document.documentElement.dataset.theme = activeTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_META_COLORS[activeTheme] || '#0F4C3A');
    }
  }, [state.settings.theme]);

  // Auto-lock on inactivity when PIN is configured
  useEffect(() => {
    if (!securityConfig.pinHash || isLocked || !securityConfig.autoLockMinutes) return;
    const delayMs = Math.max(1, securityConfig.autoLockMinutes) * 60_000;
    let timer = window.setTimeout(() => setIsLocked(true), delayMs);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsLocked(true), delayMs);
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [securityConfig.pinHash, securityConfig.autoLockMinutes, isLocked]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.canUndo ? 5500 : 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (message: string, canUndo = false) => {
    setToast((prev) => {
      if (canUndo) return { message, canUndo: true };
      // Preserve an active undo button if a child calls notify() right after a state mutation
      if (prev?.canUndo) return { message, canUndo: true };
      return { message, canUndo: false };
    });
  };

  const blockReadOnly = () => {
    setToast({
      message:
        activeLang === 'mg'
          ? 'Fijerena ihany : tsy mavitrika na tapitra ny licence. Mbola azo atao ny mijery, CSV ary fitahirizana JSON.'
          : 'Mode lecture seule : licence inactive ou expirée. Consultation, export CSV et sauvegarde JSON restent disponibles.',
      canUndo: false,
    });
  };

  const commitState = (updater: (prev: BiznakaState) => BiznakaState, allowUndo = true): boolean => {
    if (effectiveReadOnly) {
      blockReadOnly();
      return false;
    }
    setState((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      if (allowUndo) {
        setUndoStack((stack) => [...stack.slice(-(MAX_UNDO_HISTORY - 1)), prev]);
        setRedoStack([]);
        setToast({
          message: activeLang === 'mg' ? 'Voatahiry ny fanovana.' : 'Modification enregistrée.',
          canUndo: true,
        });
      }
      return next;
    });
    return true;
  };

  const handleUndo = () => {
    if (effectiveReadOnly || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setRedoStack((stack) => [...stack.slice(-(MAX_UNDO_HISTORY - 1)), state]);
    setState(previous);
    setToast({
      message:
        activeLang === 'mg'
          ? 'Nofoanana ny hetsika farany ary naverina ny teo aloha.'
          : 'Dernière action annulée et état restauré.',
      canUndo: false,
    });
  };

  const handleRedo = () => {
    if (effectiveReadOnly || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((stack) => stack.slice(0, -1));
    setUndoStack((stack) => [...stack.slice(-(MAX_UNDO_HISTORY - 1)), state]);
    setState(next);
    setToast({
      message: activeLang === 'mg' ? 'Naverina natao ny hetsika.' : 'Action rétablie.',
      canUndo: true,
    });
  };

  const ownerAvatar = state.settings.ownerAvatarUrl || MERCHANT_AVATAR_URL;

  const selectedOrder = selectedOrderId
    ? state.orders.find((o) => o.id === selectedOrderId) || null
    : null;

  const pendingOrdersCount = state.orders.filter(
    (o) => o.status === 'nouvelle' || o.status === 'confirmee',
  ).length;

  const handleNavigate = (section: AppSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  const handleDashboardJump = (target: DashboardJumpTarget) => {
    if (target.section === 'orders') {
      setOrdersInitialFilter(target.status || 'toutes');
      setOrdersInitialSaleType(target.saleType || 'tous');
    } else if (target.section === 'products') {
      setProductsLowStockInit(Boolean(target.lowStock));
    } else if (target.section === 'finance') {
      setFinanceInitialTab(target.tab);
      setFinanceInitialDirection(target.direction || 'tous');
    } else if (target.section === 'logistics') {
      setLogisticsInitialTab(target.tab);
    } else if (target.section === 'suppliers') {
      setSuppliersInitialTab(target.tab);
    }
    setViewResetKey((k) => k + 1);
    setActiveSection(target.section);
  };

  // --- Orders ---
  const handleAddOrder = (order: Order) => {
    commitState((prev) => {
      const existingCustomer = prev.customers.find(
        (c) => c.phone.replace(/\s+/g, '') === order.customerPhone.replace(/\s+/g, ''),
      );
      const nextCustomers = existingCustomer
        ? prev.customers
        : [
            {
              id: order.customerId,
              name: order.customerName,
              phone: order.customerPhone,
              socialHandle: '',
              preferredChannel: order.channel,
              city: order.city,
              district: order.district,
              note: '',
              createdAt: order.createdAt,
            },
            ...prev.customers,
          ];

      const nextProducts = prev.products.map((p) => {
        if (p.itemType === 'service') return p;
        const bought = order.items
          .filter((item) => item.productId === p.id && item.itemType !== 'service')
          .reduce((sum, item) => sum + item.qty, 0);
        return bought > 0 ? { ...p, stock: Math.max(0, p.stock - bought) } : p;
      });

      const nextTx =
        order.amountPaidAr > 0
          ? [
              {
                id: `t-${Date.now()}`,
                date: order.createdAt,
                direction: 'in' as const,
                category: 'vente' as const,
                wallet: order.paymentMethod,
                amountAr: order.amountPaidAr,
                label: `Règlement ${order.reference} (${order.customerName})`,
                reference: order.paymentReference || order.reference,
                relatedId: order.id,
              },
              ...prev.transactions,
            ]
          : prev.transactions;

      return {
        ...prev,
        orders: [order, ...prev.orders],
        customers: nextCustomers,
        products: nextProducts,
        transactions: nextTx,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleUpdateOrder = (updated: Order) => {
    commitState((prev) => {
      const oldOrder = prev.orders.find((o) => o.id === updated.id);
      let nextProducts = prev.products;
      if (oldOrder) {
        const deltaByProduct = new Map<string, number>();
        if (oldOrder.status !== 'annulee') {
          for (const item of oldOrder.items) {
            if (item.itemType === 'service') continue;
            deltaByProduct.set(item.productId, (deltaByProduct.get(item.productId) || 0) + item.qty);
          }
        }
        if (updated.status !== 'annulee') {
          for (const item of updated.items) {
            if (item.itemType === 'service') continue;
            deltaByProduct.set(item.productId, (deltaByProduct.get(item.productId) || 0) - item.qty);
          }
        }
        if (deltaByProduct.size > 0) {
          nextProducts = prev.products.map((p) => {
            if (p.itemType === 'service') return p;
            const delta = deltaByProduct.get(p.id);
            return delta ? { ...p, stock: Math.max(0, p.stock + delta) } : p;
          });
        }
      }
      return {
        ...prev,
        orders: prev.orders.map((o) => (o.id === updated.id ? updated : o)),
        products: nextProducts,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleDeleteOrder = (orderId: string) => {
    commitState((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== orderId),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSettleOrderPayment = (
    orderId: string,
    amountAr: number,
    wallet: PaymentMethod,
    ref: string,
  ) => {
    commitState((prev) => {
      const target = prev.orders.find((o) => o.id === orderId);
      if (!target) return prev;
      const total = getOrderTotal(target);
      const nextPaid = Math.min(total, (target.amountPaidAr || 0) + amountAr);
      const nextStatus = nextPaid >= total ? 'verifie' : 'partiel';
      return {
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                amountPaidAr: nextPaid,
                paymentStatus: nextStatus,
                paymentReference: ref || o.paymentReference,
                courierSettled: nextStatus === 'verifie',
                status: nextStatus === 'verifie' && o.status === 'nouvelle' ? 'payee' : o.status,
              }
            : o,
        ),
        transactions: [
          {
            id: `t-${Date.now()}`,
            date: new Date().toISOString(),
            direction: 'in',
            category: 'creance_client',
            wallet,
            amountAr,
            label: `Encaissement ${target.reference} (${target.customerName})`,
            reference: ref || target.reference,
            relatedId: orderId,
          },
          ...prev.transactions,
        ],
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleSettleCourierOrder = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;
    const remaining = getOrderRemaining(order);
    if (remaining <= 0) {
      handleUpdateOrder({ ...order, courierSettled: true });
      return;
    }
    handleSettleOrderPayment(orderId, remaining, order.paymentMethod, `REV-${order.reference}`);
  };

  // --- Products & Categories ---
  const handleAddProduct = (product: Product) => {
    commitState((prev) => ({
      ...prev,
      products: [product, ...prev.products],
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleUpdateProduct = (updated: Product) => {
    commitState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleDeleteProduct = (productId: string) => {
    commitState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleAddCategory = (cat: ProductCategory) => {
    commitState((prev) => ({ ...prev, categories: [...prev.categories, cat] }));
  };
  const handleUpdateCategory = (cat: ProductCategory) => {
    commitState((prev) => {
      const old = prev.categories.find((c) => c.id === cat.id);
      return {
        ...prev,
        categories: prev.categories.map((c) => (c.id === cat.id ? cat : c)),
        products: old
          ? prev.products.map((p) => (p.category === old.name ? { ...p, category: cat.name } : p))
          : prev.products,
      };
    });
  };
  const handleDeleteCategory = (catId: string) => {
    commitState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== catId),
    }));
  };

  // --- Customers ---
  const handleAddCustomer = (customer: Customer) => {
    commitState((prev) => ({ ...prev, customers: [customer, ...prev.customers] }));
  };
  const handleUpdateCustomer = (customer: Customer) => {
    commitState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === customer.id ? customer : c)),
    }));
  };
  const handleDeleteCustomer = (customerId: string) => {
    commitState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== customerId),
    }));
  };

  // --- Suppliers & Purchases ---
  const handleAddSupplier = (s: Supplier) => {
    commitState((prev) => ({ ...prev, suppliers: [s, ...prev.suppliers] }));
  };
  const handleUpdateSupplier = (s: Supplier) => {
    commitState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((x) => (x.id === s.id ? s : x)),
    }));
  };
  const handleDeleteSupplier = (id: string) => {
    commitState((prev) => ({ ...prev, suppliers: prev.suppliers.filter((x) => x.id !== id) }));
  };
  const handleAddPurchase = (po: PurchaseOrder) => {
    commitState((prev) => ({
      ...prev,
      purchases: [po, ...prev.purchases],
      transactions:
        po.amountPaidAr > 0
          ? [
              {
                id: `t-${Date.now()}`,
                date: po.orderDate,
                direction: 'out',
                category: 'achat_fournisseur',
                wallet: 'mvola',
                amountAr: po.amountPaidAr,
                label: `Acompte ${po.reference} (${po.supplierName})`,
                reference: po.reference,
                relatedId: po.id,
              },
              ...prev.transactions,
            ]
          : prev.transactions,
    }));
  };
  const handleUpdatePurchase = (po: PurchaseOrder) => {
    commitState((prev) => ({
      ...prev,
      purchases: prev.purchases.map((x) => (x.id === po.id ? po : x)),
    }));
  };
  const handleDeletePurchase = (id: string) => {
    commitState((prev) => ({ ...prev, purchases: prev.purchases.filter((x) => x.id !== id) }));
  };
  const handleReceivePurchase = (poId: string) => {
    commitState((prev) => {
      const po = prev.purchases.find((x) => x.id === poId);
      if (!po || po.status === 'recu') return prev;
      const nextProducts = prev.products.map((p) => {
        const line = po.items.find((i) => i.productId === p.id);
        if (!line) return p;
        const unitLanded = getPurchaseUnitLandedCostAr(po, line.unitCostForeign);
        return { ...p, stock: p.stock + line.qty, costAr: unitLanded };
      });
      return {
        ...prev,
        products: nextProducts,
        purchases: prev.purchases.map((x) =>
          x.id === poId
            ? { ...x, status: 'recu', receivedAt: new Date().toISOString() }
            : x,
        ),
        updatedAt: new Date().toISOString(),
      };
    });
  };
  const handleSettlePurchasePayment = (
    poId: string,
    amountAr: number,
    wallet: PaymentMethod,
    ref: string,
  ) => {
    commitState((prev) => {
      const po = prev.purchases.find((x) => x.id === poId);
      if (!po) return prev;
      return {
        ...prev,
        purchases: prev.purchases.map((x) =>
          x.id === poId ? { ...x, amountPaidAr: (x.amountPaidAr || 0) + amountAr } : x,
        ),
        transactions: [
          {
            id: `t-${Date.now()}`,
            date: new Date().toISOString(),
            direction: 'out',
            category: po.origin === 'chine' ? 'transit_cargo' : 'achat_fournisseur',
            wallet,
            amountAr,
            label: `Règlement ${po.reference} (${po.supplierName})`,
            reference: ref || po.reference,
            relatedId: poId,
          },
          ...prev.transactions,
        ],
      };
    });
  };

  // --- Finance ---
  const handleAddTransaction = (tx: CashTransaction) => {
    commitState((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
  };
  const handleUpdateTransaction = (tx: CashTransaction) => {
    commitState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === tx.id ? tx : t)),
    }));
  };
  const handleDeleteTransaction = (id: string) => {
    commitState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };
  const handleAddManualDebt = (d: ManualDebt) => {
    commitState((prev) => ({
      ...prev,
      manualDebts: [d, ...prev.manualDebts],
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleUpdateManualDebt = (debt: ManualDebt) => {
    commitState((prev) => ({
      ...prev,
      manualDebts: prev.manualDebts.map((d) => (d.id === debt.id ? debt : d)),
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleSettleManualDebt = (debtId: string, amountAr: number, wallet: PaymentMethod) => {
    commitState((prev) => {
      const debt = prev.manualDebts.find((d) => d.id === debtId);
      if (!debt) return prev;
      return {
        ...prev,
        manualDebts: prev.manualDebts.map((d) =>
          d.id === debtId ? { ...d, paidAr: Math.min(d.totalAr, d.paidAr + amountAr) } : d,
        ),
        transactions: [
          {
            id: `t-${Date.now()}`,
            date: new Date().toISOString(),
            direction: debt.kind === 'creance' ? 'in' : 'out',
            category: debt.kind === 'creance' ? 'creance_client' : 'autre',
            wallet,
            amountAr,
            label: `${debt.kind === 'creance' ? 'Encaissement' : 'Règlement'} ${debt.partyName} — ${debt.label}`,
            reference: debt.partyName,
            relatedId: debtId,
          },
          ...prev.transactions,
        ],
      };
    });
  };
  const handleDeleteManualDebt = (id: string) => {
    commitState((prev) => ({ ...prev, manualDebts: prev.manualDebts.filter((d) => d.id !== id) }));
  };

  // --- Couriers & Zones ---
  const handleAddCourier = (c: Courier) => {
    commitState((prev) => ({ ...prev, couriers: [...prev.couriers, c] }));
  };
  const handleUpdateCourier = (c: Courier) => {
    commitState((prev) => ({
      ...prev,
      couriers: prev.couriers.map((x) => (x.id === c.id ? c : x)),
    }));
  };
  const handleDeleteCourier = (id: string) => {
    commitState((prev) => ({ ...prev, couriers: prev.couriers.filter((x) => x.id !== id) }));
  };
  const handleAddZone = (z: DeliveryZone) => {
    commitState((prev) => ({ ...prev, zones: [...prev.zones, z] }));
  };
  const handleUpdateZone = (z: DeliveryZone) => {
    commitState((prev) => ({
      ...prev,
      zones: prev.zones.map((x) => (x.id === z.id ? z : x)),
    }));
  };
  const handleDeleteZone = (id: string) => {
    commitState((prev) => ({ ...prev, zones: prev.zones.filter((x) => x.id !== id) }));
  };

  const handleChangeLanguage = (nextLang: AppLanguage) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, language: nextLang },
    }));
  };

  const handleUpdateSettings = (settings: ShopSettings) => {
    // Allow theme, language, and backup preference updates even in read-only mode
    if (
      effectiveReadOnly &&
      (settings.theme !== state.settings.theme ||
        settings.language !== state.settings.language ||
        settings.lastExportedAt !== state.settings.lastExportedAt)
    ) {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          theme: settings.theme,
          language: settings.language,
          lastExportedAt: settings.lastExportedAt,
        },
      }));
      return;
    }
    commitState((prev) => ({ ...prev, settings, updatedAt: new Date().toISOString() }), false);
  };
  const handleImportState = (next: BiznakaState) => {
    commitState(() => ({ ...next, updatedAt: new Date().toISOString() }));
  };
  const handleLoadDemoData = () => {
    if (effectiveReadOnly) {
      blockReadOnly();
      return;
    }
    setSelectedOrderId(null);
    commitState((prev) => ({
      ...INITIAL_STATE,
      settings: {
        ...INITIAL_STATE.settings,
        theme: prev.settings.theme || INITIAL_STATE.settings.theme,
        ownerAvatarUrl: prev.settings.ownerAvatarUrl,
        ownerAvatarSizeKb: prev.settings.ownerAvatarSizeKb,
      },
      updatedAt: new Date().toISOString(),
    }));
    notify(
      activeLang === 'mg'
        ? 'Tafiditra ny angona ohatra Atelier Soa Tana.'
        : 'Données d’exemple Atelier Soa Tana chargées.',
      true,
    );
  };
  const handleClearAllData = ({ resetCatalogConfig }: { resetCatalogConfig: boolean }) => {
    if (effectiveReadOnly) {
      blockReadOnly();
      return;
    }
    setSelectedOrderId(null);
    commitState((prev) => ({
      ...prev,
      categories: resetCatalogConfig ? [] : prev.categories,
      zones: resetCatalogConfig ? [] : prev.zones,
      products: [],
      orders: [],
      customers: [],
      suppliers: [],
      purchases: [],
      couriers: [],
      transactions: [],
      manualDebts: [],
      updatedAt: new Date().toISOString(),
    }));
    notify(
      activeLang === 'mg'
        ? 'Voafafa avokoa ny angona asa rehetra (azo averina).'
        : 'Toutes les données métier ont été effacées (Annuler disponible).',
      true,
    );
  };

  const handleLicenseSessionChange = (next: LicenseSession) => {
    setLicenseSession(next);
    if (isLicenseSessionActive(next)) {
      setReadOnlyMode(false);
    }
  };

  const openOrderInView = (order: Order | null) => {
    if (!order) {
      setSelectedOrderId(null);
      return;
    }
    setSelectedOrderId(order.id);
    if (activeSection !== 'orders') setActiveSection('orders');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];
  const isSecondaryActive = !MOBILE_PRIMARY_NAV.some((item) => item.id === activeSection);

  const shouldWarnBackup = (() => {
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const lastExportMs = state.settings.lastExportedAt
      ? new Date(state.settings.lastExportedAt).getTime()
      : 0;
    const lastCloudMs = licenseSession.lastCloudSyncAt
      ? new Date(licenseSession.lastCloudSyncAt).getTime()
      : 0;
    const lastAny = Math.max(lastExportMs || 0, lastCloudMs || 0);
    return !lastAny || Date.now() - lastAny > sevenDaysMs;
  })();

  if (isLocked) {
    return (
      <I18nProvider lang={activeLang} setLang={handleChangeLanguage}>
        <LockScreen
          config={securityConfig}
          shopName={state.settings.shopName}
          ownerName={state.settings.ownerName}
          ownerAvatarUrl={ownerAvatar}
          onConfigChange={setSecurityConfig}
          onUnlock={() => setIsLocked(false)}
        />
        <OfflineIndicator />
      </I18nProvider>
    );
  }

  // Launch License Activation Gate (blocks full edit mode until active trial/license)
  if (!licenseActive && !readOnlyMode) {
    return (
      <I18nProvider lang={activeLang} setLang={handleChangeLanguage}>
        <LicenseGate
          session={licenseSession}
          shopName={state.settings.shopName}
          isExpired={licenseExpired}
          onActivated={(next) => {
            setLicenseSession(next);
            setReadOnlyMode(false);
            notify(activeLang === 'mg' ? 'Navitrika soa aman-tsara ny licence.' : 'Licence activée avec succès.');
          }}
          onEnterReadOnly={() => {
            setReadOnlyMode(true);
            notify(
              activeLang === 'mg'
                ? 'Fijerena sy fitahirizana ihany no mandeha.'
                : 'Mode consultation & sauvegarde activé (lecture seule).',
            );
          }}
        />
        <OfflineIndicator />
      </I18nProvider>
    );
  }

  return (
    <I18nProvider lang={activeLang} setLang={handleChangeLanguage}>
      <AppShell
        state={state}
        activeSection={activeSection}
        activeNavMeta={activeNavMeta}
        isSecondaryActive={isSecondaryActive}
        pendingOrdersCount={pendingOrdersCount}
        ownerAvatar={ownerAvatar}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        handleNavigate={handleNavigate}
        handleDashboardJump={handleDashboardJump}
        effectiveReadOnly={effectiveReadOnly}
        undoStack={undoStack}
        redoStack={redoStack}
        handleUndo={handleUndo}
        handleRedo={handleRedo}
        securityConfig={securityConfig}
        setSecurityConfig={setSecurityConfig}
        setIsLocked={setIsLocked}
        licenseSession={licenseSession}
        licenseExpired={licenseExpired}
        setReadOnlyMode={setReadOnlyMode}
        blockReadOnly={blockReadOnly}
        setNewOrderOpen={setNewOrderOpen}
        ordersInitialFilter={ordersInitialFilter}
        ordersInitialSaleType={ordersInitialSaleType}
        productsLowStockInit={productsLowStockInit}
        financeInitialTab={financeInitialTab}
        financeInitialDirection={financeInitialDirection}
        logisticsInitialTab={logisticsInitialTab}
        suppliersInitialTab={suppliersInitialTab}
        viewResetKey={viewResetKey}
        prefillCustomer={prefillCustomer}
        setPrefillCustomer={setPrefillCustomer}
        selectedOrder={selectedOrder}
        newOrderOpen={newOrderOpen}
        openOrderInView={openOrderInView}
        handleAddOrder={handleAddOrder}
        handleUpdateOrder={handleUpdateOrder}
        handleDeleteOrder={handleDeleteOrder}
        handleSettleOrderPayment={handleSettleOrderPayment}
        handleSettleCourierOrder={handleSettleCourierOrder}
        handleAddCustomer={handleAddCustomer}
        handleUpdateCustomer={handleUpdateCustomer}
        handleDeleteCustomer={handleDeleteCustomer}
        handleAddCourier={handleAddCourier}
        handleUpdateCourier={handleUpdateCourier}
        handleDeleteCourier={handleDeleteCourier}
        handleAddProduct={handleAddProduct}
        handleUpdateProduct={handleUpdateProduct}
        handleDeleteProduct={handleDeleteProduct}
        handleAddCategory={handleAddCategory}
        handleUpdateCategory={handleUpdateCategory}
        handleDeleteCategory={handleDeleteCategory}
        handleAddSupplier={handleAddSupplier}
        handleUpdateSupplier={handleUpdateSupplier}
        handleDeleteSupplier={handleDeleteSupplier}
        handleAddPurchase={handleAddPurchase}
        handleUpdatePurchase={handleUpdatePurchase}
        handleReceivePurchase={handleReceivePurchase}
        handleDeletePurchase={handleDeletePurchase}
        handleSettlePurchasePayment={handleSettlePurchasePayment}
        handleAddTransaction={handleAddTransaction}
        handleUpdateTransaction={handleUpdateTransaction}
        handleDeleteTransaction={handleDeleteTransaction}
        handleAddManualDebt={handleAddManualDebt}
        handleUpdateManualDebt={handleUpdateManualDebt}
        handleSettleManualDebt={handleSettleManualDebt}
        handleDeleteManualDebt={handleDeleteManualDebt}
        handleAddZone={handleAddZone}
        handleUpdateZone={handleUpdateZone}
        handleDeleteZone={handleDeleteZone}
        handleUpdateSettings={handleUpdateSettings}
        handleImportState={handleImportState}
        handleLoadDemoData={handleLoadDemoData}
        handleClearAllData={handleClearAllData}
        handleLicenseSessionChange={handleLicenseSessionChange}
        notify={notify}
        toast={toast}
        shouldWarnBackup={shouldWarnBackup}
        availableUpdate={availableUpdate}
        updateBannerDismissed={updateBannerDismissed}
        setUpdateBannerDismissed={setUpdateBannerDismissed}
        activeLang={activeLang}
        onChangeLanguage={handleChangeLanguage}
      />
    </I18nProvider>
  );
}

function AppShell(props: {
  state: BiznakaState;
  activeSection: AppSection;
  activeNavMeta: { id: AppSection; labelKey: TranslationKey; icon: typeof LayoutDashboard };
  isSecondaryActive: boolean;
  pendingOrdersCount: number;
  ownerAvatar: string;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (v: boolean) => void;
  handleNavigate: (s: AppSection) => void;
  handleDashboardJump: (t: DashboardJumpTarget) => void;
  effectiveReadOnly: boolean;
  undoStack: BiznakaState[];
  redoStack: BiznakaState[];
  handleUndo: () => void;
  handleRedo: () => void;
  securityConfig: SecurityConfig;
  setSecurityConfig: (c: SecurityConfig) => void;
  setIsLocked: (v: boolean) => void;
  licenseSession: LicenseSession;
  licenseExpired: boolean;
  setReadOnlyMode: (v: boolean) => void;
  blockReadOnly: () => void;
  setNewOrderOpen: (v: boolean) => void;
  ordersInitialFilter: OrderStatus | 'toutes' | 'actives';
  ordersInitialSaleType: SaleType | 'tous';
  productsLowStockInit: boolean;
  financeInitialTab: 'journal' | 'creances' | 'dettes';
  financeInitialDirection: TreasuryDirection | 'tous';
  logisticsInitialTab: 'livreurs' | 'paiements' | 'livraisons';
  suppliersInitialTab: 'achats' | 'fournisseurs';
  viewResetKey: number;
  prefillCustomer: {
    name: string;
    phone: string;
    city: string;
    district: string;
    channel: SocialChannel;
  } | null;
  setPrefillCustomer: (v: {
    name: string;
    phone: string;
    city: string;
    district: string;
    channel: SocialChannel;
  } | null) => void;
  selectedOrder: Order | null;
  newOrderOpen: boolean;
  openOrderInView: (o: Order | null) => void;
  handleAddOrder: (o: Order) => void;
  handleUpdateOrder: (o: Order) => void;
  handleDeleteOrder: (id: string) => void;
  handleSettleOrderPayment: (id: string, amountAr: number, wallet: PaymentMethod, ref: string) => void;
  handleSettleCourierOrder: (id: string) => void;
  handleAddCustomer: (c: Customer) => void;
  handleUpdateCustomer: (c: Customer) => void;
  handleDeleteCustomer: (id: string) => void;
  handleAddCourier: (c: Courier) => void;
  handleUpdateCourier: (c: Courier) => void;
  handleDeleteCourier: (id: string) => void;
  handleAddProduct: (p: Product) => void;
  handleUpdateProduct: (p: Product) => void;
  handleDeleteProduct: (id: string) => void;
  handleAddCategory: (c: ProductCategory) => void;
  handleUpdateCategory: (c: ProductCategory) => void;
  handleDeleteCategory: (id: string) => void;
  handleAddSupplier: (s: Supplier) => void;
  handleUpdateSupplier: (s: Supplier) => void;
  handleDeleteSupplier: (id: string) => void;
  handleAddPurchase: (po: PurchaseOrder) => void;
  handleUpdatePurchase: (po: PurchaseOrder) => void;
  handleReceivePurchase: (poId: string) => void;
  handleDeletePurchase: (id: string) => void;
  handleSettlePurchasePayment: (poId: string, amountAr: number, wallet: PaymentMethod, ref: string) => void;
  handleAddTransaction: (tx: CashTransaction) => void;
  handleUpdateTransaction: (tx: CashTransaction) => void;
  handleDeleteTransaction: (id: string) => void;
  handleAddManualDebt: (d: ManualDebt) => void;
  handleUpdateManualDebt: (d: ManualDebt) => void;
  handleSettleManualDebt: (debtId: string, amountAr: number, wallet: PaymentMethod) => void;
  handleDeleteManualDebt: (id: string) => void;
  handleAddZone: (z: DeliveryZone) => void;
  handleUpdateZone: (z: DeliveryZone) => void;
  handleDeleteZone: (id: string) => void;
  handleUpdateSettings: (s: ShopSettings) => void;
  handleImportState: (s: BiznakaState) => void;
  handleLoadDemoData: () => void;
  handleClearAllData: (opts: { resetCatalogConfig: boolean }) => void;
  handleLicenseSessionChange: (s: LicenseSession) => void;
  notify: (msg: string, canUndo?: boolean) => void;
  toast: { message: string; canUndo?: boolean } | null;
  shouldWarnBackup: boolean;
  availableUpdate: AppUpdateCheckResult | null;
  updateBannerDismissed: boolean;
  setUpdateBannerDismissed: (v: boolean) => void;
  activeLang: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
}) {
  const { t, pick } = useI18n();
  const [expiryBannerDismissed, setExpiryBannerDismissed] = useState(false);
  const {
    state,
    activeSection,
    activeNavMeta,
    isSecondaryActive,
    pendingOrdersCount,
    ownerAvatar,
    mobileMenuOpen,
    setMobileMenuOpen,
    handleNavigate,
    handleDashboardJump,
    effectiveReadOnly,
    undoStack,
    redoStack,
    handleUndo,
    handleRedo,
    securityConfig,
    setSecurityConfig,
    setIsLocked,
    licenseSession,
    licenseExpired,
    setReadOnlyMode,
    blockReadOnly,
    setNewOrderOpen,
    ordersInitialFilter,
    ordersInitialSaleType,
    productsLowStockInit,
    financeInitialTab,
    financeInitialDirection,
    logisticsInitialTab,
    suppliersInitialTab,
    viewResetKey,
    prefillCustomer,
    setPrefillCustomer,
    selectedOrder,
    newOrderOpen,
    openOrderInView,
    handleAddOrder,
    handleUpdateOrder,
    handleDeleteOrder,
    handleSettleOrderPayment,
    handleSettleCourierOrder,
    handleAddCustomer,
    handleUpdateCustomer,
    handleDeleteCustomer,
    handleAddCourier,
    handleUpdateCourier,
    handleDeleteCourier,
    handleAddProduct,
    handleUpdateProduct,
    handleDeleteProduct,
    handleAddCategory,
    handleUpdateCategory,
    handleDeleteCategory,
    handleAddSupplier,
    handleUpdateSupplier,
    handleDeleteSupplier,
    handleAddPurchase,
    handleUpdatePurchase,
    handleReceivePurchase,
    handleDeletePurchase,
    handleSettlePurchasePayment,
    handleAddTransaction,
    handleUpdateTransaction,
    handleDeleteTransaction,
    handleAddManualDebt,
    handleUpdateManualDebt,
    handleSettleManualDebt,
    handleDeleteManualDebt,
    handleAddZone,
    handleUpdateZone,
    handleDeleteZone,
    handleUpdateSettings,
    handleImportState,
    handleLoadDemoData,
    handleClearAllData,
    handleLicenseSessionChange,
    notify,
    toast,
    shouldWarnBackup,
    availableUpdate,
    updateBannerDismissed,
    setUpdateBannerDismissed,
    activeLang,
    onChangeLanguage,
  } = props;

  const expiryInfo = getLicenseExpiryInfo(licenseSession, 7);

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 xl:w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-[100dvh] no-print">
        <div className="h-16 px-5 xl:px-6 flex items-center border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="focus:outline-none"
          >
            <BiznakaLogo size="md" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#ECF4F1] text-[#0F4C3A]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </span>
                {item.id === 'orders' && pendingOrdersCount > 0 && (
                  <span className="text-xs font-mono text-[#0F4C3A] tabular-nums">
                    {pendingOrdersCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 transition-colors text-left"
          >
            <img
              src={ownerAvatar}
              alt={state.settings.ownerName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">
                {state.settings.shopName}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {state.settings.ownerName} · <span className="font-mono">v{APP_VERSION}</span>
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors ${
              expiryInfo.isExpired
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : expiryInfo.isExpiringSoon
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <CalendarClock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {expiryInfo.isExpired
                  ? pick('Licence expirée', 'Tapitra ny licence')
                  : expiryInfo.isPerpetual
                    ? pick('Licence illimitée', 'Licence tsy voafetra')
                    : expiryInfo.expiresAt
                      ? `${licenseSession.kind === 'trial' ? pick('Essai', 'Andrana') : pick('Exp.', 'Tap.')} ${formatDateShort(expiryInfo.expiresAt)}`
                      : pick('Licence inactive', 'Tsy mbola mavitrika')}
              </span>
            </span>
            {expiryInfo.daysRemaining !== null && !expiryInfo.isExpired && (
              <span className="font-mono font-semibold shrink-0">
                {expiryInfo.daysRemaining} {pick('j', 'a')}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile navigation drawer ("Plus") */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/40 backdrop-blur-[1px] no-print">
          <div className="w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="h-14 sm:h-16 px-4 sm:px-5 flex items-center justify-between border-b border-slate-100 shrink-0">
              <BiznakaLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label={t('action_close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#ECF4F1] text-[#0F4C3A]'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      {t(item.labelKey)}
                    </span>
                    {item.id === 'orders' && pendingOrdersCount > 0 && (
                      <span className="text-xs font-mono text-[#0F4C3A] tabular-nums">
                        {pendingOrdersCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-100 shrink-0 space-y-2">
              <button
                type="button"
                onClick={() => handleNavigate('settings')}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <CalendarClock className="w-3.5 h-3.5 text-[#0F4C3A] shrink-0" />
                  <span className="truncate">
                    {expiryInfo.isExpired
                      ? pick('Licence expirée', 'Tapitra ny licence')
                      : expiryInfo.isPerpetual
                        ? pick('Licence illimitée', 'Licence tsy voafetra')
                        : expiryInfo.expiresAt
                          ? `${pick('Expire le', 'Tapitra ny')} ${formatDateShort(expiryInfo.expiresAt)}`
                          : pick('Licence à activer', 'Mila licence')}
                  </span>
                </span>
                {expiryInfo.daysRemaining !== null && !expiryInfo.isExpired && (
                  <span className="font-mono font-semibold text-[#0F4C3A] shrink-0">
                    {expiryInfo.daysRemaining} {pick('j', 'andro')}
                  </span>
                )}
              </button>
              <PWAInstallButton className="w-full" />
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-[3.5rem] lg:min-h-[4rem] pt-[env(safe-area-inset-top)] bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label={t('action_open_menu')}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">{APP_NAME}</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-medium text-slate-900 truncate">{t(activeNavMeta.labelKey)}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {!effectiveReadOnly && (undoStack.length > 0 || redoStack.length > 0) && (
              <div className="flex items-center gap-0.5 sm:gap-1 border-r border-slate-200 pr-1.5 sm:pr-2.5">
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  title={t('action_undo')}
                  aria-label={t('action_undo')}
                  className="inline-flex items-center gap-1 p-1.5 sm:px-2 sm:py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0F4C3A] disabled:opacity-35 transition-colors"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{t('action_undo')}</span>
                </button>
                <button
                  type="button"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  title={t('action_redo')}
                  aria-label={t('action_redo')}
                  className="inline-flex items-center gap-1 p-1.5 sm:px-2 sm:py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0F4C3A] disabled:opacity-35 transition-colors"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{t('action_redo')}</span>
                </button>
              </div>
            )}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0"
              role="group"
              aria-label={t('lang_label')}
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('fr')}
                className={`px-1.5 py-1 rounded-md text-[10px] font-bold transition-colors ${
                  activeLang === 'fr' ? 'bg-white text-[#0F4C3A] shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('mg')}
                className={`px-1.5 py-1 rounded-md text-[10px] font-bold transition-colors ${
                  activeLang === 'mg' ? 'bg-white text-[#0F4C3A] shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                MG
              </button>
            </div>
            <span className="hidden xl:inline text-xs text-slate-500 whitespace-nowrap">
              {state.settings.city} · MGA (Ar)
            </span>
            <PWAInstallButton responsive />
            {securityConfig.pinHash && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                title={t('action_lock')}
                aria-label={t('action_lock')}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0F4C3A] transition-colors"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavigate('guide')}
              className="hidden sm:inline text-xs font-medium text-[#0F4C3A] hover:underline whitespace-nowrap shrink-0"
            >
              {t('action_guide')}
            </button>
          </div>
        </header>

        {/* Android APK Update Banner (GitHub Releases) */}
        {availableUpdate?.hasUpdate && !updateBannerDismissed && (
          <div className="bg-[var(--accent)] text-white px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
            <p className="leading-snug">
              <strong>{t('update_banner_android')}</strong> v{availableUpdate.latestVersion} (
              {pick('actuelle', 'ankehitriny')} v{APP_VERSION})
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={availableUpdate.apkDownloadUrl || availableUpdate.releaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1 rounded-md bg-white text-[#0F4C3A] font-semibold hover:bg-slate-100 whitespace-nowrap"
              >
                {t('update_download_apk')}
              </a>
              <button
                type="button"
                onClick={() => setUpdateBannerDismissed(true)}
                className="p-1 rounded hover:bg-white/20"
                aria-label={t('action_close')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Read-only expired / unactivated banner */}
        {effectiveReadOnly && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 no-print">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <p className="leading-snug">
                <strong>
                  {licenseSession.revoked
                    ? t('readonly_revoked')
                    : licenseExpired
                      ? t('readonly_expired')
                      : t('readonly_inactive')}
                </strong>{' '}
                — {t('readonly_desc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReadOnlyMode(false)}
              className="px-3 py-1.5 bg-amber-600 text-white font-medium rounded-lg hover:bg-amber-700 whitespace-nowrap shrink-0"
            >
              {t('readonly_cta')}
            </button>
          </div>
        )}

        {/* Advance license / trial expiration reminder banner (<= 7 days left) */}
        {!effectiveReadOnly && expiryInfo.isExpiringSoon && !expiryBannerDismissed && expiryInfo.expiresAt && (
          <div
            className={`border-b px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs no-print ${
              (expiryInfo.daysRemaining ?? 7) <= 2
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CalendarClock
                className={`w-4 h-4 shrink-0 ${
                  (expiryInfo.daysRemaining ?? 7) <= 2 ? 'text-rose-600' : 'text-amber-600'
                }`}
              />
              <p className="leading-snug">
                <strong>
                  {licenseSession.kind === 'trial'
                    ? pick('Essai gratuit', 'Andrana maimaim-poana')
                    : pick('Rappel d’expiration', 'Fampahatsiahivana licence')}
                  {' : '}
                </strong>
                {(expiryInfo.hoursRemaining ?? 0) <= 48
                  ? pick(
                      `expire dans ${expiryInfo.hoursRemaining} h (le ${formatDateTime(expiryInfo.expiresAt)}).`,
                      `tapitra afaka ${expiryInfo.hoursRemaining} ora (ny ${formatDateTime(expiryInfo.expiresAt)}).`,
                    )
                  : pick(
                      `expire dans ${expiryInfo.daysRemaining} jour(s) — le ${formatDateTime(expiryInfo.expiresAt)}.`,
                      `tapitra afaka ${expiryInfo.daysRemaining} andro — ny ${formatDateTime(expiryInfo.expiresAt)}.`,
                    )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleNavigate('settings')}
                className={`px-3 py-1 rounded-md font-semibold text-white whitespace-nowrap ${
                  (expiryInfo.daysRemaining ?? 7) <= 2
                    ? 'bg-rose-700 hover:bg-rose-800'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {pick('Voir / Renouveler', 'Hijery / Hanavao')}
              </button>
              <button
                type="button"
                onClick={() => setExpiryBannerDismissed(true)}
                className="p-1 rounded hover:bg-black/5"
                aria-label={t('action_close')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8 min-w-0">
          {activeSection === 'dashboard' && (
            <PWAInstallBanner
              showBackupWarning={shouldWarnBackup}
              onOpenSettings={() => handleNavigate('settings')}
            />
          )}
          {activeSection === 'dashboard' && (
            <DashboardView
              state={state}
              onJump={handleDashboardJump}
              onOpenNewOrder={() => {
                if (effectiveReadOnly) {
                  blockReadOnly();
                  return;
                }
                handleNavigate('orders');
                setNewOrderOpen(true);
              }}
              onSelectOrder={openOrderInView}
            />
          )}
          {activeSection === 'orders' && (
            <OrdersView
              key={`orders-${viewResetKey}`}
              state={state}
              initialStatusFilter={ordersInitialFilter}
              initialSaleTypeFilter={ordersInitialSaleType}
              prefillCustomer={prefillCustomer}
              selectedOrder={selectedOrder}
              newOrderOpen={newOrderOpen}
              onClearPrefill={() => setPrefillCustomer(null)}
              onSelectOrder={openOrderInView}
              onSetNewOrderOpen={setNewOrderOpen}
              onAddOrder={handleAddOrder}
              onUpdateOrder={handleUpdateOrder}
              onDeleteOrder={handleDeleteOrder}
              onSettleOrderPayment={handleSettleOrderPayment}
              onAddCustomer={handleAddCustomer}
              onAddCourier={handleAddCourier}
              onNotify={notify}
            />
          )}
          {activeSection === 'products' && (
            <ProductsView
              key={`products-${viewResetKey}`}
              state={state}
              initialLowStockOnly={productsLowStockInit}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
              onAddCategory={handleAddCategory}
              onUpdateCategory={handleUpdateCategory}
              onDeleteCategory={handleDeleteCategory}
              onAddSupplier={handleAddSupplier}
              onNotify={notify}
            />
          )}
          {activeSection === 'customers' && (
            <CustomersView
              state={state}
              onAddCustomer={handleAddCustomer}
              onUpdateCustomer={handleUpdateCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onSelectOrder={openOrderInView}
              onCreateOrderForCustomer={(c) => {
                if (effectiveReadOnly) {
                  blockReadOnly();
                  return;
                }
                setPrefillCustomer({
                  name: c.name,
                  phone: c.phone,
                  city: c.city,
                  district: c.district,
                  channel: c.preferredChannel,
                });
                handleNavigate('orders');
                setNewOrderOpen(true);
              }}
              onNotify={notify}
            />
          )}
          {activeSection === 'suppliers' && (
            <SuppliersView
              key={`suppliers-${viewResetKey}`}
              state={state}
              initialTab={suppliersInitialTab}
              onAddSupplier={handleAddSupplier}
              onUpdateSupplier={handleUpdateSupplier}
              onDeleteSupplier={handleDeleteSupplier}
              onAddPurchase={handleAddPurchase}
              onUpdatePurchase={handleUpdatePurchase}
              onReceivePurchase={handleReceivePurchase}
              onDeletePurchase={handleDeletePurchase}
              onNotify={notify}
            />
          )}
          {activeSection === 'finance' && (
            <FinanceView
              key={`finance-${viewResetKey}`}
              state={state}
              initialTab={financeInitialTab}
              initialDirectionFilter={financeInitialDirection}
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onAddManualDebt={handleAddManualDebt}
              onUpdateManualDebt={handleUpdateManualDebt}
              onSettleOrderPayment={handleSettleOrderPayment}
              onSettlePurchasePayment={handleSettlePurchasePayment}
              onSettleManualDebt={handleSettleManualDebt}
              onDeleteManualDebt={handleDeleteManualDebt}
              onOpenOrder={openOrderInView}
              onNotify={notify}
            />
          )}
          {activeSection === 'logistics' && (
            <LogisticsView
              key={`logistics-${viewResetKey}`}
              state={state}
              initialTab={logisticsInitialTab}
              onUpdateOrder={handleUpdateOrder}
              onSettleCourierOrder={handleSettleCourierOrder}
              onAddCourier={handleAddCourier}
              onUpdateCourier={handleUpdateCourier}
              onDeleteCourier={handleDeleteCourier}
              onAddZone={handleAddZone}
              onUpdateZone={handleUpdateZone}
              onDeleteZone={handleDeleteZone}
              onSelectOrder={openOrderInView}
              onNotify={notify}
            />
          )}
          {activeSection === 'assistant' && (
            <AssistantView state={state} onNotify={notify} />
          )}
          {activeSection === 'settings' && (
            <SettingsCloudView
              state={state}
              securityConfig={securityConfig}
              licenseSession={licenseSession}
              onSecurityConfigChange={setSecurityConfig}
              onLockNow={() => setIsLocked(true)}
              onUpdateSettings={handleUpdateSettings}
              onImportState={handleImportState}
              onLoadDemoData={handleLoadDemoData}
              onClearAllData={handleClearAllData}
              onLicenseSessionChange={handleLicenseSessionChange}
              onNotify={notify}
            />
          )}
          {activeSection === 'guide' && <GuideView onNavigate={handleNavigate} />}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label={pick('Navigation principale', 'Fitetezana fototra')}
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white border-t border-slate-200 px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-0.5 no-print"
      >
        {MOBILE_PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 rounded-lg text-[10px] font-medium transition-colors ${
                isActive ? 'text-[#0F4C3A] bg-[#ECF4F1]/70' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="truncate max-w-full px-0.5">{t(item.labelKey)}</span>
              {item.id === 'orders' && pendingOrdersCount > 0 && (
                <span className="absolute top-0.5 right-2 min-w-[15px] h-3.5 px-1 rounded-full bg-[#0F4C3A] text-white text-[9px] font-mono flex items-center justify-center">
                  {pendingOrdersCount}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 rounded-lg text-[10px] font-medium transition-colors ${
            isSecondaryActive || mobileMenuOpen
              ? 'text-[#0F4C3A] bg-[#ECF4F1]/70'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <MoreHorizontal className="w-[18px] h-[18px]" />
          <span>{t('nav_mobile_more')}</span>
        </button>
      </nav>

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg sm:max-w-sm flex items-center justify-between gap-3 no-print"
        >
          <span className="leading-snug">{toast.message}</span>
          {toast.canUndo && undoStack.length > 0 && !effectiveReadOnly && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white font-semibold shrink-0 whitespace-nowrap"
            >
              <Undo2 className="w-3 h-3" />
              {t('action_undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

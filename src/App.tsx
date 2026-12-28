/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  BookOpen,
  Globe,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Sparkles,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppSection,
  BiznakaState,
  CashTransaction,
  Courier,
  Customer,
  DeliveryZone,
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
import { getOrderRemaining, getOrderTotal, getPurchaseUnitLandedCostAr } from './lib/format';
import { loadSecurityConfig } from './lib/security';
import { loadLocalState, saveLocalState } from './lib/storage';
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
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const THEME_META_COLORS: Record<string, string> = {
  emerald: '#0F4C3A',
  obsidian: '#0B1117',
  indigo: '#1E3A5F',
  terracotta: '#7A3420',
};

const NAV_ITEMS: Array<{ id: AppSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'orders', label: 'Commandes', icon: ShoppingBag },
  { id: 'products', label: 'Catalogue & stock', icon: Package },
  { id: 'customers', label: 'Clients', icon: Users },
  { id: 'suppliers', label: 'Fournisseurs & Chine', icon: Globe },
  { id: 'finance', label: 'Trésorerie & dettes', icon: Wallet },
  { id: 'logistics', label: 'Livreurs & tournées', icon: Truck },
  { id: 'assistant', label: 'Assistant IA', icon: Sparkles },
  { id: 'settings', label: 'Paramètres & Cloud', icon: Settings },
  { id: 'guide', label: 'Guide utilisateur', icon: BookOpen },
];

export default function App() {
  const [state, setState] = useState<BiznakaState>(() => loadLocalState());
  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(() => loadSecurityConfig());
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const cfg = loadSecurityConfig();
    if (cfg.pinHash) return true;
    return !cfg.dismissedSetup;
  });

  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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

  useEffect(() => {
    saveLocalState(state);
  }, [state]);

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
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (message: string) => setToast(message);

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
    setState((prev) => {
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
        const bought = order.items
          .filter((item) => item.productId === p.id)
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
    setState((prev) => {
      const oldOrder = prev.orders.find((o) => o.id === updated.id);
      let nextProducts = prev.products;
      if (oldOrder) {
        const deltaByProduct = new Map<string, number>();
        if (oldOrder.status !== 'annulee') {
          for (const item of oldOrder.items) {
            deltaByProduct.set(item.productId, (deltaByProduct.get(item.productId) || 0) + item.qty);
          }
        }
        if (updated.status !== 'annulee') {
          for (const item of updated.items) {
            deltaByProduct.set(item.productId, (deltaByProduct.get(item.productId) || 0) - item.qty);
          }
        }
        if (deltaByProduct.size > 0) {
          nextProducts = prev.products.map((p) => {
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
    setState((prev) => ({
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
    setState((prev) => {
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
    setState((prev) => ({
      ...prev,
      products: [product, ...prev.products],
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleUpdateProduct = (updated: Product) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleDeleteProduct = (productId: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleAddCategory = (cat: ProductCategory) => {
    setState((prev) => ({ ...prev, categories: [...prev.categories, cat] }));
  };
  const handleUpdateCategory = (cat: ProductCategory) => {
    setState((prev) => {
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
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== catId),
    }));
  };

  // --- Customers ---
  const handleAddCustomer = (customer: Customer) => {
    setState((prev) => ({ ...prev, customers: [customer, ...prev.customers] }));
  };
  const handleUpdateCustomer = (customer: Customer) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === customer.id ? customer : c)),
    }));
  };
  const handleDeleteCustomer = (customerId: string) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== customerId),
    }));
  };

  // --- Suppliers & Purchases ---
  const handleAddSupplier = (s: Supplier) => {
    setState((prev) => ({ ...prev, suppliers: [s, ...prev.suppliers] }));
  };
  const handleUpdateSupplier = (s: Supplier) => {
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((x) => (x.id === s.id ? s : x)),
    }));
  };
  const handleDeleteSupplier = (id: string) => {
    setState((prev) => ({ ...prev, suppliers: prev.suppliers.filter((x) => x.id !== id) }));
  };
  const handleAddPurchase = (po: PurchaseOrder) => {
    setState((prev) => ({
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
    setState((prev) => ({
      ...prev,
      purchases: prev.purchases.map((x) => (x.id === po.id ? po : x)),
    }));
  };
  const handleDeletePurchase = (id: string) => {
    setState((prev) => ({ ...prev, purchases: prev.purchases.filter((x) => x.id !== id) }));
  };
  const handleReceivePurchase = (poId: string) => {
    setState((prev) => {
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
    setState((prev) => {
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
    setState((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
  };
  const handleUpdateTransaction = (tx: CashTransaction) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === tx.id ? tx : t)),
    }));
  };
  const handleDeleteTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };
  const handleAddManualDebt = (d: ManualDebt) => {
    setState((prev) => ({
      ...prev,
      manualDebts: [d, ...prev.manualDebts],
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleUpdateManualDebt = (debt: ManualDebt) => {
    setState((prev) => ({
      ...prev,
      manualDebts: prev.manualDebts.map((d) => (d.id === debt.id ? debt : d)),
      updatedAt: new Date().toISOString(),
    }));
  };
  const handleSettleManualDebt = (debtId: string, amountAr: number, wallet: PaymentMethod) => {
    setState((prev) => {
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
    setState((prev) => ({ ...prev, manualDebts: prev.manualDebts.filter((d) => d.id !== id) }));
  };

  // --- Couriers & Zones ---
  const handleAddCourier = (c: Courier) => {
    setState((prev) => ({ ...prev, couriers: [...prev.couriers, c] }));
  };
  const handleUpdateCourier = (c: Courier) => {
    setState((prev) => ({
      ...prev,
      couriers: prev.couriers.map((x) => (x.id === c.id ? c : x)),
    }));
  };
  const handleDeleteCourier = (id: string) => {
    setState((prev) => ({ ...prev, couriers: prev.couriers.filter((x) => x.id !== id) }));
  };
  const handleAddZone = (z: DeliveryZone) => {
    setState((prev) => ({ ...prev, zones: [...prev.zones, z] }));
  };
  const handleUpdateZone = (z: DeliveryZone) => {
    setState((prev) => ({
      ...prev,
      zones: prev.zones.map((x) => (x.id === z.id ? z : x)),
    }));
  };
  const handleDeleteZone = (id: string) => {
    setState((prev) => ({ ...prev, zones: prev.zones.filter((x) => x.id !== id) }));
  };

  const handleUpdateSettings = (settings: ShopSettings) => {
    setState((prev) => ({ ...prev, settings, updatedAt: new Date().toISOString() }));
  };
  const handleImportState = (next: BiznakaState) => {
    setState({ ...next, updatedAt: new Date().toISOString() });
  };
  const handleLoadDemoData = () => {
    setSelectedOrderId(null);
    setState((prev) => ({
      ...INITIAL_STATE,
      settings: {
        ...INITIAL_STATE.settings,
        theme: prev.settings.theme || INITIAL_STATE.settings.theme,
        ownerAvatarUrl: prev.settings.ownerAvatarUrl,
        ownerAvatarSizeKb: prev.settings.ownerAvatarSizeKb,
      },
      updatedAt: new Date().toISOString(),
    }));
    notify('Données d’exemple Atelier Soa Tana chargées.');
  };
  const handleClearAllData = ({ resetCatalogConfig }: { resetCatalogConfig: boolean }) => {
    setSelectedOrderId(null);
    setState((prev) => ({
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
    notify('Toutes les données métier ont été effacées. Vous démarrez à zéro.');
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

  if (isLocked) {
    return (
      <>
        <LockScreen
          config={securityConfig}
          shopName={state.settings.shopName}
          ownerName={state.settings.ownerName}
          ownerAvatarUrl={ownerAvatar}
          onConfigChange={setSecurityConfig}
          onUnlock={() => setIsLocked(false)}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen no-print">
        <div className="h-16 px-6 flex items-center border-b border-slate-100">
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
                  <span className="truncate">{item.label}</span>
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

        <div className="p-4 border-t border-slate-100 space-y-3">
          <PWAInstallButton className="w-full" />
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
        </div>
      </aside>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/40 backdrop-blur-[1px] no-print">
          <div className="w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
              <BiznakaLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Fermer le menu"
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
                      {item.label}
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
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400">{APP_NAME}</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-medium text-slate-900 truncate">{activeNavMeta.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
              {state.settings.city} · MGA (Ar)
            </span>
            <PWAInstallButton compact className="lg:hidden" />
            {securityConfig.pinHash && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                title="Verrouiller l’application"
                aria-label="Verrouiller l’application"
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0F4C3A] transition-colors"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavigate('guide')}
              className="text-xs font-medium text-[#0F4C3A] hover:underline whitespace-nowrap shrink-0"
            >
              Guide
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1340px] mx-auto px-4 sm:px-8 py-8">
          {activeSection === 'dashboard' && (
            <DashboardView
              state={state}
              onJump={handleDashboardJump}
              onOpenNewOrder={() => {
                setActiveSection('orders');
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
                setPrefillCustomer({
                  name: c.name,
                  phone: c.phone,
                  city: c.city,
                  district: c.district,
                  channel: c.preferredChannel,
                });
                setActiveSection('orders');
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
              onSecurityConfigChange={setSecurityConfig}
              onLockNow={() => setIsLocked(true)}
              onUpdateSettings={handleUpdateSettings}
              onImportState={handleImportState}
              onLoadDemoData={handleLoadDemoData}
              onClearAllData={handleClearAllData}
              onNotify={notify}
            />
          )}
          {activeSection === 'guide' && <GuideView onNavigate={handleNavigate} />}
        </main>
      </div>

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg max-w-sm no-print"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

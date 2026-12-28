/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Menu,
  Package,
  Palette,
  ShoppingBag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type {
  AppSection,
  BiznakaState,
  Customer,
  Order,
  Product,
  ShopSettings,
} from './types/biznaka';
import { MERCHANT_AVATAR_URL } from './data/seed';
import { loadLocalState, saveLocalState } from './lib/storage';
import { BiznakaLogo } from './components/BiznakaLogo';
import { DashboardView } from './components/DashboardView';
import { OrdersView } from './components/OrdersView';
import { ProductsView } from './components/ProductsView';
import { CustomersView } from './components/CustomersView';
import { LogisticsView } from './components/LogisticsView';
import { BrandAndCloudView } from './components/BrandAndCloudView';

const NAV_ITEMS: Array<{ id: AppSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'orders', label: 'Commandes', icon: ShoppingBag },
  { id: 'products', label: 'Catalogue & stock', icon: Package },
  { id: 'customers', label: 'Clients', icon: Users },
  { id: 'logistics', label: 'Livraisons & MM', icon: Truck },
  { id: 'brand', label: 'Logo & Cloudflare', icon: Palette },
];

export default function App() {
  const [state, setState] = useState<BiznakaState>(() => loadLocalState());
  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (message: string) => setToast(message);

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

      // Decrement product stock cleanly
      const nextProducts = prev.products.map((p) => {
        const bought = order.items
          .filter((item) => item.productId === p.id)
          .reduce((sum, item) => sum + item.qty, 0);
        return bought > 0 ? { ...p, stock: Math.max(0, p.stock - bought) } : p;
      });

      return {
        ...prev,
        orders: [order, ...prev.orders],
        customers: nextCustomers,
        products: nextProducts,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleUpdateOrder = (updated: Order) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === updated.id ? updated : o)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleDeleteOrder = (orderId: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== orderId),
      updatedAt: new Date().toISOString(),
    }));
  };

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

  const handleAddCustomer = (customer: Customer) => {
    setState((prev) => ({
      ...prev,
      customers: [customer, ...prev.customers],
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleUpdateSettings = (settings: ShopSettings) => {
    setState((prev) => ({
      ...prev,
      settings,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleImportState = (next: BiznakaState) => {
    setState({
      ...next,
      updatedAt: new Date().toISOString(),
    });
  };

  const openOrderInView = (order: Order | null) => {
    if (!order) {
      setSelectedOrderId(null);
      return;
    }
    setSelectedOrderId(order.id);
    if (activeSection !== 'orders') {
      setActiveSection('orders');
    }
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F6F7F8] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen no-print">
        <div className="h-16 px-6 flex items-center border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="focus:outline-none"
          >
            <BiznakaLogo concept={state.settings.defaultLogo} size="md" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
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

        <div className="p-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => handleNavigate('brand')}
            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 transition-colors text-left"
          >
            <img
              src={MERCHANT_AVATAR_URL}
              alt={state.settings.ownerName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">
                {state.settings.shopName}
              </p>
              <p className="text-xs text-slate-500 truncate">{state.settings.ownerName}</p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/40 backdrop-blur-[1px] no-print">
          <div className="w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
              <BiznakaLogo concept={state.settings.defaultLogo} size="sm" />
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
                    className={`w-full flex items-center justify-between gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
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
        {/* Top bar */}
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
              <span className="hidden sm:inline text-slate-400">BIZNAKA</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-medium text-slate-900 truncate">{activeNavMeta.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
              {state.settings.city} · MGA (Ar)
            </span>
            <button
              type="button"
              onClick={() => handleNavigate('brand')}
              className="text-xs font-medium text-[#0F4C3A] hover:underline whitespace-nowrap shrink-0"
            >
              Propositions de logo
            </button>
          </div>
        </header>

        {/* Viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-8 py-8">
          {activeSection === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={handleNavigate}
              onOpenNewOrder={() => {
                setActiveSection('orders');
                setNewOrderOpen(true);
              }}
              onSelectOrder={openOrderInView}
            />
          )}
          {activeSection === 'orders' && (
            <OrdersView
              state={state}
              selectedOrder={selectedOrder}
              newOrderOpen={newOrderOpen}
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
              state={state}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
              onNotify={notify}
            />
          )}
          {activeSection === 'customers' && (
            <CustomersView
              state={state}
              onAddCustomer={handleAddCustomer}
              onNotify={notify}
            />
          )}
          {activeSection === 'logistics' && (
            <LogisticsView
              state={state}
              onUpdateOrder={handleUpdateOrder}
              onSelectOrder={openOrderInView}
              onNotify={notify}
            />
          )}
          {activeSection === 'brand' && (
            <BrandAndCloudView
              state={state}
              onUpdateSettings={handleUpdateSettings}
              onImportState={handleImportState}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Subtle toast notification */}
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

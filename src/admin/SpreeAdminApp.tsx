import React, { useState, useEffect } from 'react';
import { LoginPage } from './pages/LoginPage';
import { AdminLayout, type AdminTab } from './components/AdminLayout';
import { OverviewPage } from './pages/OverviewPage';
import { OrdersPage } from './pages/OrdersPage';
import { ShipmentTrackingPage } from './pages/ShipmentTrackingPage';
import { ProductsPage } from './pages/ProductsPage';
import { InventoryPage } from './pages/InventoryPage';
import { CustomersPage } from './pages/CustomersPage';
import { RemindersPage } from './pages/RemindersPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { BlogsPage } from './pages/BlogsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { storeService } from '../services/storeService';
import { reviewService } from '../services/reviewService';
import type { Order, Product, StoreInventory, CustomerRecord, SalesAnalytics } from '../types/ecommerce';

interface SpreeAdminAppProps {
  onBackToStore: () => void;
}

export const SpreeAdminApp: React.FC<SpreeAdminAppProps> = ({ onBackToStore }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);
  const [currentTab, setCurrentTab] = useState<AdminTab>(() => {
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('tibra_admin_active_tab');
      if (saved && ['overview','orders','tracking','products','inventory','customers','reviews','blogs','reminders','reports','settings'].includes(saved)) {
        return saved as AdminTab;
      }
    }
    return 'overview';
  });
  const [selectedOrderForModal, setSelectedOrderForModal] = useState<Order | null>(null);

  // Persist the active tab so page refresh stays on the same screen
  useEffect(() => {
    sessionStorage.setItem('tibra_admin_active_tab', currentTab);
  }, [currentTab]);

  // Live state
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<StoreInventory[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [analytics, setAnalytics] = useState<SalesAnalytics>({
    totalRevenue: 0,
    totalOrders: 0,
    totalUnitsSold: 0,
    averageOrderValue: 0,
    conversionRate: 4.8,
    pendingCount: 0,
    dispatchedCount: 0,
    deliveredCount: 0
  });
  const [pendingReviewsCount, setPendingReviewsCount] = useState<number>(0);

  const refreshAll = () => {
    setOrders(storeService.getOrders());
    setProducts(storeService.getProducts());
    setInventory(storeService.getInventory());
    setCustomers(storeService.getCustomers());
    setAnalytics(storeService.getAnalytics());

    // Sync reviews stats for pending badge
    reviewService.fetchAdminReviews().then(res => {
      if (res.success && res.stats) {
        setPendingReviewsCount(res.stats.pendingCount);
      }
    }).catch(() => {});
  };

  useEffect(() => {
    let active = true;
    storeService.verifyServerSession().then((res) => {
      if (!active) return;
      setIsAuthenticated(res.authenticated);
      setIsAuthChecking(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    refreshAll();

    // Immediately sync latest orders from server API
    storeService.syncOrdersFromApi().then(() => {
      refreshAll();
    }).catch(err => console.warn('Could not sync orders on mount:', err));

    // Periodic incremental sync every 12 seconds (fetches only newly created or updated orders)
    const syncInterval = setInterval(() => {
      storeService.syncIncrementalOrders().catch(() => {});
    }, 12000);

    const handleOrders = () => refreshAll();
    const handleProducts = () => refreshAll();
    const handleInventory = () => refreshAll();

    window.addEventListener('tibra_orders_updated', handleOrders);
    window.addEventListener('tibra_products_updated', handleProducts);
    window.addEventListener('tibra_inventory_updated', handleInventory);
    window.addEventListener('purefix_orders_updated', handleOrders);
    window.addEventListener('purefix_products_updated', handleProducts);
    window.addEventListener('purefix_inventory_updated', handleInventory);

    return () => {
      clearInterval(syncInterval);
      window.removeEventListener('tibra_orders_updated', handleOrders);
      window.removeEventListener('tibra_products_updated', handleProducts);
      window.removeEventListener('tibra_inventory_updated', handleInventory);
      window.removeEventListener('purefix_orders_updated', handleOrders);
      window.removeEventListener('purefix_products_updated', handleProducts);
      window.removeEventListener('purefix_inventory_updated', handleInventory);
    };
  }, [isAuthenticated]);

  const handleLogout = () => {
    storeService.logout();
    setIsAuthenticated(false);
  };

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center text-sm text-zinc-600 font-medium">
        Verifying secure admin session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginPage
        onSuccess={() => setIsAuthenticated(true)}
        onBackToStore={onBackToStore}
      />
    );
  }

  const lowStockCount = inventory.filter(i => i.stock <= i.threshold).length;
  const currentUser = storeService.getCurrentUser();

  const handleOpenOrderModal = (order: Order) => {
    setSelectedOrderForModal(order);
    setCurrentTab('orders');
  };

  return (
    <AdminLayout
      currentTab={currentTab}
      onSelectTab={setCurrentTab}
      onLogout={handleLogout}
      onBackToStore={onBackToStore}
      pendingOrdersCount={analytics.pendingCount}
      lowStockCount={lowStockCount}
      pendingReviewsCount={pendingReviewsCount}
      currentUser={currentUser}
    >
      {currentTab === 'overview' && (
        <OverviewPage
          analytics={analytics}
          orders={orders}
          inventory={inventory}
          onNavigateTab={setCurrentTab}
          onOpenOrderModal={handleOpenOrderModal}
        />
      )}

      {currentTab === 'orders' && (
        <OrdersPage
          orders={orders}
          onRefresh={refreshAll}
          selectedOrderForModal={selectedOrderForModal}
          onClearSelectedOrder={() => setSelectedOrderForModal(null)}
        />
      )}

      {currentTab === 'tracking' && (
        <ShipmentTrackingPage
          orders={orders}
          onRefresh={refreshAll}
        />
      )}

      {currentTab === 'products' && (
        <ProductsPage
          products={products}
          onRefresh={refreshAll}
          onBackToStore={onBackToStore}
        />
      )}

      {currentTab === 'inventory' && (
        <InventoryPage
          inventory={inventory}
          onRefresh={refreshAll}
        />
      )}

      {currentTab === 'customers' && (
        <CustomersPage
          customers={customers}
          orders={orders}
          onOpenOrderModal={handleOpenOrderModal}
        />
      )}

      {currentTab === 'reminders' && (
        <RemindersPage
          orders={orders}
          customers={customers}
        />
      )}

      {currentTab === 'reviews' && (
        <ReviewsPage onRefresh={refreshAll} />
      )}

      {currentTab === 'blogs' && (
        <BlogsPage
          onRefresh={refreshAll}
          onBackToStore={onBackToStore}
        />
      )}

      {currentTab === 'reports' && (
        <ReportsPage
          analytics={analytics}
          orders={orders}
          products={products}
        />
      )}

      {currentTab === 'settings' && (
        <SettingsPage />
      )}
    </AdminLayout>
  );
};

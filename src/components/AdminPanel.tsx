import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  updateDoc,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  BarChart3,
  Database,
  Download,
  Globe,
  HelpCircle,
  LayoutDashboard,
  Moon,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store as StoreIcon,
  Sun,
  Tag,
  Upload,
} from 'lucide-react';
import {
  AreaRequest,
  Banner,
  Category,
  Coupon,
  FeeSettings,
  HelpRequest,
  Language,
  Order,
  OrderHistoryEntry,
  Product,
  RiderProfile,
  Store,
  UserProfile,
} from '../types';
import { db } from '../lib/firebase';
import { downloadCSV, formatINR } from '../lib/geo';
import { STATUS_LABELS, t } from '../lib/i18n';
import {
  addOrderHistory,
  adminApproveHelpRequest,
  adminAssignRoleByEmail,
  adminSaveBanner,
  adminSaveCoupon,
  adminSaveFees,
  adminSaveProduct,
  adminSaveStore,
  assignRiderToOrder,
  seedInitialData,
} from '../lib/orderService';
import { LeafletMap, MapMarkerPoint } from './LeafletMap';

type AdminTab = 'dashboard' | 'orders' | 'products' | 'stores' | 'coupons' | 'help' | 'reports';

interface AdminPanelProps {
  lang: Language;
  dark: boolean;
  user: UserProfile | null;
  stores: Store[];
  categories: Category[];
  products: Product[];
  banners: Banner[];
  coupons: Coupon[];
  fees: FeeSettings;
  catalogIsLive: boolean;
  onToggleLang: () => void;
  onToggleDark: () => void;
  onBackHub: () => void;
  onSignIn: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  lang,
  dark,
  user,
  stores,
  categories,
  products,
  banners,
  coupons,
  fees,
  catalogIsLive,
  onToggleLang,
  onToggleDark,
  onBackHub,
  onSignIn,
}) => {
  const tr = t(lang);
  const authorized = Boolean(user && user.role === 'admin');

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [orders, setOrders] = useState<Order[]>([]);
  const [riders, setRiders] = useState<RiderProfile[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>([]);
  const [areaRequests, setAreaRequests] = useState<AreaRequest[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderHistory, setSelectedOrderHistory] = useState<{
    order: Order;
    entries: OrderHistoryEntry[];
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Forms state
  const [roleEmail, setRoleEmail] = useState('');
  const [roleTarget, setRoleTarget] = useState<UserProfile['role']>('store_staff');
  const [roleStoreId, setRoleStoreId] = useState(stores[0]?.id || 'store_greenpark');

  const [feeDraft, setFeeDraft] = useState<FeeSettings>(fees);
  const [couponDraft, setCouponDraft] = useState<Coupon>({
    code: '',
    description: '',
    descriptionHi: '',
    type: 'flat',
    value: 50,
    minOrder: 250,
    maxDiscount: 50,
    singleUsePerUser: false,
    active: true,
  });
  const [bannerDraft, setBannerDraft] = useState<Banner>(
    banners[0] || {
      id: 'banner_welcome',
      title: 'Fresh groceries at your door in 10 minutes',
      titleHi: 'ताज़ा किराना सिर्फ़ 10 मिनट में',
      subtitle: 'Use WELCOME50 for ₹50 off.',
      subtitleHi: 'WELCOME50 लगाएँ और ₹50 बचाएँ।',
      couponCode: 'WELCOME50',
      active: true,
    }
  );
  const [newProd, setNewProd] = useState({
    id: '',
    name: '',
    nameHi: '',
    categoryId: categories[0]?.id || 'cat_veg',
    packSize: '500 g',
    mrp: 50,
    price: 42,
    shelfLocation: 'A-09',
    svgType: 'tomato',
    s1: 20,
    s2: 20,
  });

  useEffect(() => {
    setFeeDraft(fees);
  }, [fees]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!authorized) return;
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))),
      (err) => console.warn('Admin orders listener:', err.message)
    );
    const unsubRiders = onSnapshot(
      query(collection(db, 'riders'), limit(50)),
      (snap) => setRiders(snap.docs.map((d) => d.data() as RiderProfile)),
      (err) => console.warn('Admin riders listener:', err.message)
    );
    const unsubHelp = onSnapshot(
      query(collection(db, 'helpRequests'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setHelpRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HelpRequest, 'id'>) }))),
      (err) => console.warn('Admin help listener:', err.message)
    );
    const unsubArea = onSnapshot(
      query(collection(db, 'areaRequests'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setAreaRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AreaRequest, 'id'>) }))),
      (err) => console.warn('Admin area listener:', err.message)
    );
    getDocs(query(collection(db, 'users'), limit(100)))
      .then((snap) => setUsersList(snap.docs.map((d) => d.data() as UserProfile)))
      .catch(() => undefined);

    return () => {
      unsubOrders();
      unsubRiders();
      unsubHelp();
      unsubArea();
    };
  }, [authorized]);

  const metrics = useMemo(() => {
    const valid = orders.filter((o) => !['cancelled', 'rejected'].includes(o.status));
    const revenue = valid.reduce((s, o) => s + o.total, 0);
    const late = orders.filter(
      (o) =>
        ['placed', 'accepted', 'packing', 'ready', 'picked_up'].includes(o.status) &&
        Date.now() - new Date(o.createdAt).getTime() > 15 * 60000
    ).length;
    const onlineRiders = riders.filter((r) => r.online).length;
    return { totalOrders: orders.length, revenue, late, onlineRiders };
  }, [orders, riders]);

  const salesByDayChart = useMemo(() => {
    const map: Record<string, number> = {};
    orders
      .filter((o) => !['cancelled', 'rejected'].includes(o.status))
      .forEach((o) => {
        const day = o.createdAt.slice(0, 10);
        map[day] = (map[day] || 0) + o.total;
      });
    return Object.entries(map)
      .sort()
      .slice(-7)
      .map(([day, sales]) => ({ day: day.slice(5), sales }));
  }, [orders]);

  const fleetMarkers: MapMarkerPoint[] = useMemo(() => {
    const pts: MapMarkerPoint[] = stores.map((s) => ({
      id: s.id,
      lat: s.lat,
      lng: s.lng,
      label: s.name,
      kind: 'store',
    }));
    riders.forEach((r) => {
      pts.push({ id: r.userId, lat: r.lat, lng: r.lng, label: r.name, kind: 'rider' });
    });
    return pts;
  }, [stores, riders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q)
    );
  }, [orders, orderSearch]);

  const loadOrderHistory = async (ord: Order) => {
    const snap = await getDocs(
      query(collection(db, 'orders', ord.id, 'history'), orderBy('createdAt', 'desc'), limit(40))
    );
    const entries = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OrderHistoryEntry, 'id'>),
    }));
    setSelectedOrderHistory({ order: ord, entries });
  };

  const handleRefundOrder = async (ord: Order) => {
    const now = new Date().toISOString();
    await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'users', ord.customerId);
      const custSnap = await tx.get(custRef);
      tx.update(doc(db, 'orders', ord.id), {
        status: 'cancelled',
        paymentStatus: 'refunded',
        updatedAt: now,
      });
      if (custSnap.exists() && ord.total > 0) {
        const bal = Number(custSnap.data().walletBalance || 0);
        tx.update(custRef, { walletBalance: bal + ord.total, updatedAt: now });
        tx.set(doc(db, 'users', ord.customerId, 'walletTransactions', `wtx_${Date.now()}`), {
          ownerId: ord.customerId,
          amount: ord.total,
          type: 'credit',
          reason: `Admin refund for ${ord.orderNumber}`,
          orderId: ord.id,
          createdAt: now,
        });
      }
    });
    await addOrderHistory(ord.id, 'cancelled', user!, `Cancelled & refunded ₹${ord.total} by admin`);
    notify(`Refunded ${formatINR(ord.total)} to customer wallet`);
  };

  const handleCsvImport = async (file: File) => {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      notify('CSV must have header row + at least 1 product row.');
      return;
    }
    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
      if (cols.length < 7) continue;
      const [id, name, nameHi, categoryId, packSize, mrp, price, shelf, svgType, s1, s2] = cols;
      await adminSaveProduct({
        id: id || `csv_${Date.now()}_${i}`,
        name: name || 'Item',
        nameHi: nameHi || name || 'सामान',
        categoryId: categoryId || 'cat_veg',
        packSize: packSize || '1 pc',
        mrp: Number(mrp) || 50,
        price: Number(price) || 40,
        shelfLocation: shelf || 'A-01',
        svgType: svgType || 'tomato',
        active: true,
        stockByStore: {
          store_greenpark: Number(s1) || 10,
          store_lakeview: Number(s2) || 10,
        },
      });
      imported += 1;
    }
    notify(`Imported ${imported} product(s) from CSV`);
  };

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 mx-auto text-[#EAB308]" />
          <h1 className="text-xl font-bold">{tr.adminPanel}</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            {lang === 'hi'
              ? 'यह पैनल केवल एडमिन के लिए है।'
              : 'Administrator access only. Sign in with the admin Google account.'}
          </p>
          {!user ? (
            <button onClick={onSignIn} className="w-full py-3 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-sm font-bold cursor-pointer">
              {tr.signInGoogle}
            </button>
          ) : (
            <p className="text-xs text-red-600">Signed in as {user.email} ({user.role})</p>
          )}
          <button onClick={onBackHub} className="w-full py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm cursor-pointer">
            {tr.openHub}
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'dashboard', label: lang === 'hi' ? 'डैशबोर्ड' : 'Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: lang === 'hi' ? 'ऑर्डर' : 'Orders', icon: ShoppingBag },
    { id: 'products', label: lang === 'hi' ? 'उत्पाद' : 'Products', icon: Package },
    { id: 'stores', label: lang === 'hi' ? 'स्टोर व रोल' : 'Stores & Roles', icon: StoreIcon },
    { id: 'coupons', label: lang === 'hi' ? 'कूपन व शुल्क' : 'Offers & Fees', icon: Tag },
    { id: 'help', label: lang === 'hi' ? 'सहायता' : `Help (${helpRequests.filter((h) => h.status === 'pending').length})`, icon: HelpCircle },
    { id: 'reports', label: lang === 'hi' ? 'रिपोर्ट' : 'Reports', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] text-[#111111] dark:text-[#F8F6F1] flex">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-[#0E0E0E] text-[#FACC15] text-sm font-medium shadow-xl">
          {toast}
        </div>
      )}

      {/* Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212] p-4 gap-6">
        <div className="flex items-center justify-between">
          <button onClick={onBackHub} className="inline-flex items-center gap-2 font-bold text-base cursor-pointer">
            <ArrowLeft className="w-4 h-4" />
            TezThela Admin
          </button>
        </div>

        <nav className="space-y-1 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
                  tab === item.id
                    ? 'bg-[#0E0E0E] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0E0E0E]'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          disabled={seeding}
          onClick={async () => {
            setSeeding(true);
            try {
              await seedInitialData();
              notify('Live catalog synced to Firestore (2 stores, 12 categories, 60 items, 3 coupons)!');
            } catch (e) {
              notify((e as Error).message);
            } finally {
              setSeeding(false);
            }
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0E0E0E] text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <Database className="w-3.5 h-3.5" />
          {seeding ? 'Syncing...' : tr.syncCatalog}
        </button>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 border-b border-neutral-200 dark:border-neutral-800 bg-[#FAF7F0]/95 dark:bg-[#0D0D0D]/95 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
            <button onClick={onBackHub} className="lg:hidden p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-base font-bold whitespace-nowrap">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
            {!catalogIsLive && (
              <button
                disabled={seeding}
                onClick={async () => {
                  setSeeding(true);
                  await seedInitialData();
                  setSeeding(false);
                  notify('Live catalog synced!');
                }}
                className="lg:hidden px-3 py-1 rounded-lg bg-[#FACC15] text-[#0E0E0E] text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {tr.syncCatalog}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={onToggleLang} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold cursor-pointer">
              <Globe className="w-3.5 h-3.5" />
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>
            <button onClick={onToggleDark} className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer">
              {dark ? <Sun className="w-4 h-4 text-[#FACC15]" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Admin Tabs */}
        <div className="lg:hidden flex gap-1.5 px-4 py-2 overflow-x-auto no-scrollbar border-b border-neutral-200 dark:border-neutral-800">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === item.id ? 'bg-[#0E0E0E] text-[#FACC15]' : 'bg-white dark:bg-[#181818]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="p-4 sm:p-6 space-y-6 max-w-7xl w-full">
          {tab === 'dashboard' && (
            <div className="space-y-6">
              {!catalogIsLive && (
                <div className="p-4 rounded-2xl bg-[#FACC15]/20 border border-[#EAB308] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium">
                    Firestore catalog is empty. Click once to load the 2 stores, 12 categories, 60 products, 3 coupons, banner & fee settings into your live database.
                  </p>
                  <button
                    disabled={seeding}
                    onClick={async () => {
                      setSeeding(true);
                      await seedInitialData();
                      setSeeding(false);
                      notify('Live catalog synced!');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0E0E0E] text-[#FACC15] text-xs font-bold cursor-pointer"
                  >
                    {seeding ? 'Syncing...' : tr.syncCatalog}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5">
                  <p className="text-xs text-neutral-500">Orders</p>
                  <p className="text-2xl font-bold mt-1">{metrics.totalOrders}</p>
                </div>
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5">
                  <p className="text-xs text-neutral-500">Gross Sales</p>
                  <p className="text-2xl font-bold mt-1 text-[#CA8A04] dark:text-[#FACC15]">{formatINR(metrics.revenue)}</p>
                </div>
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5">
                  <p className="text-xs text-neutral-500">Late Orders (&gt;15m)</p>
                  <p className="text-2xl font-bold mt-1 text-red-600">{metrics.late}</p>
                </div>
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5">
                  <p className="text-xs text-neutral-500">Online Riders</p>
                  <p className="text-2xl font-bold mt-1 text-emerald-600">{metrics.onlineRiders}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold">Sales by Day (₹)</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={salesByDayChart.length > 0 ? salesByDayChart : [{ day: 'Today', sales: 0 }]}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="day" fontSize={12} />
                        <YAxis fontSize={12} />
                        <Tooltip />
                        <Bar dataKey="sales" fill="#EAB308" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold">Live Hubs & Riders Map</h2>
                  <LeafletMap
                    center={[stores[0]?.lat ?? 28.5594, stores[0]?.lng ?? 77.2066]}
                    zoom={12}
                    heightClass="h-64"
                    markers={fleetMarkers}
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order number, customer, status..."
                className="max-w-md w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 text-sm"
              />
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <tr>
                      <th className="p-3">Order</th>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Total</th>
                      <th className="p-3">Rider</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {filteredOrders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="p-3 font-mono font-bold">{ord.orderNumber}</td>
                        <td className="p-3">{ord.customerName}</td>
                        <td className="p-3">{STATUS_LABELS[ord.status][lang]}</td>
                        <td className="p-3 font-semibold">{formatINR(ord.total)}</td>
                        <td className="p-3">{ord.riderName || '—'}</td>
                        <td className="p-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => void loadOrderHistory(ord)}
                            className="px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                          >
                            History
                          </button>
                          {!ord.riderId && riders.length > 0 && ['ready', 'accepted', 'packing'].includes(ord.status) && (
                            <button
                              onClick={async () => {
                                await assignRiderToOrder(ord, riders[0], user!);
                                notify(`Assigned ${riders[0].name}`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#FACC15] text-[#0E0E0E] font-semibold cursor-pointer"
                            >
                              Assign Rider
                            </button>
                          )}
                          {ord.status !== 'cancelled' && ord.paymentStatus !== 'refunded' && (
                            <button
                              onClick={() => void handleRefundOrder(ord)}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                            >
                              Cancel & Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedOrderHistory && (
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                  <div className="flex justify-between">
                    <h3 className="text-sm font-bold">Audit History — {selectedOrderHistory.order.orderNumber}</h3>
                    <button onClick={() => setSelectedOrderHistory(null)} className="text-xs cursor-pointer">Close</button>
                  </div>
                  <div className="space-y-2 text-xs">
                    {selectedOrderHistory.entries.map((h) => (
                      <div key={h.id} className="flex justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-2">
                        <div>
                          <p className="font-semibold">{h.status} · {h.actorName} ({h.actorRole})</p>
                          <p className="text-neutral-500">{h.note}</p>
                        </div>
                        <span className="text-neutral-400 shrink-0">{new Date(h.createdAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'products' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm font-bold">Add / Edit Product</h2>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E0E0E] text-[#FACC15] text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Import CSV
                    <input
                      type="file"
                      accept=".csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleCsvImport(f);
                      }}
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <input value={newProd.id} onChange={(e) => setNewProd({ ...newProd, id: e.target.value })} placeholder="ID (e.g. p61)" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} placeholder="Name (EN)" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input value={newProd.nameHi} onChange={(e) => setNewProd({ ...newProd, nameHi: e.target.value })} placeholder="नाम (हिंदी)" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <select value={newProd.categoryId} onChange={(e) => setNewProd({ ...newProd, categoryId: e.target.value })} className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1C1C1C]">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input value={newProd.packSize} onChange={(e) => setNewProd({ ...newProd, packSize: e.target.value })} placeholder="Pack size" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input type="number" value={newProd.mrp} onChange={(e) => setNewProd({ ...newProd, mrp: Number(e.target.value) })} placeholder="MRP" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input type="number" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: Number(e.target.value) })} placeholder="Selling Price" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input value={newProd.shelfLocation} onChange={(e) => setNewProd({ ...newProd, shelfLocation: e.target.value })} placeholder="Shelf (A-09)" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                </div>
                <button
                  onClick={async () => {
                    const pid = newProd.id.trim() || `p_${Date.now()}`;
                    await adminSaveProduct({
                      id: pid,
                      name: newProd.name || 'New Product',
                      nameHi: newProd.nameHi || newProd.name || 'नया सामान',
                      categoryId: newProd.categoryId,
                      packSize: newProd.packSize,
                      mrp: newProd.mrp,
                      price: newProd.price,
                      shelfLocation: newProd.shelfLocation,
                      svgType: newProd.svgType,
                      active: true,
                      stockByStore: { store_greenpark: newProd.s1, store_lakeview: newProd.s2 },
                    });
                    notify(`Saved product ${pid}`);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-xs font-bold cursor-pointer"
                >
                  Save Product
                </button>
              </div>

              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <tr>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Name</th>
                      <th className="p-3">MRP / Price</th>
                      <th className="p-3">Shelf</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Toggle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="p-3 font-mono">{p.id}</td>
                        <td className="p-3 font-medium">{p.name} / {p.nameHi}</td>
                        <td className="p-3">{formatINR(p.mrp)} / <strong>{formatINR(p.price)}</strong></td>
                        <td className="p-3 font-mono">{p.shelfLocation}</td>
                        <td className="p-3">{p.active ? 'Visible' : 'Hidden'}</td>
                        <td className="p-3 text-right">
                          <button
                            onClick={async () => {
                              await adminSaveProduct({ ...p, active: !p.active });
                              notify(`${p.name} ${p.active ? 'hidden' : 'shown'}`);
                            }}
                            className="px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                          >
                            {p.active ? 'Hide' : 'Show'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'stores' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-bold">Assign Role by Email</h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <input value={roleEmail} onChange={(e) => setRoleEmail(e.target.value)} placeholder="user@example.com" className="px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <select value={roleTarget} onChange={(e) => setRoleTarget(e.target.value as UserProfile['role'])} className="px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1D1D1D]">
                    <option value="customer">customer</option>
                    <option value="store_staff">store_staff</option>
                    <option value="rider">rider</option>
                    <option value="admin">admin</option>
                  </select>
                  <select value={roleStoreId} onChange={(e) => setRoleStoreId(e.target.value)} className="px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1D1D1D]">
                    {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <button
                    onClick={async () => {
                      if (!roleEmail.trim()) return;
                      const match = usersList.find((u) => u.email.toLowerCase() === roleEmail.trim().toLowerCase());
                      await adminAssignRoleByEmail(roleEmail, roleTarget, roleStoreId, match);
                      notify(`Assigned ${roleTarget} to ${roleEmail}`);
                      setRoleEmail('');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#FACC15] text-[#0E0E0E] font-bold cursor-pointer"
                  >
                    Assign Role
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {stores.map((st) => (
                  <div key={st.id} className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                    <h3 className="text-base font-bold">{st.name}</h3>
                    <p className="text-xs text-neutral-500">{st.address}</p>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <label className="space-y-1">
                        <span className="text-neutral-500">Radius (km)</span>
                        <input
                          type="number"
                          step="0.5"
                          defaultValue={st.radiusKm}
                          onBlur={async (e) => {
                            await adminSaveStore({ ...st, radiusKm: Math.max(0.5, Number(e.target.value)) });
                            notify(`Updated ${st.name} radius`);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-neutral-500">Open</span>
                        <input
                          defaultValue={st.openTime}
                          onBlur={async (e) => {
                            await adminSaveStore({ ...st, openTime: e.target.value });
                            notify(`Updated ${st.name} hours`);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-neutral-500">Close</span>
                        <input
                          defaultValue={st.closeTime}
                          onBlur={async (e) => {
                            await adminSaveStore({ ...st, closeTime: e.target.value });
                            notify(`Updated ${st.name} hours`);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'coupons' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-bold">Fee Settings (Live in Customer App)</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                  {([
                    ['deliveryFee', 'Delivery Fee (₹)'],
                    ['freeDeliveryAbove', 'Free Delivery Above (₹)'],
                    ['handlingFee', 'Handling Fee (₹)'],
                    ['smallCartFee', 'Small Cart Fee (₹)'],
                    ['smallCartThreshold', 'Small Cart Threshold (₹)'],
                    ['riderBasePay', 'Rider Base Pay (₹)'],
                    ['riderPerKmPay', 'Rider Per km (₹)'],
                  ] as [keyof FeeSettings, string][]).map(([key, label]) => (
                    <label key={key} className="space-y-1">
                      <span className="text-neutral-500">{label}</span>
                      <input
                        type="number"
                        value={feeDraft[key]}
                        onChange={(e) => setFeeDraft({ ...feeDraft, [key]: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </label>
                  ))}
                </div>
                <button
                  onClick={async () => {
                    await adminSaveFees(feeDraft);
                    notify('Fee settings updated live!');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-xs font-bold cursor-pointer"
                >
                  Save Fees
                </button>
              </div>

              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold">Home Promo Banner</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input value={bannerDraft.title} onChange={(e) => setBannerDraft({ ...bannerDraft, title: e.target.value })} placeholder="Title (EN)" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input value={bannerDraft.titleHi} onChange={(e) => setBannerDraft({ ...bannerDraft, titleHi: e.target.value })} placeholder="शीर्षक (हिंदी)" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input value={bannerDraft.subtitle} onChange={(e) => setBannerDraft({ ...bannerDraft, subtitle: e.target.value })} placeholder="Subtitle (EN)" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input value={bannerDraft.couponCode || ''} onChange={(e) => setBannerDraft({ ...bannerDraft, couponCode: e.target.value.toUpperCase() })} placeholder="Coupon Code" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent font-mono" />
                </div>
                <button
                  onClick={async () => {
                    await adminSaveBanner({ ...bannerDraft, id: 'banner_welcome', active: true });
                    notify('Banner updated live!');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0E0E0E] text-[#FACC15] text-xs font-bold cursor-pointer"
                >
                  Update Banner
                </button>
              </div>

              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold">Add Coupon</h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  <input value={couponDraft.code} onChange={(e) => setCouponDraft({ ...couponDraft, code: e.target.value.toUpperCase() })} placeholder="CODE" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent font-mono" />
                  <input value={couponDraft.description} onChange={(e) => setCouponDraft({ ...couponDraft, description: e.target.value })} placeholder="Description" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent col-span-2" />
                  <input type="number" value={couponDraft.value} onChange={(e) => setCouponDraft({ ...couponDraft, value: Number(e.target.value) })} placeholder="Value" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                  <input type="number" value={couponDraft.minOrder} onChange={(e) => setCouponDraft({ ...couponDraft, minOrder: Number(e.target.value) })} placeholder="Min Order" className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                </div>
                <button
                  onClick={async () => {
                    if (!couponDraft.code.trim()) return;
                    await adminSaveCoupon({
                      ...couponDraft,
                      descriptionHi: couponDraft.description,
                      maxDiscount: couponDraft.value,
                    });
                    notify(`Saved coupon ${couponDraft.code}`);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-xs font-bold cursor-pointer"
                >
                  Save Coupon
                </button>
              </div>
            </div>
          )}

          {tab === 'help' && (
            <div className="space-y-4">
              {helpRequests.length === 0 ? (
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center text-sm text-neutral-500">
                  No help requests submitted yet.
                </div>
              ) : (
                helpRequests.map((req) => (
                  <div key={req.id} className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-mono text-neutral-500">{req.orderNumber} · {req.issueType} · {req.status}</p>
                      <p className="text-sm font-bold">{req.customerName} — {req.itemName} ({formatINR(req.requestedAmount)})</p>
                      <p className="text-xs text-neutral-500">{req.note}</p>
                    </div>
                    {req.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          onClick={async () => {
                            await adminApproveHelpRequest(req, user!, 'Refund approved by admin');
                            notify(`Credited ${formatINR(req.requestedAmount)} to wallet`);
                          }}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Approve Refund
                        </button>
                        <button
                          onClick={async () => {
                            await updateDoc(doc(db, 'helpRequests', req.id), {
                              status: 'rejected',
                              adminNote: 'Unable to verify claim',
                              resolvedAt: new Date().toISOString(),
                            });
                            notify('Request rejected');
                          }}
                          className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Refuse
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}

              {areaRequests.length > 0 && (
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-2">
                  <h3 className="text-sm font-bold">Out-of-Zone Area Requests</h3>
                  {areaRequests.map((ar) => (
                    <div key={ar.id} className="text-xs flex justify-between border-b border-neutral-100 dark:border-neutral-800 py-1.5">
                      <span>{ar.areaText}</span>
                      <span className="font-mono text-neutral-500">{ar.lat.toFixed(3)}, {ar.lng.toFixed(3)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold">Export Sales Report (CSV)</h2>
                  <p className="text-xs text-neutral-500">Orders, store totals, payment methods, and net revenue.</p>
                </div>
                <button
                  onClick={() =>
                    downloadCSV(
                      'tezthela-orders-report.csv',
                      ['Order Number', 'Date', 'Store', 'Customer', 'Status', 'Payment', 'Total INR'],
                      orders.map((o) => [
                        o.orderNumber,
                        o.createdAt,
                        o.storeName || o.storeId,
                        o.customerName || '',
                        o.status,
                        o.paymentMethod,
                        o.total,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download CSV
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  Box,
  Check,
  Globe,
  Minus,
  Moon,
  Plus,
  Printer,
  Search,
  Sun,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import {
  Language,
  Order,
  Product,
  RiderProfile,
  Store,
  UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR } from '../lib/geo';
import { productLabel, STATUS_LABELS, storeLabel, t } from '../lib/i18n';
import {
  assignRiderToOrder,
  storeRefundAndRemoveItem,
  storeUpdateOrderStatus,
} from '../lib/orderService';
import { playOrderAlertChime } from '../lib/sound';
import { ProductSvg } from './ProductSvg';
import { PWAInstallButton } from './PwaControls';

type StoreTab = 'orders' | 'stock' | 'today';

interface StoreAppProps {
  lang: Language;
  dark: boolean;
  user: UserProfile | null;
  stores: Store[];
  products: Product[];
  onToggleLang: () => void;
  onToggleDark: () => void;
  onBackHub: () => void;
  onSignIn: () => void;
}

export const StoreApp: React.FC<StoreAppProps> = ({
  lang,
  dark,
  user,
  stores,
  products,
  onToggleLang,
  onToggleDark,
  onBackHub,
  onSignIn,
}) => {
  const tr = t(lang);
  const authorized = Boolean(user && (user.role === 'store_staff' || user.role === 'admin'));

  const [tab, setTab] = useState<StoreTab>('orders');
  const [storeId, setStoreId] = useState<string>(user?.assignedStoreId || stores[0]?.id || 'store_greenpark');
  const [orders, setOrders] = useState<Order[]>([]);
  const [riders, setRiders] = useState<RiderProfile[]>([]);
  const [stockSearch, setStockSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [rejectDraft, setRejectDraft] = useState<{ order: Order; reason: string } | null>(null);

  // Fix 6B #1: Keep Not Found modal state + scroll container completely independent of live snapshot re-renders
  const [notFoundDraft, setNotFoundDraft] = useState<{
    orderId: string;
    orderNumber: string;
    itemIndex: number;
    itemName: string;
    categoryId: string;
    refundAmount: number;
  } | null>(null);
  const notFoundModalScrollRef = useRef<HTMLDivElement | null>(null);
  const [labelOrder, setLabelOrder] = useState<Order | null>(null);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!authorized) return;
    const unsubOrders = onSnapshot(
      query(
        collection(db, 'orders'),
        where('storeId', '==', storeId),
        orderBy('createdAt', 'desc'),
        limit(50)
      ),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
        // Play chime when a brand new 'placed' order arrives
        rows.forEach((r) => {
          if (r.status === 'placed' && !knownOrderIdsRef.current.has(r.id)) {
            if (knownOrderIdsRef.current.size > 0) {
              playOrderAlertChime();
            }
          }
          knownOrderIdsRef.current.add(r.id);
        });
        setOrders(rows);
      },
      (err) => console.warn('Store orders listener:', err.message)
    );

    const unsubRiders = onSnapshot(
      query(collection(db, 'riders'), where('online', '==', true), limit(30)),
      (snap) => {
        setRiders(snap.docs.map((d) => d.data() as RiderProfile));
      },
      (err) => console.warn('Riders listener:', err.message)
    );

    return () => {
      unsubOrders();
      unsubRiders();
    };
  }, [authorized, storeId]);

  const placedOrders = useMemo(() => orders.filter((o) => o.status === 'placed'), [orders]);
  const activeOrders = useMemo(
    () => orders.filter((o) => ['accepted', 'packing', 'ready'].includes(o.status)),
    [orders]
  );
  const freeRiders = useMemo(
    () => riders.filter((r) => r.online && !r.currentOrderId),
    [riders]
  );

  const todayStats = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayOrders = orders.filter((o) => new Date(o.createdAt) >= startOfDay);
    const sales = todayOrders
      .filter((o) => !['cancelled', 'rejected'].includes(o.status))
      .reduce((s, o) => s + o.total, 0);
    const packDurations = todayOrders
      .filter((o) => o.packingStartedAt && o.packedAt)
      .map(
        (o) =>
          (new Date(o.packedAt!).getTime() - new Date(o.packingStartedAt!).getTime()) / 60000
      )
      .filter((m) => m > 0 && m < 120);
    const avgPack =
      packDurations.length > 0
        ? (packDurations.reduce((a, b) => a + b, 0) / packDurations.length).toFixed(1)
        : '3.2';
    return { count: todayOrders.length, sales, avgPack };
  }, [orders]);

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.nameHi.toLowerCase().includes(q) ||
        p.shelfLocation.toLowerCase().includes(q)
    );
  }, [products, stockSearch]);

  const replacementCandidates = useMemo(() => {
    if (!notFoundDraft) return [];
    return products.filter(
      (p) =>
        p.categoryId === notFoundDraft.categoryId &&
        p.active &&
        Number(p.stockByStore?.[storeId] ?? 0) > 0 &&
        p.name !== notFoundDraft.itemName
    );
  }, [notFoundDraft, products, storeId]);

  const handleStockUpdate = async (product: Product, nextQty: number) => {
    const clamped = Math.max(0, nextQty);
    const nextMap = { ...(product.stockByStore || {}), [storeId]: clamped };
    try {
      await updateDoc(doc(db, 'products', product.id), {
        stockByStore: nextMap,
        updatedAt: new Date().toISOString(),
      });
      notify(`${product.name} stock → ${clamped}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold">{tr.storeApp}</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            {lang === 'hi'
              ? 'यह ऐप केवल स्टोर स्टाफ़ और एडमिन के लिए है। कृपया अधिकृत Google खाते से लॉग इन करें।'
              : 'Store staff and admin access only. Sign in with an authorized Google account.'}
          </p>
          <div className="flex flex-col gap-2 pt-2">
            {!user ? (
              <button
                onClick={onSignIn}
                className="w-full py-3 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-sm font-bold cursor-pointer"
              >
                {tr.signInGoogle}
              </button>
            ) : (
              <p className="text-xs text-red-600 dark:text-red-400">
                Signed in as {user.email} ({user.role})
              </p>
            )}
            <button onClick={onBackHub} className="w-full py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm cursor-pointer">
              {tr.openHub}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] text-[#111111] dark:text-[#F8F6F1] pb-16">
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0E0E0E] text-[#FACC15] text-sm font-medium shadow-xl">
          {toast}
        </div>
      )}

      {/* Printable Label Modal */}
      {labelOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white text-black rounded-2xl max-w-sm w-full p-6 space-y-3 border-2 border-dashed border-black">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs uppercase tracking-wide font-semibold">TezThela Pack Label</p>
                <p className="text-2xl font-bold font-mono">{labelOrder.orderNumber}</p>
              </div>
              <button onClick={() => setLabelOrder(null)} className="no-print cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs"><strong>Hub:</strong> {labelOrder.storeName}</p>
            <p className="text-xs"><strong>Customer:</strong> {labelOrder.customerName} · {labelOrder.customerPhone}</p>
            <p className="text-xs"><strong>Items:</strong> {labelOrder.items.filter((i) => !i.unavailable).length} packs</p>
            <p className="text-xs"><strong>Payment:</strong> {labelOrder.paymentMethod.toUpperCase()} ({formatINR(labelOrder.total)})</p>
            <div className="flex gap-2 pt-3 no-print">
              <button onClick={() => window.print()} className="flex-1 py-2 rounded-lg bg-black text-yellow-400 text-xs font-bold cursor-pointer">
                Print Label
              </button>
              <button onClick={() => setLabelOrder(null)} className="px-4 py-2 rounded-lg border text-xs cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Big Yellow New Order Alert Banner */}
      {placedOrders.length > 0 && (
        <div className="bg-[#FACC15] text-[#0E0E0E] px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Bell className="w-5 h-5 animate-bounce" />
            <span>
              {tr.newOrderAlert} ({placedOrders.length}) — {placedOrders[0].orderNumber}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => playOrderAlertChime()}
              className="p-1.5 rounded-lg bg-black/10 cursor-pointer"
              aria-label="Test sound"
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              onClick={() =>
                void storeUpdateOrderStatus(
                  placedOrders[0].id,
                  'accepted',
                  user!,
                  { packingStartedAt: new Date().toISOString() },
                  'Accepted by store staff'
                ).then(() => notify(`${placedOrders[0].orderNumber} accepted!`))
              }
              className="px-4 py-1.5 rounded-lg bg-[#0E0E0E] text-[#FACC15] text-xs font-bold cursor-pointer"
            >
              {tr.accept}
            </button>
            <button
              onClick={() => setRejectDraft({ order: placedOrders[0], reason: 'Store busy / out of stock' })}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
            >
              {tr.reject}
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#FAF7F0]/95 dark:bg-[#0D0D0D]/95 backdrop-blur border-b border-neutral-200 dark:border-neutral-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={onBackHub} className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 cursor-pointer">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base font-bold">{tr.storeApp}</h1>
              {user?.role === 'admin' ? (
                <select
                  value={storeId}
                  onChange={(e) => setStoreId(e.target.value)}
                  className="text-xs text-neutral-600 dark:text-neutral-300 bg-transparent outline-none cursor-pointer"
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id} className="text-black">
                      {storeLabel(s, lang)}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-neutral-500">
                  {storeLabel(stores.find((s) => s.id === storeId) || stores[0], lang)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton lang={lang} className="hidden sm:inline-flex" />
            <button onClick={onToggleLang} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold cursor-pointer">
              <Globe className="w-3.5 h-3.5" />
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>
            <button onClick={onToggleDark} className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer">
              {dark ? <Sun className="w-4 h-4 text-[#FACC15]" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-[#121212] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-6 text-sm">
          {([
            ['orders', `${tr.packingQueue} (${placedOrders.length + activeOrders.length})`],
            ['stock', tr.stockManager],
            ['today', tr.todayStats],
          ] as [StoreTab, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`py-3 font-medium border-b-2 whitespace-nowrap cursor-pointer ${
                tab === key
                  ? 'border-[#EAB308] text-neutral-900 dark:text-[#FACC15]'
                  : 'border-transparent text-neutral-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {tab === 'orders' && (
          <div className="space-y-5">
            {placedOrders.length + activeOrders.length === 0 ? (
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center space-y-2">
                <Box className="w-10 h-10 mx-auto text-neutral-400" />
                <p className="font-semibold">
                  {lang === 'hi' ? 'कोई सक्रिय ऑर्डर नहीं है' : 'No active store orders right now'}
                </p>
                <p className="text-xs text-neutral-500">
                  {lang === 'hi'
                    ? 'ग्राहक द्वारा ऑर्डर करते ही यहाँ लाइव अलार्म बजेगा।'
                    : 'New customer orders will ring here immediately with a yellow banner.'}
                </p>
              </div>
            ) : (
              [...placedOrders, ...activeOrders].map((ord) => {
                const sortedItems = ord.items
                  .map((it, idx) => ({ it, idx }))
                  .sort((a, b) => a.it.shelfLocation.localeCompare(b.it.shelfLocation));
                const allHandled = ord.items.every((i) => i.packed || i.unavailable);

                return (
                  <div
                    key={ord.id}
                    className={`bg-white dark:bg-[#151515] border rounded-2xl p-5 space-y-4 ${
                      ord.status === 'placed' ? 'border-[#EAB308]' : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono text-neutral-500">
                          {ord.orderNumber} · {STATUS_LABELS[ord.status][lang]}
                        </p>
                        <h3 className="text-lg font-bold">
                          {ord.customerName} · {formatINR(ord.total)}
                        </h3>
                        <p className="text-xs text-neutral-500">
                          {ord.address?.line1}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {ord.status === 'placed' && (
                          <>
                            <button
                              onClick={() =>
                                void storeUpdateOrderStatus(ord.id, 'accepted', user!, { packingStartedAt: new Date().toISOString() })
                              }
                              className="px-4 py-2 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-xs font-bold cursor-pointer"
                            >
                              {tr.accept}
                            </button>
                            <button
                              onClick={() => setRejectDraft({ order: ord, reason: 'Item out of stock' })}
                              className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                            >
                              {tr.reject}
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => setLabelOrder(ord)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Label
                        </button>
                      </div>
                    </div>

                    {/* Shelf-Sorted Packing Checklist */}
                    <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border-t border-b border-neutral-100 dark:border-neutral-800">
                      {sortedItems.map(({ it, idx }) => (
                        <div key={`${ord.id}_${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-[#FAF7F0] dark:bg-[#222] border border-neutral-200 dark:border-neutral-700 shrink-0">
                              {it.shelfLocation}
                            </span>
                            <div className="min-w-0">
                              <p className={`text-sm font-medium truncate ${it.unavailable ? 'line-through text-neutral-400' : ''}`}>
                                {lang === 'hi' ? it.nameHi : it.name} × {it.qty}
                              </p>
                              <p className="text-[11px] text-neutral-500">
                                {it.packSize}
                                {it.replacedWith ? ` · Replaced with ${it.replacedWith}` : ''}
                                {it.unavailable ? ' · Refunded' : ''}
                              </p>
                            </div>
                          </div>

                          {!it.unavailable && ['accepted', 'packing'].includes(ord.status) && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() =>
                                  setNotFoundDraft({
                                    orderId: ord.id,
                                    orderNumber: ord.orderNumber,
                                    itemIndex: idx,
                                    itemName: it.name,
                                    categoryId: it.categoryId,
                                    refundAmount: it.price * it.qty,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-red-300 text-red-600 text-xs font-medium cursor-pointer"
                              >
                                {tr.itemNotFound}
                              </button>
                              <button
                                onClick={async () => {
                                  const nextItems = [...ord.items];
                                  nextItems[idx] = { ...nextItems[idx], packed: !nextItems[idx].packed };
                                  await storeUpdateOrderStatus(ord.id, 'packing', user!, { items: nextItems });
                                }}
                                className={`w-9 h-9 rounded-lg flex items-center justify-center border cursor-pointer ${
                                  it.packed
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-neutral-300 dark:border-neutral-700'
                                }`}
                                aria-label="Tick packed"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Mark Ready & Assign Rider */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {['accepted', 'packing'].includes(ord.status) && (
                        <button
                          disabled={!allHandled}
                          onClick={() =>
                            void storeUpdateOrderStatus(
                              ord.id,
                              'ready',
                              user!,
                              { packedAt: new Date().toISOString() },
                              'All items packed and ready for rider pickup'
                            ).then(() => notify(`${ord.orderNumber} ready for pickup!`))
                          }
                          className="px-4 py-2 rounded-xl bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          {lang === 'hi' ? 'पैक हो गया — तैयार करें' : 'Mark Packed & Ready'}
                        </button>
                      )}

                      {ord.status === 'ready' && (
                        <div className="flex flex-wrap items-center gap-2">
                          {ord.riderName ? (
                            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                              <UserCheck className="w-4 h-4" />
                              Assigned: {ord.riderName}
                            </span>
                          ) : freeRiders.length === 0 ? (
                            <span className="text-xs text-amber-700 dark:text-amber-400">
                              {lang === 'hi'
                                ? 'अभी कोई राइडर खाली नहीं है — ऑर्डर पिकअप कतार में है।'
                                : 'No free rider right now — order is queued for next online rider.'}
                            </span>
                          ) : (
                            <button
                              onClick={async () => {
                                await assignRiderToOrder(ord, freeRiders[0], user!);
                                notify(`Assigned ${freeRiders[0].name} to ${ord.orderNumber}`);
                              }}
                              className="px-4 py-2 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-xs font-bold cursor-pointer"
                            >
                              {lang === 'hi' ? `${freeRiders[0].name} को सौंपें` : `Assign Free Rider (${freeRiders[0].name})`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* STOCK MANAGER TAB */}
        {tab === 'stock' && (
          <div className="space-y-4">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder={lang === 'hi' ? 'सामान या शेल्फ खोजें...' : 'Search product or shelf...'}
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredStock.map((p) => {
                const qty = Number(p.stockByStore?.[storeId] ?? 0);
                return (
                  <div key={p.id} className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-[#FAF7F0] dark:bg-[#222] flex items-center justify-center shrink-0">
                      <ProductSvg type={p.svgType} className="w-9 h-9" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{productLabel(p, lang)}</p>
                      <p className="text-[11px] text-neutral-500">
                        {p.shelfLocation} · {formatINR(p.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                      <button
                        onClick={() => void handleStockUpdate(p, qty - 1)}
                        className="w-8 h-8 rounded-lg border border-neutral-300 dark:border-neutral-700 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        value={qty}
                        onChange={(e) => void handleStockUpdate(p, Number(e.target.value))}
                        className="w-12 text-center py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent text-xs font-bold"
                      />
                      <button
                        onClick={() => void handleStockUpdate(p, qty + 1)}
                        className="w-8 h-8 rounded-lg bg-[#FACC15] text-[#0E0E0E] flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => void handleStockUpdate(p, 0)}
                        className="px-2 py-1.5 rounded-lg border border-red-300 text-red-600 text-[10px] font-semibold cursor-pointer"
                      >
                        0
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TODAY STATS TAB */}
        {tab === 'today' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
            <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
              <p className="text-xs text-neutral-500">{lang === 'hi' ? 'आज के ऑर्डर' : 'Orders Today'}</p>
              <p className="text-3xl font-bold mt-2">{todayStats.count}</p>
            </div>
            <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
              <p className="text-xs text-neutral-500">{lang === 'hi' ? 'आज की बिक्री' : 'Sales Today'}</p>
              <p className="text-3xl font-bold mt-2 text-[#CA8A04] dark:text-[#FACC15]">{formatINR(todayStats.sales)}</p>
            </div>
            <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
              <p className="text-xs text-neutral-500">{lang === 'hi' ? 'औसत पैकिंग समय' : 'Avg Packing Time'}</p>
              <p className="text-3xl font-bold mt-2">{todayStats.avgPack} min</p>
            </div>
          </div>
        )}
      </main>

      {/* Reject Reason Modal */}
      {rejectDraft && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161616] rounded-2xl max-w-sm w-full p-5 space-y-3">
            <h3 className="text-base font-bold">{tr.reject} {rejectDraft.order.orderNumber}</h3>
            <input
              value={rejectDraft.reason}
              onChange={(e) => setRejectDraft({ ...rejectDraft, reason: e.target.value })}
              className="w-full p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRejectDraft(null)} className="px-3 py-2 text-xs cursor-pointer">{tr.cancel}</button>
              <button
                onClick={async () => {
                  await storeUpdateOrderStatus(
                    rejectDraft.order.id,
                    'rejected',
                    user!,
                    { rejectReason: rejectDraft.reason.trim() },
                    `Rejected: ${rejectDraft.reason.trim()}`
                  );
                  setRejectDraft(null);
                  notify('Order rejected');
                }}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                {tr.reject}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Not Found Modal — Fix 6B #1: Stable scroll position while live snapshots stream in */}
      {notFoundDraft && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161616] rounded-2xl max-w-md w-full max-h-[82vh] flex flex-col border border-neutral-200 dark:border-neutral-800 overflow-hidden">
            <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold">{tr.itemNotFound}: {notFoundDraft.itemName}</h3>
                <p className="text-xs text-neutral-500 font-mono">{notFoundDraft.orderNumber}</p>
              </div>
              <button onClick={() => setNotFoundDraft(null)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div ref={notFoundModalScrollRef} className="p-5 overflow-y-auto space-y-4 flex-1">
              <button
                onClick={async () => {
                  const liveOrder = orders.find((o) => o.id === notFoundDraft.orderId);
                  if (!liveOrder) return;
                  await storeRefundAndRemoveItem(liveOrder, notFoundDraft.itemIndex, user!);
                  setNotFoundDraft(null);
                  notify(`Removed item & refunded ${formatINR(notFoundDraft.refundAmount)} to customer wallet`);
                }}
                className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                Remove & Refund {formatINR(notFoundDraft.refundAmount)} to Wallet
              </button>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-neutral-500">
                  {lang === 'hi' ? 'उसी श्रेणी से विकल्प चुनें' : 'Or replace with same-category item'}
                </p>
                {replacementCandidates.length === 0 ? (
                  <p className="text-xs text-neutral-400">No in-stock replacement in this category.</p>
                ) : (
                  replacementCandidates.map((cand) => (
                    <button
                      key={cand.id}
                      onClick={async () => {
                        const liveOrder = orders.find((o) => o.id === notFoundDraft.orderId);
                        if (!liveOrder) return;
                        await storeRefundAndRemoveItem(liveOrder, notFoundDraft.itemIndex, user!, cand);
                        setNotFoundDraft(null);
                        notify(`Replaced with ${cand.name}`);
                      }}
                      className="w-full p-3 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:border-[#EAB308] text-left flex items-center justify-between cursor-pointer"
                    >
                      <span className="text-sm font-medium">{productLabel(cand, lang)}</span>
                      <span className="text-xs font-bold tabular-nums">{formatINR(cand.price)}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

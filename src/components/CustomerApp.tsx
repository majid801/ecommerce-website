import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Globe,
  HelpCircle,
  Home,
  MapPin,
  Minus,
  Moon,
  Navigation,
  Package,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Star,
  Sun,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import {
  Banner,
  CartItem,
  Category,
  Coupon,
  FeeSettings,
  Language,
  Order,
  PaymentMethod,
  Product,
  SavedAddress,
  Store,
  UserProfile,
  WalletTx,
} from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  calculateBill,
  calculateCouponDiscount,
  findNearestStore,
  formatINR,
  haversineKm,
  matchesProductQuery,
} from '../lib/geo';
import { categoryLabel, productLabel, STATUS_LABELS, storeLabel, t } from '../lib/i18n';
import {
  addOrderHistory,
  cancelOrderByCustomer,
  placeOrderAtomic,
  recordDemoPayment,
} from '../lib/orderService';
import { ProductSvg } from './ProductSvg';
import { LeafletMap, MapMarkerPoint } from './LeafletMap';
import { PWAInstallButton, useOnlineStatus } from './PwaControls';

type CustomerTab = 'shop' | 'cart' | 'checkout' | 'orders' | 'tracking' | 'wallet';

interface CustomerAppProps {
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
  onSignOut: () => void;
  onOpenPolicies: () => void;
}

export const CustomerApp: React.FC<CustomerAppProps> = ({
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
  onSignOut,
  onOpenPolicies,
}) => {
  const tr = t(lang);
  const isOnline = useOnlineStatus();

  const [tab, setTab] = useState<CustomerTab>('shop');
  const [selectedStoreId, setSelectedStoreId] = useState<string>(stores[0]?.id || 'store_greenpark');
  const [outOfZone, setOutOfZone] = useState<{ lat: number; lng: number; distKm: number } | null>(null);
  const [areaRequestNote, setAreaRequestNote] = useState('');
  const [areaRequestSaved, setAreaRequestSaved] = useState(false);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [usedCouponCodes, setUsedCouponCodes] = useState<string[]>([]);
  const [riderTip, setRiderTip] = useState<number>(0);

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrNote, setAddrNote] = useState('');
  const [addrPin, setAddrPin] = useState<{ lat: number; lng: number } | null>(null);
  const [addrPinError, setAddrPinError] = useState(false);
  const mapSectionRef = useRef<HTMLDivElement | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [demoSubMethod, setDemoSubMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [demoPayStatus, setDemoPayStatus] = useState<'idle' | 'processing' | 'success' | 'failed'>('idle');
  const [demoPayRef, setDemoPayRef] = useState<string>('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [trackedOrderId, setTrackedOrderId] = useState<string>('');
  const [walletTxs, setWalletTxs] = useState<WalletTx[]>([]);
  const [ratingDraft, setRatingDraft] = useState<{ orderId: string; stars: number; comment: string } | null>(null);
  const [helpDraft, setHelpDraft] = useState<{
    order: Order;
    issueType: 'missing' | 'damaged' | 'wrong' | 'other';
    itemName: string;
    amount: number;
    note: string;
  } | null>(null);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  const selectedStore = useMemo(
    () => stores.find((s) => s.id === selectedStoreId) || stores[0],
    [stores, selectedStoreId]
  );

  const notify = (msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  };

  // Keep cart products synced with live Firestore price/stock changes
  useEffect(() => {
    setCart((prev) =>
      prev.map((ci) => {
        const latest = products.find((p) => p.id === ci.product.id);
        return latest ? { ...ci, product: latest } : ci;
      })
    );
  }, [products]);

  // Listen to user's orders, addresses, wallet transactions, and used coupons
  useEffect(() => {
    if (!user) {
      setOrders([]);
      setAddresses([]);
      setWalletTxs([]);
      setUsedCouponCodes([]);
      return;
    }

    setAddrName((n) => n || user.displayName);

    const unsubOrders = onSnapshot(
      query(
        collection(db, 'orders'),
        where('customerId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(30)
      ),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
        setOrders(rows);
      },
      (err) => {
        console.warn('Orders listener fallback:', err.message);
      }
    );

    const unsubAddr = onSnapshot(
      query(collection(db, 'users', user.uid, 'addresses'), limit(20)),
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SavedAddress, 'id'>),
        }));
        setAddresses(rows);
        if (rows.length > 0 && !selectedAddressId) {
          setSelectedAddressId(rows[0].id);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/addresses`)
    );

    const unsubWallet = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'walletTransactions'),
        orderBy('createdAt', 'desc'),
        limit(30)
      ),
      (snap) => {
        setWalletTxs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTx, 'id'>) }))
        );
      },
      (err) => console.warn('Wallet tx listener:', err.message)
    );

    getDocs(
      query(collection(db, 'couponRedemptions'), where('userId', '==', user.uid), limit(50))
    )
      .then((snap) => {
        setUsedCouponCodes(snap.docs.map((d) => String(d.data().couponCode || '')));
      })
      .catch(() => undefined);

    return () => {
      unsubOrders();
      unsubAddr();
      unsubWallet();
    };
  }, [user?.uid]);

  const activeBanners = useMemo(() => banners.filter((b) => b.active), [banners]);

  const visibleProducts = useMemo(() => {
    return products.filter((p) => {
      if (!p.active) return false;
      if (searchQuery.trim()) return matchesProductQuery(p, searchQuery);
      if (activeCategory === 'all') return true;
      if (activeCategory === 'bestsellers') return Boolean(p.bestSeller);
      if (activeCategory === 'offers') return p.mrp > p.price;
      return p.categoryId === activeCategory;
    });
  }, [products, activeCategory, searchQuery]);

  const bill = useMemo(
    () => calculateBill(cart, fees, appliedCoupon, riderTip),
    [cart, fees, appliedCoupon, riderTip]
  );

  const getStock = (p: Product) => Number(p.stockByStore?.[selectedStore.id] ?? 0);

  const cartQtyFor = (productId: string) =>
    cart.find((c) => c.product.id === productId)?.qty || 0;

  const updateCartQty = (product: Product, delta: number) => {
    const stock = getStock(product);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      const nextQty = (existing?.qty || 0) + delta;
      if (nextQty <= 0) return prev.filter((c) => c.product.id !== product.id);
      if (nextQty > stock) {
        notify(
          lang === 'hi'
            ? `केवल ${stock} पैकेट उपलब्ध हैं`
            : `Only ${stock} pack(s) available in ${selectedStore.name}`,
          'err'
        );
        return prev;
      }
      if (existing) {
        return prev.map((c) => (c.product.id === product.id ? { ...c, qty: nextQty } : c));
      }
      return [...prev, { product, qty: nextQty }];
    });
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      notify('Geolocation is not supported in this browser.', 'err');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const nearest = findNearestStore(latitude, longitude, stores);
        if (!nearest) return;
        setSelectedStoreId(nearest.store.id);
        if (!nearest.inZone) {
          setOutOfZone({ lat: latitude, lng: longitude, distKm: nearest.distanceKm });
        } else {
          setOutOfZone(null);
          notify(
            lang === 'hi'
              ? `${storeLabel(nearest.store, lang)} चुना गया (${nearest.etaMinutes} मिनट)`
              : `Selected ${nearest.store.name} (${nearest.etaMinutes} mins)`
          );
        }
        setShowLocationModal(false);
      },
      () => {
        notify(
          lang === 'hi'
            ? 'लोकेशन अनुमति नहीं मिली। कृपया स्टोर क्षेत्र चुनें।'
            : 'Location access denied. Please choose a neighborhood hub.',
          'err'
        );
      }
    );
  };

  const handleSaveAreaRequest = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    if (!outOfZone) return;
    try {
      await addDoc(collection(db, 'areaRequests'), {
        userId: user.uid,
        areaText: areaRequestNote.trim() || `Lat ${outOfZone.lat.toFixed(4)}, Lng ${outOfZone.lng.toFixed(4)}`,
        lat: outOfZone.lat,
        lng: outOfZone.lng,
        createdAt: new Date().toISOString(),
      });
      setAreaRequestSaved(true);
      notify(lang === 'hi' ? 'अनुरोध सहेजा गया!' : 'Area request saved for admin.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'areaRequests');
    }
  };

  const handleSaveAddress = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    // Fix 6B #2: Scroll up to map and highlight red inline message if pin not set!
    if (!addrPin) {
      setAddrPinError(true);
      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!addrName.trim() || !addrPhone.trim() || !addrLine1.trim()) {
      notify(
        lang === 'hi' ? 'कृपया नाम, फ़ोन और पता भरें।' : 'Please fill in name, phone, and address line.',
        'err'
      );
      return;
    }
    const payload = {
      ownerId: user.uid,
      label: addrLabel.trim() || 'Home',
      name: addrName.trim(),
      phone: addrPhone.trim(),
      line1: addrLine1.trim(),
      note: addrNote.trim(),
      lat: addrPin.lat,
      lng: addrPin.lng,
      createdAt: new Date().toISOString(),
    };
    try {
      const ref = await addDoc(collection(db, 'users', user.uid, 'addresses'), payload);
      setSelectedAddressId(ref.id);
      setShowNewAddress(false);
      setAddrPinError(false);
      setAddrLine1('');
      setAddrNote('');
      notify(lang === 'hi' ? 'पता सहेजा गया!' : 'Address saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/addresses`);
    }
  };

  const handleDemoPay = async (outcome: 'success' | 'failed') => {
    if (!user) {
      onSignIn();
      return;
    }
    setDemoPayStatus('processing');
    try {
      const res = await recordDemoPayment(user.uid, demoSubMethod, bill.total, outcome);
      if (res.status === 'success') {
        setDemoPayRef(res.ref);
        setDemoPayStatus('success');
        notify(
          lang === 'hi'
            ? `डेमो भुगतान सफल (${res.ref})`
            : `Demo payment succeeded (${res.ref})`
        );
      } else {
        setDemoPayRef('');
        setDemoPayStatus('failed');
        notify(tr.paymentFailed, 'err');
      }
    } catch (err) {
      setDemoPayStatus('failed');
      notify((err as Error).message, 'err');
    }
  };

  const handlePlaceOrder = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    if (!isOnline) {
      notify(tr.offlineBanner, 'err');
      return;
    }
    if (!catalogIsLive) {
      notify(
        lang === 'hi'
          ? 'पहले एडमिन पैनल में "Sync Sample Catalog" दबाएँ ताकि लाइव स्टॉक चालू हो।'
          : 'Open Admin Panel and click "Sync Sample Catalog" first to enable live stock transactions.',
        'err'
      );
      return;
    }
    const chosenAddr = addresses.find((a) => a.id === selectedAddressId);
    if (!chosenAddr) {
      notify(
        lang === 'hi' ? 'कृपया पहले डिलीवरी पता चुनें या जोड़ें।' : 'Please select or add a delivery address.',
        'err'
      );
      setShowNewAddress(true);
      return;
    }
    if (paymentMethod === 'demo_online' && (demoPayStatus !== 'success' || !demoPayRef)) {
      notify(
        lang === 'hi'
          ? 'कृपया पहले डेमो ऑनलाइन भुगतान पूरा करें।'
          : 'Please complete the demo online payment first.',
        'err'
      );
      return;
    }

    setCheckoutBusy(true);
    try {
      const distKm = haversineKm(chosenAddr.lat, chosenAddr.lng, selectedStore.lat, selectedStore.lng);
      if (distKm > selectedStore.radiusKm) {
        const nearest = findNearestStore(chosenAddr.lat, chosenAddr.lng, stores);
        if (!nearest?.inZone) {
          throw new Error(tr.outsideZoneTitle);
        }
      }

      const order = await placeOrderAtomic({
        user,
        store: selectedStore,
        cart,
        address: {
          label: chosenAddr.label,
          name: chosenAddr.name,
          phone: chosenAddr.phone,
          line1: chosenAddr.line1,
          note: chosenAddr.note || '',
          lat: chosenAddr.lat,
          lng: chosenAddr.lng,
        },
        fees,
        coupon: appliedCoupon,
        riderTip,
        paymentMethod,
        demoPaymentRef: demoPayRef,
      });

      if (appliedCoupon) {
        setUsedCouponCodes((prev) => [...prev, appliedCoupon.code]);
      }
      setCart([]);
      setAppliedCoupon(null);
      setRiderTip(0);
      setDemoPayStatus('idle');
      setDemoPayRef('');
      setTrackedOrderId(order.id);
      setTab('tracking');
      notify(
        lang === 'hi'
          ? `ऑर्डर ${order.orderNumber} सफलतापूर्वक हुआ!`
          : `Order ${order.orderNumber} placed!`
      );
    } catch (err) {
      notify((err as Error).message || 'Could not place order.', 'err');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const trackedOrder = useMemo(
    () => orders.find((o) => o.id === trackedOrderId) || orders.find((o) => !['delivered', 'cancelled', 'rejected'].includes(o.status)) || orders[0] || null,
    [orders, trackedOrderId]
  );

  const trackingMarkers: MapMarkerPoint[] = useMemo(() => {
    if (!trackedOrder) return [];
    const pts: MapMarkerPoint[] = [];
    const sLat = trackedOrder.storeLat ?? selectedStore.lat;
    const sLng = trackedOrder.storeLng ?? selectedStore.lng;
    pts.push({ id: 'store', lat: sLat, lng: sLng, label: trackedOrder.storeName || 'Store', kind: 'store' });
    if (trackedOrder.address) {
      pts.push({ id: 'home', lat: trackedOrder.address.lat, lng: trackedOrder.address.lng, label: trackedOrder.address.label || 'Home', kind: 'home' });
    }
    if (trackedOrder.riderLat && trackedOrder.riderLng) {
      pts.push({
        id: 'rider',
        lat: trackedOrder.riderLat,
        lng: trackedOrder.riderLng,
        label: trackedOrder.riderName || 'Rider',
        kind: 'rider',
      });
    }
    return pts;
  }, [trackedOrder, selectedStore]);

  const totalCartItems = cart.reduce((s, ci) => s + ci.qty, 0);

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] text-[#111111] dark:text-[#F8F6F1] pb-28 md:pb-12">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl text-sm font-medium shadow-xl max-w-[92vw] text-center ${
            toast.kind === 'err' ? 'bg-red-600 text-white' : 'bg-[#0E0E0E] text-[#FACC15] border border-[#FACC15]/40'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Printable Bill Modal */}
      {printOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white text-[#111111] rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-lg font-bold">TezThela Invoice</h2>
                <p className="text-xs text-neutral-500 font-mono">{printOrder.orderNumber}</p>
              </div>
              <button onClick={() => setPrintOrder(null)} className="no-print p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs space-y-1">
              <p><strong>Store:</strong> {printOrder.storeName}</p>
              <p><strong>Deliver to:</strong> {printOrder.address?.name} — {printOrder.address?.line1}</p>
              <p><strong>Payment:</strong> {printOrder.paymentMethod.toUpperCase()} ({printOrder.paymentStatus})</p>
            </div>
            <table className="w-full text-xs border-t border-b py-2 tabular-nums">
              <thead>
                <tr className="text-left text-neutral-500">
                  <th className="py-1.5">Item</th>
                  <th className="py-1.5 text-center">Qty</th>
                  <th className="py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {printOrder.items.map((it, idx) => (
                  <tr key={idx} className="border-t border-neutral-100">
                    <td className="py-1.5">{it.name} ({it.packSize})</td>
                    <td className="py-1.5 text-center">{it.qty}</td>
                    <td className="py-1.5 text-right">{formatINR(it.price * it.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-xs space-y-1 tabular-nums">
              <div className="flex justify-between"><span>Item Total</span><span>{formatINR(printOrder.subtotal)}</span></div>
              <div className="flex justify-between"><span>Delivery</span><span>{formatINR(printOrder.deliveryFee)}</span></div>
              <div className="flex justify-between"><span>Handling</span><span>{formatINR(printOrder.handlingFee)}</span></div>
              {printOrder.smallCartFee > 0 && <div className="flex justify-between"><span>Small Cart Fee</span><span>{formatINR(printOrder.smallCartFee)}</span></div>}
              {printOrder.couponDiscount > 0 && <div className="flex justify-between text-emerald-700"><span>Coupon ({printOrder.couponCode})</span><span>-{formatINR(printOrder.couponDiscount)}</span></div>}
              {printOrder.riderTip > 0 && <div className="flex justify-between"><span>Rider Tip</span><span>{formatINR(printOrder.riderTip)}</span></div>}
              <div className="flex justify-between font-bold text-sm border-t pt-2"><span>Total</span><span>{formatINR(printOrder.total)}</span></div>
            </div>
            <div className="flex justify-end gap-2 no-print pt-2">
              <button onClick={() => setPrintOrder(null)} className="px-4 py-2 rounded-lg border text-xs font-medium cursor-pointer">
                {tr.close}
              </button>
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E0E0E] text-[#FACC15] text-xs font-semibold cursor-pointer">
                <Printer className="w-3.5 h-3.5" />
                {tr.printBill}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#FAF7F0]/95 dark:bg-[#0D0D0D]/95 backdrop-blur border-b border-neutral-200 dark:border-neutral-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onBackHub}
              className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 hover:border-[#EAB308] shrink-0 cursor-pointer"
              aria-label={tr.openHub}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowLocationModal(true)}
              className="text-left min-w-0 cursor-pointer"
            >
              {/* Fix 8B #2: Natural Hindi preposition placement with no misplaced arrow */}
              <p className="text-xs font-semibold text-neutral-900 dark:text-[#FACC15] truncate">
                {tr.deliveringFrom(storeLabel(selectedStore, lang))}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 shrink-0" />
                {lang === 'hi' ? selectedStore.areaHi : selectedStore.area} · {tr.inMinutes(10)}
              </p>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} className="hidden sm:inline-flex" />
            <button
              onClick={onToggleLang}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#161616] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>
            <button
              onClick={onToggleDark}
              className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#161616] cursor-pointer"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4 text-[#FACC15]" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setTab('cart')}
              className="hidden md:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart className="w-4 h-4" />
              {totalCartItems > 0 ? `${totalCartItems} · ${formatINR(bill.total)}` : tr.cart}
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Sub-Nav Tabs */}
      <div className="hidden md:block border-b border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-[#121212] no-print">
        <div className="max-w-7xl mx-auto px-6 flex items-center gap-6 text-sm">
          {([
            ['shop', lang === 'hi' ? 'खरीदारी' : 'Shop'],
            ['orders', tr.myOrders],
            ['tracking', tr.liveTracking],
            ['wallet', `${tr.walletBalance}: ${formatINR(user?.walletBalance ?? 0)}`],
          ] as [CustomerTab, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`py-3 font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tab === key
                  ? 'border-[#EAB308] text-neutral-900 dark:text-[#FACC15]'
                  : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-3 py-2">
            {user ? (
              <button onClick={onSignOut} className="text-xs text-neutral-600 dark:text-neutral-300 hover:underline cursor-pointer">
                {user.displayName} · {tr.signOut}
              </button>
            ) : (
              <button onClick={onSignIn} className="text-xs font-semibold text-[#CA8A04] cursor-pointer">
                {tr.signInGoogle}
              </button>
            )}
            <button onClick={onOpenPolicies} className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer">
              {tr.policies}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6">
        {!catalogIsLive && (
          <div className="p-3.5 rounded-xl bg-amber-100/90 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 flex items-center justify-between gap-3">
            <span>
              {lang === 'hi'
                ? 'आप सैंपल कैटलॉग देख रहे हैं। ऑर्डर करने के लिए एडमिन पैनल से लाइव कैटलॉग सिंक करें।'
                : 'Previewing sample catalog. To place live stock-checked orders, sync the catalog once from the Admin Panel.'}
            </span>
          </div>
        )}

        {/* Out of Zone Alert */}
        {outOfZone && (
          <div className="bg-white dark:bg-[#161616] border border-red-300 dark:border-red-900 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-red-700 dark:text-red-400">
              {tr.outsideZoneTitle}
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              {tr.outsideZoneDesc} ({outOfZone.distKm} km away)
            </p>
            {areaRequestSaved ? (
              <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                {lang === 'hi' ? 'धन्यवाद! आपका क्षेत्र अनुरोध सहेज लिया गया है।' : 'Thank you! We saved your request for the team.'}
              </p>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={areaRequestNote}
                  onChange={(e) => setAreaRequestNote(e.target.value)}
                  placeholder={lang === 'hi' ? 'अपना मोहल्ला / पिनकोड लिखें' : 'Enter your neighborhood or pin code'}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm"
                />
                <button
                  onClick={() => void handleSaveAreaRequest()}
                  className="px-4 py-2.5 rounded-xl bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  {tr.saveAreaRequest}
                </button>
              </div>
            )}
          </div>
        )}

        {/* SHOP TAB */}
        {tab === 'shop' && (
          <div className="space-y-6">
            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr.searchPlaceholder}
                className="w-full pl-10 pr-10 py-3 rounded-xl bg-white dark:bg-[#161616] border border-neutral-200 dark:border-neutral-800 text-sm focus:border-[#EAB308] outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Active Promo Banner */}
            {!searchQuery && activeBanners.length > 0 && (
              <div className="relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-[#0E0E0E] min-h-[160px] flex items-center">
                <img
                  src="/src/assets/images/banner_morning_fresh_1798536728548.jpg"
                  alt="Morning fresh grocery essentials"
                  className="absolute inset-0 w-full h-full object-cover opacity-55"
                  referrerPolicy="no-referrer"
                />
                <div className="relative z-10 p-6 sm:p-8 max-w-xl text-white space-y-2">
                  <h1 className="text-xl sm:text-3xl font-bold leading-tight text-balance">
                    {lang === 'hi' ? activeBanners[0].titleHi : activeBanners[0].title}
                  </h1>
                  <p className="text-xs sm:text-sm text-neutral-200">
                    {lang === 'hi' ? activeBanners[0].subtitleHi : activeBanners[0].subtitle}
                  </p>
                  {activeBanners[0].couponCode && (
                    <button
                      onClick={() => {
                        const found = coupons.find((c) => c.code === activeBanners[0].couponCode);
                        if (found) {
                          setAppliedCoupon(found);
                          notify(
                            lang === 'hi'
                              ? `कूपन ${found.code} चुना गया`
                              : `Coupon ${found.code} ready in cart`
                          );
                        }
                      }}
                      className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FACC15] text-[#0E0E0E] text-xs font-semibold cursor-pointer"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      {tr.apply} {activeBanners[0].couponCode}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Categories Strip — Fix 8B #3: Single language name, never duplicated! */}
            {!searchQuery && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-bold">{tr.categories}</h2>
                  <div className="flex items-center gap-1.5 text-xs">
                    {(['all', 'bestsellers', 'offers'] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setActiveCategory(f)}
                        className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors ${
                          activeCategory === f
                            ? 'bg-[#0E0E0E] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0E0E0E]'
                            : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-neutral-800'
                        }`}
                      >
                        {f === 'all' ? tr.allProducts : f === 'bestsellers' ? tr.bestSellers : tr.offers}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                  {categories.map((cat) => {
                    const active = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setActiveCategory(active ? 'all' : cat.id)}
                        className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                          active
                            ? 'bg-[#FEF3C7] dark:bg-[#2A240C] border-[#EAB308]'
                            : 'bg-white dark:bg-[#151515] border-neutral-200 dark:border-neutral-800 hover:border-[#EAB308]'
                        }`}
                      >
                        <ProductSvg type={cat.svgType} className="w-10 h-10" />
                        <span className="text-xs font-medium leading-tight line-clamp-1">
                          {categoryLabel(cat, lang)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Product Grid */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold">
                  {searchQuery
                    ? `${lang === 'hi' ? 'खोज परिणाम:' : 'Results for'} "${searchQuery}"`
                    : activeCategory === 'all'
                      ? tr.allProducts
                      : activeCategory === 'bestsellers'
                        ? tr.bestSellers
                        : activeCategory === 'offers'
                          ? tr.offers
                          : categoryLabel(categories.find((c) => c.id === activeCategory) || { name: '', nameHi: '' }, lang)}
                </h2>
                <span className="text-xs text-neutral-500 tabular-nums">
                  {visibleProducts.length}
                </span>
              </div>

              {visibleProducts.length === 0 ? (
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center space-y-2">
                  <p className="font-semibold">
                    {lang === 'hi' ? 'कोई सामान नहीं मिला' : 'No matching items found'}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {lang === 'hi' ? 'दूसरा शब्द या हिंदी नाम आज़माएँ।' : 'Try another spelling or Hindi name.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                  {visibleProducts.map((p) => {
                    const stock = getStock(p);
                    const qty = cartQtyFor(p.id);
                    const discountPct = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
                    return (
                      <div
                        key={p.id}
                        className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-3 flex flex-col justify-between gap-2.5 hover:border-[#EAB308] transition-colors"
                      >
                        <button
                          onClick={() => setSelectedProduct(p)}
                          className="text-left flex flex-col gap-2 cursor-pointer"
                        >
                          <div className="aspect-square w-full rounded-xl bg-[#FAF7F0] dark:bg-[#1F1F1F] flex items-center justify-center relative">
                            <ProductSvg type={p.svgType} className="w-20 h-20" />
                            {stock === 0 && (
                              <span className="absolute inset-x-2 bottom-2 text-center bg-black/75 text-white text-[10px] font-medium py-0.5 rounded-md">
                                {tr.outOfStock}
                              </span>
                            )}
                          </div>
                          <div className="space-y-0.5">
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              {p.packSize} · {discountPct > 0 ? `${discountPct}% off` : p.shelfLocation}
                            </p>
                            <h3 className="text-sm font-semibold leading-snug line-clamp-2">
                              {productLabel(p, lang)}
                            </h3>
                          </div>
                        </button>

                        <div className="flex items-center justify-between gap-2 pt-1 tabular-nums">
                          <div>
                            <p className="text-sm font-bold">{formatINR(p.price)}</p>
                            {p.mrp > p.price && (
                              <p className="text-[11px] text-neutral-400 line-through">{formatINR(p.mrp)}</p>
                            )}
                          </div>

                          {stock === 0 ? (
                            <span className="text-[11px] text-red-600 dark:text-red-400 font-medium">
                              {tr.outOfStock}
                            </span>
                          ) : qty === 0 ? (
                            <button
                              onClick={() => updateCartQty(p, 1)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#0E0E0E] text-xs font-bold cursor-pointer min-h-[36px]"
                            >
                              {tr.add}
                            </button>
                          ) : (
                            <div className="flex items-center bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] rounded-lg overflow-hidden">
                              <button
                                onClick={() => updateCartQty(p, -1)}
                                className="px-2 py-1.5 cursor-pointer"
                                aria-label="Decrease"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-1.5 text-xs font-bold">{qty}</span>
                              <button
                                onClick={() => updateCartQty(p, 1)}
                                className="px-2 py-1.5 cursor-pointer"
                                aria-label="Increase"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* CART TAB */}
        {tab === 'cart' && (
          <div className="max-w-4xl mx-auto space-y-5">
            <h1 className="text-2xl font-bold">{tr.cart}</h1>
            {cart.length === 0 ? (
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center space-y-3">
                <ShoppingCart className="w-10 h-10 mx-auto text-neutral-400" />
                <p className="font-semibold">{tr.emptyCart}</p>
                <p className="text-sm text-neutral-500">{tr.emptyCartHint}</p>
                <button
                  onClick={() => setTab('shop')}
                  className="px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-sm font-semibold cursor-pointer"
                >
                  {tr.allProducts}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-4">
                  {/* Free Delivery Bar */}
                  <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-medium">
                      {bill.amountForFreeDelivery > 0
                        ? tr.addMoreForFree(bill.amountForFreeDelivery)
                        : tr.freeDeliveryUnlocked}
                    </p>
                    <div className="h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full bg-[#EAB308] transition-all"
                        style={{
                          width: `${Math.min(100, (bill.itemTotal / Math.max(1, fees.freeDeliveryAbove)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Items */}
                  <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl divide-y divide-neutral-200 dark:divide-neutral-800">
                    {cart.map((ci) => (
                      <div key={ci.product.id} className="p-4 flex items-center gap-3">
                        <div className="w-14 h-14 rounded-xl bg-[#FAF7F0] dark:bg-[#202020] flex items-center justify-center shrink-0">
                          <ProductSvg type={ci.product.svgType} className="w-10 h-10" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold truncate">{productLabel(ci.product, lang)}</p>
                          <p className="text-xs text-neutral-500 tabular-nums">
                            {ci.product.packSize} · {formatINR(ci.product.price)}
                          </p>
                        </div>
                        <div className="flex items-center bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] rounded-lg">
                          <button onClick={() => updateCartQty(ci.product, -1)} className="px-2.5 py-1.5 cursor-pointer">
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-xs font-bold tabular-nums">{ci.qty}</span>
                          <button onClick={() => updateCartQty(ci.product, 1)} className="px-2.5 py-1.5 cursor-pointer">
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupons */}
                  <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 space-y-3">
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Tag className="w-4 h-4 text-[#EAB308]" />
                      {tr.coupons}
                    </h3>
                    <div className="space-y-2">
                      {coupons.map((c) => {
                        const used = Boolean(c.singleUsePerUser && usedCouponCodes.includes(c.code));
                        const minFail = bill.itemTotal < c.minOrder;
                        const ineligible = !c.active || used || minFail;
                        const isApplied = appliedCoupon?.code === c.code;
                        const reason = !c.active
                          ? lang === 'hi' ? 'कूपन बंद है' : 'Inactive'
                          : used
                            ? lang === 'hi' ? 'पहले इस्तेमाल किया जा चुका है' : 'Already used on this account'
                            : minFail
                              ? lang === 'hi'
                                ? `न्यूनतम ऑर्डर ₹${c.minOrder} चाहिए`
                                : `Add ₹${c.minOrder - bill.itemTotal} more to unlock`
                              : '';
                        return (
                          <div
                            key={c.code}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                              isApplied
                                ? 'border-[#EAB308] bg-[#FEF3C7]/60 dark:bg-[#2A240C]'
                                : ineligible
                                  ? 'border-neutral-200 dark:border-neutral-800 opacity-55'
                                  : 'border-neutral-200 dark:border-neutral-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold font-mono">{c.code}</p>
                              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                                {lang === 'hi' ? c.descriptionHi : c.description}
                              </p>
                              {reason && <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">{reason}</p>}
                            </div>
                            {isApplied ? (
                              <button
                                onClick={() => setAppliedCoupon(null)}
                                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer shrink-0"
                              >
                                {tr.remove}
                              </button>
                            ) : (
                              <button
                                disabled={ineligible}
                                onClick={() => {
                                  const disc = calculateCouponDiscount(bill.itemTotal, c);
                                  if (disc > 0) {
                                    setAppliedCoupon(c);
                                    notify(`${c.code} applied (-${formatINR(disc)})`);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
                              >
                                {tr.apply}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Bill Summary */}
                <div className="lg:col-span-5">
                  <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3 sticky top-24 tabular-nums">
                    <h3 className="text-base font-bold">{lang === 'hi' ? 'बिल विवरण' : 'Bill Summary'}</h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between"><span className="text-neutral-500">{tr.itemTotal}</span><span>{formatINR(bill.itemTotal)}</span></div>
                      <div className="flex justify-between"><span className="text-neutral-500">{tr.deliveryFee}</span><span>{bill.deliveryFee === 0 ? <strong className="text-emerald-600">{tr.free}</strong> : formatINR(bill.deliveryFee)}</span></div>
                      <div className="flex justify-between"><span className="text-neutral-500">{tr.handlingFee}</span><span>{formatINR(bill.handlingFee)}</span></div>
                      {bill.smallCartFee > 0 && (
                        <div className="flex justify-between"><span className="text-neutral-500">{tr.smallCartFee}</span><span>{formatINR(bill.smallCartFee)}</span></div>
                      )}
                      {bill.couponDiscount > 0 && (
                        <div className="flex justify-between text-emerald-600 font-medium"><span>{tr.couponDiscount}</span><span>-{formatINR(bill.couponDiscount)}</span></div>
                      )}
                      <div className="flex justify-between font-bold text-base border-t border-neutral-200 dark:border-neutral-800 pt-3">
                        <span>{tr.toPay}</span>
                        <span>{formatINR(bill.total)}</span>
                      </div>
                      {bill.totalSavings > 0 && (
                        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          {tr.totalSavings} {formatINR(bill.totalSavings)}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        if (!user) {
                          onSignIn();
                          return;
                        }
                        setTab('checkout');
                      }}
                      className="w-full py-3.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0E0E0E] text-sm font-bold cursor-pointer mt-2"
                    >
                      {tr.proceedCheckout} · {formatINR(bill.total)}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* CHECKOUT TAB */}
        {tab === 'checkout' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center gap-3">
              <button onClick={() => setTab('cart')} className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer">
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h1 className="text-2xl font-bold">{tr.checkout}</h1>
            </div>

            {/* Address Section */}
            <section className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">{tr.deliveryAddress}</h2>
                <button
                  onClick={() => {
                    setShowNewAddress((s) => !s);
                    setAddrPinError(false);
                  }}
                  className="text-xs font-semibold text-[#CA8A04] cursor-pointer"
                >
                  {showNewAddress ? tr.cancel : `+ ${tr.addNewAddress}`}
                </button>
              </div>

              {!showNewAddress && addresses.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {addresses.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => setSelectedAddressId(a.id)}
                      className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                        selectedAddressId === a.id
                          ? 'border-[#EAB308] bg-[#FEF3C7]/50 dark:bg-[#2A240C]'
                          : 'border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      <p className="text-xs font-bold">{a.label} · {a.name}</p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">{a.line1}</p>
                      <p className="text-[11px] text-neutral-500 mt-0.5">{a.phone}</p>
                    </button>
                  ))}
                </div>
              )}

              {(showNewAddress || addresses.length === 0) && (
                <div className="space-y-4">
                  {/* Fix 6B #2: Highlight red message right next to map & scroll here when pin missing */}
                  <div ref={mapSectionRef} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold">
                        {lang === 'hi' ? 'मैप पर अपना घर पिन करें' : 'Tap the map to pin your delivery spot'}
                      </p>
                      {addrPin && (
                        <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                          {addrPin.lat.toFixed(4)}, {addrPin.lng.toFixed(4)}
                        </span>
                      )}
                    </div>
                    {addrPinError && (
                      <p className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 rounded-lg px-3 py-2">
                        {tr.pinError}
                      </p>
                    )}
                    <div className={addrPinError ? 'ring-2 ring-red-500 rounded-xl' : ''}>
                      <LeafletMap
                        center={[selectedStore.lat, selectedStore.lng]}
                        zoom={14}
                        heightClass="h-56"
                        autoFit={false}
                        markers={[
                          { id: 'store', lat: selectedStore.lat, lng: selectedStore.lng, label: selectedStore.name, kind: 'store' },
                          ...(addrPin ? [{ id: 'pin', lat: addrPin.lat, lng: addrPin.lng, label: addrLabel || 'Pin', kind: 'pin' as const }] : []),
                        ]}
                        onPickLocation={(lat, lng) => {
                          setAddrPin({ lat, lng });
                          setAddrPinError(false);
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Label (Home/Work)" className="px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm" />
                    <input value={addrName} onChange={(e) => setAddrName(e.target.value)} placeholder={lang === 'hi' ? 'पूरा नाम' : 'Full name'} className="px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm" />
                    <input value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} placeholder={lang === 'hi' ? 'फ़ोन नंबर' : 'Phone number'} className="px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm" />
                  </div>
                  <input value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} placeholder={lang === 'hi' ? 'मकान नंबर, गली, बिल्डिंग' : 'Flat / house no., street, landmark'} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm" />
                  <input value={addrNote} onChange={(e) => setAddrNote(e.target.value)} placeholder={lang === 'hi' ? 'डिलीवरी नोट (वैकल्पिक)' : 'Delivery note (optional)'} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm" />
                  <button
                    onClick={() => void handleSaveAddress()}
                    className="px-5 py-2.5 rounded-xl bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-sm font-semibold cursor-pointer"
                  >
                    {tr.save}
                  </button>
                </div>
              )}
            </section>

            {/* Rider Tip */}
            <section className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-bold">{tr.riderTip}</h2>
              <div className="flex flex-wrap gap-2">
                {[0, 10, 20, 30].map((amt) => (
                  <button
                    key={amt}
                    onClick={() => setRiderTip(amt)}
                    className={`px-4 py-2 rounded-xl border text-sm font-semibold cursor-pointer tabular-nums ${
                      riderTip === amt
                        ? 'bg-[#FACC15] border-[#EAB308] text-[#0E0E0E]'
                        : 'border-neutral-300 dark:border-neutral-700'
                    }`}
                  >
                    {amt === 0 ? (lang === 'hi' ? 'कोई नहीं' : 'None') : `₹${amt}`}
                  </button>
                ))}
              </div>
            </section>

            {/* Payment Method */}
            <section className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-bold">{tr.paymentMethod}</h2>
              <div className="space-y-2.5">
                <label className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer ${paymentMethod === 'cod' ? 'border-[#EAB308] bg-[#FEF3C7]/40 dark:bg-[#2A240C]' : 'border-neutral-200 dark:border-neutral-800'}`}>
                  <input type="radio" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} />
                  <span className="text-sm font-medium">{tr.cod}</span>
                </label>
                <label className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer ${paymentMethod === 'wallet' ? 'border-[#EAB308] bg-[#FEF3C7]/40 dark:bg-[#2A240C]' : 'border-neutral-200 dark:border-neutral-800'}`}>
                  <span className="flex items-center gap-3">
                    <input type="radio" checked={paymentMethod === 'wallet'} onChange={() => setPaymentMethod('wallet')} />
                    <span className="text-sm font-medium">{tr.wallet}</span>
                  </span>
                  <span className="text-xs font-bold tabular-nums">{formatINR(user?.walletBalance ?? 0)}</span>
                </label>
                <label className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer ${paymentMethod === 'demo_online' ? 'border-[#EAB308] bg-[#FEF3C7]/40 dark:bg-[#2A240C]' : 'border-neutral-200 dark:border-neutral-800'}`}>
                  <input type="radio" checked={paymentMethod === 'demo_online'} onChange={() => setPaymentMethod('demo_online')} />
                  <span className="text-sm font-medium">{tr.demoOnline}</span>
                </label>
              </div>

              {paymentMethod === 'demo_online' && (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-3">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {tr.demoNotice}
                  </p>
                  <div className="flex gap-2">
                    {(['upi', 'card', 'netbanking'] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setDemoSubMethod(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase cursor-pointer border ${
                          demoSubMethod === m ? 'bg-[#0E0E0E] text-[#FACC15] border-[#0E0E0E]' : 'bg-white dark:bg-[#171717] border-neutral-300 dark:border-neutral-700'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  {demoPayStatus === 'success' ? (
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      {lang === 'hi' ? 'डेमो भुगतान दर्ज हुआ' : 'Demo payment recorded'}: <span className="font-mono">{demoPayRef}</span>
                    </p>
                  ) : demoPayStatus === 'failed' ? (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-red-600 dark:text-red-400">{tr.paymentFailed}</p>
                      <button
                        onClick={() => setDemoPayStatus('idle')}
                        className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {tr.tryAgain}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        disabled={demoPayStatus === 'processing'}
                        onClick={() => void handleDemoPay('success')}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {tr.simulateSuccess} ({formatINR(bill.total)})
                      </button>
                      <button
                        disabled={demoPayStatus === 'processing'}
                        onClick={() => void handleDemoPay('failed')}
                        className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {tr.simulateFailure}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                disabled={checkoutBusy || !isOnline}
                onClick={() => void handlePlaceOrder()}
                className="w-full py-3.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0E0E0E] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {checkoutBusy
                  ? lang === 'hi' ? 'ऑर्डर बन रहा है...' : 'Placing order...'
                  : `${tr.placeOrder} · ${formatINR(bill.total)}`}
              </button>
            </section>
          </div>
        )}

        {/* TRACKING TAB */}
        {tab === 'tracking' && (
          <div className="max-w-4xl mx-auto space-y-5">
            <h1 className="text-2xl font-bold">{tr.liveTracking}</h1>
            {!trackedOrder ? (
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center space-y-2">
                <p className="font-semibold">{tr.emptyOrders}</p>
                <p className="text-sm text-neutral-500">{tr.emptyOrdersHint}</p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <div>
                    <p className="text-xs text-neutral-500 font-mono">{trackedOrder.orderNumber}</p>
                    <p className="text-lg font-bold mt-0.5">{STATUS_LABELS[trackedOrder.status][lang]}</p>
                  </div>
                  <div className="flex items-center gap-2 text-sm tabular-nums">
                    <Clock className="w-4 h-4 text-[#EAB308]" />
                    <span>
                      {trackedOrder.status === 'delivered'
                        ? lang === 'hi' ? 'पहुँच गया' : 'Arrived'
                        : tr.inMinutes(trackedOrder.etaMinutes || 10)}
                    </span>
                  </div>
                  <div className="bg-[#FEF3C7] dark:bg-[#2A240C] border border-[#EAB308] rounded-xl px-4 py-2.5 text-center">
                    <p className="text-[11px] font-medium text-neutral-700 dark:text-amber-200">{tr.secretCode}</p>
                    <p className="text-2xl font-bold font-mono tracking-widest text-[#0E0E0E] dark:text-[#FACC15]">
                      {trackedOrder.deliveryCode}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-neutral-500 -mt-3">{tr.shareCodeHint}</p>

                {trackingMarkers.length > 0 && (
                  <LeafletMap
                    center={[trackingMarkers[0].lat, trackingMarkers[0].lng]}
                    zoom={14}
                    heightClass="h-80"
                    autoFit={true}
                    markers={trackingMarkers}
                    polyline={
                      trackedOrder.address
                        ? [
                            [trackedOrder.storeLat ?? selectedStore.lat, trackedOrder.storeLng ?? selectedStore.lng],
                            ...(trackedOrder.riderLat && trackedOrder.riderLng
                              ? [[trackedOrder.riderLat, trackedOrder.riderLng] as [number, number]]
                              : []),
                            [trackedOrder.address.lat, trackedOrder.address.lng],
                          ]
                        : undefined
                    }
                  />
                )}

                {trackedOrder.riderName && (
                  <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-neutral-500">{lang === 'hi' ? 'डिलीवरी पार्टनर' : 'Delivery Partner'}</p>
                      <p className="text-sm font-bold">{trackedOrder.riderName}</p>
                    </div>
                    {trackedOrder.riderPhone && (
                      <a
                        href={`tel:${trackedOrder.riderPhone}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs font-semibold"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {lang === 'hi' ? 'कॉल करें' : 'Call'}
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* MY ORDERS TAB */}
        {tab === 'orders' && (
          <div className="max-w-4xl mx-auto space-y-5">
            <h1 className="text-2xl font-bold">{tr.myOrders}</h1>
            {!user ? (
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm">{lang === 'hi' ? 'अपने ऑर्डर देखने के लिए लॉग इन करें।' : 'Sign in to view your orders.'}</p>
                <button onClick={onSignIn} className="px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-sm font-semibold cursor-pointer">
                  {tr.signInGoogle}
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center space-y-2">
                <Package className="w-10 h-10 mx-auto text-neutral-400" />
                <p className="font-semibold">{tr.emptyOrders}</p>
                <p className="text-sm text-neutral-500">{tr.emptyOrdersHint}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((ord) => (
                  <div key={ord.id} className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-neutral-500">{ord.orderNumber} · {new Date(ord.createdAt).toLocaleString()}</p>
                        <p className="text-base font-bold">{STATUS_LABELS[ord.status][lang]}</p>
                      </div>
                      <p className="text-base font-bold tabular-nums">{formatINR(ord.total)}</p>
                    </div>

                    <ul className="text-xs space-y-1 text-neutral-600 dark:text-neutral-300 border-t border-neutral-100 dark:border-neutral-800 pt-2">
                      {ord.items.map((it, idx) => (
                        <li key={idx} className="flex justify-between gap-2">
                          <span>
                            {lang === 'hi' ? it.nameHi : it.name} × {it.qty}
                            {/* Fix 8B #4: Proper Hindi translation for availability note */}
                            {it.unavailable && (
                              <span className="ml-2 text-amber-700 dark:text-amber-400">
                                ({tr.availabilityNote(0, it.requestedQty || 1)})
                              </span>
                            )}
                          </span>
                          <span className="tabular-nums">{formatINR(it.price * it.qty)}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        onClick={() => {
                          setTrackedOrderId(ord.id);
                          setTab('tracking');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FACC15] text-[#0E0E0E] text-xs font-semibold cursor-pointer"
                      >
                        {tr.liveTracking}
                      </button>
                      <button
                        onClick={() => setPrintOrder(ord)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {tr.printBill}
                      </button>
                      <button
                        onClick={() => {
                          const restored: CartItem[] = [];
                          ord.items.forEach((it) => {
                            const found = products.find((p) => p.id === it.productId);
                            if (found && getStock(found) > 0) {
                              restored.push({ product: found, qty: Math.min(Math.max(1, it.qty), getStock(found)) });
                            }
                          });
                          if (restored.length > 0) {
                            setCart(restored);
                            setTab('cart');
                            notify(lang === 'hi' ? 'सामान कार्ट में जोड़ दिया गया' : 'Items added to cart');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {tr.reorder}
                      </button>
                      {ord.status === 'placed' && (
                        <button
                          onClick={async () => {
                            try {
                              await cancelOrderByCustomer(ord, user);
                              notify(lang === 'hi' ? 'ऑर्डर रद्द हो गया।' : 'Order cancelled.');
                            } catch (e) {
                              notify((e as Error).message, 'err');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg border border-red-300 text-red-600 text-xs font-semibold cursor-pointer"
                        >
                          {tr.cancelOrder}
                        </button>
                      )}
                      {ord.status === 'delivered' && !ord.rating && (
                        <button
                          onClick={() => setRatingDraft({ orderId: ord.id, stars: 5, comment: '' })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 text-[#EAB308]" />
                          {tr.rateOrder}
                        </button>
                      )}
                      {ord.status === 'delivered' && (
                        <button
                          onClick={() =>
                            setHelpDraft({
                              order: ord,
                              issueType: 'missing',
                              itemName: ord.items[0]?.name || '',
                              amount: ord.items[0]?.price || 50,
                              note: '',
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          {tr.reportIssue}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* WALLET TAB */}
        {tab === 'wallet' && (
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="bg-[#0E0E0E] text-white rounded-2xl p-6 flex items-center justify-between">
              <div>
                <p className="text-xs text-neutral-400">{tr.walletBalance}</p>
                <p className="text-3xl font-bold text-[#FACC15] tabular-nums mt-1">
                  {formatINR(user?.walletBalance ?? 0)}
                </p>
              </div>
              <Wallet className="w-10 h-10 text-[#FACC15]" />
            </div>
            <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl divide-y divide-neutral-200 dark:divide-neutral-800">
              {walletTxs.length === 0 ? (
                <p className="p-6 text-sm text-neutral-500 text-center">
                  {lang === 'hi' ? 'अभी कोई वॉलेट लेन-देन नहीं है।' : 'No wallet transactions yet.'}
                </p>
              ) : (
                walletTxs.map((tx) => (
                  <div key={tx.id} className="p-4 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium">{tx.reason}</p>
                      <p className="text-xs text-neutral-500">{new Date(tx.createdAt).toLocaleString()}</p>
                    </div>
                    <p className={`font-bold tabular-nums ${tx.type === 'credit' ? 'text-emerald-600' : 'text-red-600'}`}>
                      {tx.type === 'credit' ? '+' : '-'}{formatINR(tx.amount)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-[#161616] rounded-t-3xl sm:rounded-2xl max-w-md w-full p-6 space-y-4 border border-neutral-200 dark:border-neutral-800">
            <div className="flex items-start justify-between">
              <p className="text-xs text-neutral-500">
                Shelf {selectedProduct.shelfLocation} · {selectedProduct.packSize}
              </p>
              <button onClick={() => setSelectedProduct(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="h-44 rounded-2xl bg-[#FAF7F0] dark:bg-[#222222] flex items-center justify-center">
              <ProductSvg type={selectedProduct.svgType} className="w-32 h-32" />
            </div>
            <div>
              <h2 className="text-xl font-bold">{productLabel(selectedProduct, lang)}</h2>
              <p className="text-xs text-neutral-500 mt-1 tabular-nums">
                {getStock(selectedProduct)} {tr.inStock}
              </p>
            </div>
            <div className="flex items-center justify-between pt-2">
              <div className="tabular-nums">
                <p className="text-2xl font-bold">{formatINR(selectedProduct.price)}</p>
                {selectedProduct.mrp > selectedProduct.price && (
                  <p className="text-xs text-neutral-400 line-through">MRP {formatINR(selectedProduct.mrp)}</p>
                )}
              </div>
              <button
                disabled={getStock(selectedProduct) === 0}
                onClick={() => {
                  updateCartQty(selectedProduct, 1);
                  setSelectedProduct(null);
                }}
                className="px-6 py-3 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-sm font-bold cursor-pointer disabled:opacity-40"
              >
                {getStock(selectedProduct) === 0 ? tr.outOfStock : tr.add}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Location Picker Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161616] border border-neutral-200 dark:border-neutral-800 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{lang === 'hi' ? 'डिलीवरी क्षेत्र चुनें' : 'Choose Delivery Area'}</h3>
              <button onClick={() => setShowLocationModal(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <button
              onClick={handleUseMyLocation}
              className="w-full py-2.5 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Navigation className="w-4 h-4" />
              {lang === 'hi' ? 'मेरी लाइव लोकेशन उपयोग करें' : 'Use My Current Location'}
            </button>
            <div className="space-y-2">
              {stores.map((st) => (
                <button
                  key={st.id}
                  onClick={() => {
                    setSelectedStoreId(st.id);
                    setOutOfZone(null);
                    setShowLocationModal(false);
                  }}
                  className={`w-full p-3.5 rounded-xl border text-left cursor-pointer ${
                    selectedStoreId === st.id
                      ? 'border-[#EAB308] bg-[#FEF3C7]/50 dark:bg-[#2A240C]'
                      : 'border-neutral-200 dark:border-neutral-800'
                  }`}
                >
                  <p className="text-sm font-bold">{storeLabel(st, lang)}</p>
                  <p className="text-xs text-neutral-500">
                    {lang === 'hi' ? st.areaHi : st.area} · {st.radiusKm} km · {st.openTime}–{st.closeTime}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Rating Modal */}
      {ratingDraft && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161616] rounded-2xl max-w-sm w-full p-5 space-y-4">
            <h3 className="text-base font-bold">{tr.rateOrder}</h3>
            <div className="flex gap-2 justify-center">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setRatingDraft({ ...ratingDraft, stars: n })} className="cursor-pointer">
                  <Star className={`w-8 h-8 ${n <= ratingDraft.stars ? 'fill-[#FACC15] text-[#FACC15]' : 'text-neutral-300'}`} />
                </button>
              ))}
            </div>
            <textarea
              value={ratingDraft.comment}
              onChange={(e) => setRatingDraft({ ...ratingDraft, comment: e.target.value })}
              placeholder={lang === 'hi' ? 'अपना अनुभव लिखें (वैकल्पिक)' : 'Share feedback (optional)'}
              className="w-full p-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm"
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRatingDraft(null)} className="px-4 py-2 text-xs font-medium cursor-pointer">{tr.cancel}</button>
              <button
                onClick={async () => {
                  try {
                    await updateDoc(doc(db, 'orders', ratingDraft.orderId), {
                      rating: ratingDraft.stars,
                      ratingComment: ratingDraft.comment.trim(),
                      updatedAt: new Date().toISOString(),
                    });
                    setRatingDraft(null);
                    notify(lang === 'hi' ? 'रेटिंग के लिए धन्यवाद!' : 'Thanks for rating!');
                  } catch (e) {
                    notify((e as Error).message, 'err');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs font-semibold cursor-pointer"
              >
                {tr.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help / Refund Modal */}
      {helpDraft && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161616] rounded-2xl max-w-md w-full p-5 space-y-3">
            <h3 className="text-base font-bold">{tr.reportIssue}</h3>
            <p className="text-xs text-neutral-500 font-mono">{helpDraft.order.orderNumber}</p>
            <select
              value={helpDraft.issueType}
              onChange={(e) => setHelpDraft({ ...helpDraft, issueType: e.target.value as 'missing' | 'damaged' | 'wrong' | 'other' })}
              className="w-full p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1D1D1D] text-sm"
            >
              <option value="missing">{lang === 'hi' ? 'सामान गायब है' : 'Missing item'}</option>
              <option value="damaged">{lang === 'hi' ? 'सामान खराब/टूटा है' : 'Damaged item'}</option>
              <option value="wrong">{lang === 'hi' ? 'गलत सामान मिला' : 'Wrong item delivered'}</option>
              <option value="other">{lang === 'hi' ? 'अन्य समस्या' : 'Other issue'}</option>
            </select>
            <input
              value={helpDraft.itemName}
              onChange={(e) => setHelpDraft({ ...helpDraft, itemName: e.target.value })}
              placeholder={lang === 'hi' ? 'सामान का नाम' : 'Item name'}
              className="w-full p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm"
            />
            <input
              type="number"
              value={helpDraft.amount}
              onChange={(e) => setHelpDraft({ ...helpDraft, amount: Math.max(0, Number(e.target.value)) })}
              placeholder={lang === 'hi' ? 'रिफंड राशि (₹)' : 'Requested refund amount (₹)'}
              className="w-full p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm"
            />
            <textarea
              value={helpDraft.note}
              onChange={(e) => setHelpDraft({ ...helpDraft, note: e.target.value })}
              placeholder={lang === 'hi' ? 'समस्या बताएँ' : 'Describe the issue'}
              className="w-full p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm"
              rows={2}
            />
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setHelpDraft(null)} className="px-4 py-2 text-xs font-medium cursor-pointer">{tr.cancel}</button>
              <button
                onClick={async () => {
                  if (!user) return;
                  try {
                    await addDoc(collection(db, 'helpRequests'), {
                      orderId: helpDraft.order.id,
                      orderNumber: helpDraft.order.orderNumber,
                      customerId: user.uid,
                      customerName: user.displayName,
                      issueType: helpDraft.issueType,
                      itemName: helpDraft.itemName.trim(),
                      requestedAmount: helpDraft.amount,
                      note: helpDraft.note.trim(),
                      status: 'pending',
                      createdAt: new Date().toISOString(),
                    });
                    await addOrderHistory(helpDraft.order.id, 'help_requested', user, `Reported ${helpDraft.issueType}: ${helpDraft.itemName}`);
                    setHelpDraft(null);
                    notify(lang === 'hi' ? 'शिकायत दर्ज हुई। एडमिन की मंजूरी के बाद वॉलेट में पैसा आएगा।' : 'Request submitted for admin review.');
                  } catch (e) {
                    notify((e as Error).message, 'err');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs font-semibold cursor-pointer"
              >
                {tr.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Cart Bar on Mobile when Shop active */}
      {tab === 'shop' && totalCartItems > 0 && (
        <div className="fixed bottom-16 left-3 right-3 z-30 md:hidden no-print">
          <button
            onClick={() => setTab('cart')}
            className="w-full py-3 px-4 rounded-xl bg-[#0E0E0E] text-[#FACC15] flex items-center justify-between shadow-xl cursor-pointer"
          >
            <span className="text-xs font-semibold tabular-nums">
              {totalCartItems} {lang === 'hi' ? 'सामान' : 'item(s)'} · {formatINR(bill.total)}
            </span>
            <span className="text-xs font-bold">{tr.viewCart} →</span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-white/95 dark:bg-[#121212]/95 backdrop-blur border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-4 h-14 no-print">
        {([
          ['shop', Home, lang === 'hi' ? 'होम' : 'Shop'],
          ['cart', ShoppingCart, tr.cart],
          ['orders', Package, tr.myOrders],
          ['tracking', Clock, lang === 'hi' ? 'ट्रैक' : 'Track'],
        ] as [CustomerTab, React.FC<{ className?: string }>, string][]).map(([key, Icon, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              tab === key ? 'text-[#CA8A04] dark:text-[#FACC15]' : 'text-neutral-500'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};

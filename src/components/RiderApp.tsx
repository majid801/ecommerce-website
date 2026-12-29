import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  Globe,
  Moon,
  Navigation,
  Power,
  Sun,
  Wallet,
} from 'lucide-react';
import { Language, Order, RiderProfile, Store, UserProfile } from '../types';
import { db } from '../lib/firebase';
import { formatINR } from '../lib/geo';
import { STATUS_LABELS, t } from '../lib/i18n';
import { addOrderHistory, riderDeliverOrder, riderPickupOrder } from '../lib/orderService';
import { LeafletMap, MapMarkerPoint } from './LeafletMap';
import { PWAInstallButton } from './PwaControls';

interface RiderAppProps {
  lang: Language;
  dark: boolean;
  user: UserProfile | null;
  stores: Store[];
  onToggleLang: () => void;
  onToggleDark: () => void;
  onBackHub: () => void;
  onSignIn: () => void;
}

export const RiderApp: React.FC<RiderAppProps> = ({
  lang,
  dark,
  user,
  stores,
  onToggleLang,
  onToggleDark,
  onBackHub,
  onSignIn,
}) => {
  const tr = t(lang);
  const authorized = Boolean(user && (user.role === 'rider' || user.role === 'admin'));

  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [readyOrders, setReadyOrders] = useState<Order[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [declinedIds, setDeclinedIds] = useState<string[]>([]);
  const [countdown, setCountdown] = useState(30);

  const [pickupCodeInput, setPickupCodeInput] = useState('');
  const [deliveryCodeInput, setDeliveryCodeInput] = useState('');
  const [cashConfirmed, setCashConfirmed] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const simTimerRef = useRef<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  const notify = (msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!authorized || !user) return;
    const riderRef = doc(db, 'riders', user.uid);
    const defaultStore = stores[0];

    const unsubRider = onSnapshot(riderRef, (snap) => {
      if (snap.exists()) {
        setRider(snap.data() as RiderProfile);
      } else {
        const seed: RiderProfile = {
          userId: user.uid,
          name: user.displayName,
          phone: user.phone || '+91 98000 00000',
          online: false,
          lat: defaultStore?.lat ?? 28.5594,
          lng: defaultStore?.lng ?? 77.2066,
          currentOrderId: '',
          todayEarnings: 0,
          weekEarnings: 0,
          cashToHandOver: 0,
          completedToday: 0,
          updatedAt: new Date().toISOString(),
        };
        void setDoc(riderRef, seed);
        setRider(seed);
      }
    });

    const unsubReady = onSnapshot(
      query(collection(db, 'orders'), where('status', '==', 'ready'), limit(20)),
      (snap) => {
        setReadyOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
      },
      (err) => console.warn('Ready orders listener:', err.message)
    );

    const unsubMine = onSnapshot(
      query(collection(db, 'orders'), where('riderId', '==', user.uid), limit(25)),
      (snap) => {
        setMyOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
      },
      (err) => console.warn('My rider orders:', err.message)
    );

    return () => {
      unsubRider();
      unsubReady();
      unsubMine();
    };
  }, [authorized, user?.uid]);

  const activeOrder = useMemo(
    () => myOrders.find((o) => ['ready', 'picked_up'].includes(o.status)) || null,
    [myOrders]
  );

  const offerOrder = useMemo(() => {
    if (!rider?.online || activeOrder) return null;
    return readyOrders.find((o) => !o.riderId && !declinedIds.includes(o.id)) || null;
  }, [rider?.online, activeOrder, readyOrders, declinedIds]);

  // 30-second countdown for new delivery offers
  useEffect(() => {
    if (!offerOrder) {
      setCountdown(30);
      return;
    }
    setCountdown(30);
    const id = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          setDeclinedIds((d) => [...d, offerOrder.id]);
          return 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [offerOrder?.id]);

  // Cleanup ride simulation timer on unmount
  useEffect(() => {
    return () => {
      if (simTimerRef.current) window.clearInterval(simTimerRef.current);
    };
  }, []);

  const toggleOnline = async () => {
    if (!user || !rider) return;
    const next = !rider.online;
    await updateDoc(doc(db, 'riders', user.uid), {
      online: next,
      updatedAt: new Date().toISOString(),
    });
    notify(next ? 'You are now Online!' : 'You are now Offline');
  };

  const handleAcceptOffer = async (ord: Order) => {
    if (!user || !rider) return;
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'orders', ord.id), {
        riderId: user.uid,
        riderName: rider.name,
        riderPhone: rider.phone || '',
        riderLat: rider.lat,
        riderLng: rider.lng,
        updatedAt: now,
      });
      await updateDoc(doc(db, 'riders', user.uid), {
        currentOrderId: ord.id,
        updatedAt: now,
      });
      await addOrderHistory(ord.id, ord.status, user, `Rider ${rider.name} accepted delivery offer`);
      notify(`Accepted ${ord.orderNumber}`);
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleSimulateRide = () => {
    if (!activeOrder || !user || !rider) return;
    if (simulating) {
      if (simTimerRef.current) window.clearInterval(simTimerRef.current);
      setSimulating(false);
      return;
    }
    const targetLat =
      activeOrder.status === 'picked_up'
        ? activeOrder.address?.lat ?? stores[0].lat
        : activeOrder.storeLat ?? stores[0].lat;
    const targetLng =
      activeOrder.status === 'picked_up'
        ? activeOrder.address?.lng ?? stores[0].lng
        : activeOrder.storeLng ?? stores[0].lng;

    let step = 0;
    const totalSteps = 6;
    const startLat = rider.lat;
    const startLng = rider.lng;
    setSimulating(true);

    // Throttled >= 1.6s updates per Firestore quota efficiency guidelines
    simTimerRef.current = window.setInterval(async () => {
      step += 1;
      const ratio = Math.min(1, step / totalSteps);
      const nextLat = Number((startLat + (targetLat - startLat) * ratio).toFixed(6));
      const nextLng = Number((startLng + (targetLng - startLng) * ratio).toFixed(6));
      const eta = Math.max(1, Math.round((1 - ratio) * 8));
      const now = new Date().toISOString();
      try {
        await updateDoc(doc(db, 'riders', user.uid), {
          lat: nextLat,
          lng: nextLng,
          updatedAt: now,
        });
        await updateDoc(doc(db, 'orders', activeOrder.id), {
          riderLat: nextLat,
          riderLng: nextLng,
          etaMinutes: eta,
          updatedAt: now,
        });
      } catch {
        // Ignore transient stop
      }
      if (step >= totalSteps) {
        if (simTimerRef.current) window.clearInterval(simTimerRef.current);
        setSimulating(false);
        notify('Arrived at destination!');
      }
    }, 1600);
  };

  const mapMarkers: MapMarkerPoint[] = useMemo(() => {
    const pts: MapMarkerPoint[] = [];
    if (rider) {
      pts.push({ id: 'rider', lat: rider.lat, lng: rider.lng, label: 'You', kind: 'rider' });
    }
    if (activeOrder) {
      pts.push({
        id: 'store',
        lat: activeOrder.storeLat ?? stores[0].lat,
        lng: activeOrder.storeLng ?? stores[0].lng,
        label: activeOrder.storeName || 'Store',
        kind: 'store',
      });
      if (activeOrder.address) {
        pts.push({
          id: 'home',
          lat: activeOrder.address.lat,
          lng: activeOrder.address.lng,
          label: activeOrder.customerName || 'Customer',
          kind: 'home',
        });
      }
    }
    return pts;
  }, [rider, activeOrder, stores]);

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center space-y-4">
          <Bike className="w-10 h-10 mx-auto text-[#EAB308]" />
          <h1 className="text-xl font-bold">{tr.riderApp}</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            {lang === 'hi'
              ? 'यह ऐप केवल राइडर और एडमिन के लिए है।'
              : 'Delivery rider and admin access only.'}
          </p>
          {!user ? (
            <button onClick={onSignIn} className="w-full py-3 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-sm font-bold cursor-pointer">
              {tr.signInGoogle}
            </button>
          ) : (
            <p className="text-xs text-red-600">{user.email} ({user.role})</p>
          )}
          <button onClick={onBackHub} className="w-full py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm cursor-pointer">
            {tr.openHub}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] text-[#111111] dark:text-[#F8F6F1] pb-16">
      {toast && (
        <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl text-sm font-medium shadow-xl ${toast.kind === 'err' ? 'bg-red-600 text-white' : 'bg-[#0E0E0E] text-[#FACC15]'}`}>
          {toast.msg}
        </div>
      )}

      <header className="sticky top-0 z-30 bg-[#FAF7F0]/95 dark:bg-[#0D0D0D]/95 backdrop-blur border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={onBackHub} className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 cursor-pointer">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base font-bold">{tr.riderApp}</h1>
              <p className="text-xs text-neutral-500">{rider?.name}</p>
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

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {/* Online / Offline Big Switch */}
        <button
          onClick={() => void toggleOnline()}
          className={`w-full py-5 px-6 rounded-2xl font-bold text-lg flex items-center justify-between transition-colors cursor-pointer ${
            rider?.online
              ? 'bg-[#FACC15] text-[#0E0E0E]'
              : 'bg-[#0E0E0E] text-white dark:bg-[#1E1E1E]'
          }`}
        >
          <span className="flex items-center gap-3">
            <Power className="w-6 h-6" />
            {rider?.online ? tr.online : tr.offline}
          </span>
          <span className="text-sm font-medium">
            {rider?.online ? tr.goOffline : tr.goOnline}
          </span>
        </button>

        {/* Earnings KPI Row */}
        <div className="grid grid-cols-3 gap-3 tabular-nums">
          <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4">
            <p className="text-[11px] text-neutral-500">{lang === 'hi' ? 'आज की कमाई' : 'Today'}</p>
            <p className="text-xl font-bold mt-1">{formatINR(rider?.todayEarnings ?? 0)}</p>
          </div>
          <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4">
            <p className="text-[11px] text-neutral-500">{lang === 'hi' ? 'इस सप्ताह' : 'This Week'}</p>
            <p className="text-xl font-bold mt-1">{formatINR(rider?.weekEarnings ?? 0)}</p>
          </div>
          <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4">
            <p className="text-[11px] text-neutral-500">{lang === 'hi' ? 'नकद जमा करना है' : 'Cash to Hand Over'}</p>
            <p className="text-xl font-bold mt-1 text-[#CA8A04] dark:text-[#FACC15]">{formatINR(rider?.cashToHandOver ?? 0)}</p>
          </div>
        </div>

        {/* 30-second Incoming Delivery Offer */}
        {offerOrder && (
          <div className="bg-[#0E0E0E] text-white rounded-2xl p-6 space-y-4 border-2 border-[#FACC15]">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#FACC15]">
                {lang === 'hi' ? 'नया डिलीवरी ऑफर' : 'New Delivery Offer'}
              </h2>
              <span className="font-mono text-2xl font-bold tabular-nums text-[#FACC15]">
                {countdown}s
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm tabular-nums">
              <div>
                <p className="text-xs text-neutral-400">Order</p>
                <p className="font-bold font-mono">{offerOrder.orderNumber}</p>
              </div>
              <div>
                <p className="text-xs text-neutral-400">{lang === 'hi' ? 'आपकी कमाई' : 'You Earn'}</p>
                <p className="font-bold text-[#FACC15]">{formatINR(offerOrder.riderEarning || 35)}</p>
              </div>
              <div>
                <p className="text-xs text-neutral-400">{lang === 'hi' ? 'दूरी' : 'Distance'}</p>
                <p className="font-bold">{offerOrder.distanceKm ?? 1.8} km</p>
              </div>
              <div>
                <p className="text-xs text-neutral-400">{lang === 'hi' ? 'भुगतान' : 'Payment'}</p>
                <p className="font-bold uppercase">{offerOrder.paymentMethod}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => void handleAcceptOffer(offerOrder)}
                className="flex-1 py-3 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-sm font-bold cursor-pointer"
              >
                {tr.accept}
              </button>
              <button
                onClick={() => setDeclinedIds((prev) => [...prev, offerOrder.id])}
                className="px-5 py-3 rounded-xl bg-neutral-800 text-white text-sm font-medium cursor-pointer"
              >
                {tr.decline}
              </button>
            </div>
          </div>
        )}

        {/* Active Delivery Workflow */}
        {activeOrder && (
          <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono text-neutral-500">{activeOrder.orderNumber}</p>
                <h2 className="text-lg font-bold">{STATUS_LABELS[activeOrder.status][lang]}</h2>
                <p className="text-xs text-neutral-500">{activeOrder.address?.line1}</p>
              </div>
              <button
                onClick={handleSimulateRide}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs font-bold cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                {simulating ? 'Stop Sim' : tr.simulateRide}
              </button>
            </div>

            {mapMarkers.length > 0 && (
              <LeafletMap
                center={[mapMarkers[0].lat, mapMarkers[0].lng]}
                zoom={14}
                heightClass="h-64"
                markers={mapMarkers}
                polyline={
                  activeOrder.address
                    ? [
                        [rider?.lat ?? stores[0].lat, rider?.lng ?? stores[0].lng],
                        activeOrder.status === 'picked_up'
                          ? [activeOrder.address.lat, activeOrder.address.lng]
                          : [activeOrder.storeLat ?? stores[0].lat, activeOrder.storeLng ?? stores[0].lng],
                      ]
                    : undefined
                }
              />
            )}

            {activeOrder.status === 'ready' && (
              <div className="p-4 rounded-xl bg-[#FAF7F0] dark:bg-[#1F1F1F] space-y-3">
                <p className="text-xs font-semibold">
                  {lang === 'hi'
                    ? `पिकअप के लिए ऑर्डर नंबर डालें (${activeOrder.orderNumber})`
                    : `Enter order number to confirm pickup (${activeOrder.orderNumber})`}
                </p>
                <div className="flex gap-2">
                  <input
                    value={pickupCodeInput}
                    onChange={(e) => setPickupCodeInput(e.target.value)}
                    placeholder="TZ-12345"
                    className="flex-1 px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121212] text-sm font-mono uppercase"
                  />
                  <button
                    onClick={async () => {
                      try {
                        await riderPickupOrder(activeOrder, pickupCodeInput, user!);
                        setPickupCodeInput('');
                        notify('Picked up! Head to customer.');
                      } catch (e) {
                        notify((e as Error).message, 'err');
                      }
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#FACC15] text-[#0E0E0E] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    {tr.confirmPickup}
                  </button>
                </div>
              </div>
            )}

            {activeOrder.status === 'picked_up' && (
              <div className="p-4 rounded-xl bg-[#FAF7F0] dark:bg-[#1F1F1F] space-y-3">
                <p className="text-xs font-semibold">
                  {lang === 'hi'
                    ? 'ग्राहक से 4-अंक का डिलीवरी कोड पूछें'
                    : 'Ask customer for their secret 4-digit delivery code'}
                </p>
                <input
                  value={deliveryCodeInput}
                  onChange={(e) => setDeliveryCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4-digit code"
                  className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121212] text-lg font-mono tracking-widest text-center"
                />
                {activeOrder.paymentMethod === 'cod' && (
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-100/80 dark:bg-amber-950/40 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cashConfirmed}
                      onChange={(e) => setCashConfirmed(e.target.checked)}
                    />
                    <span>
                      {lang === 'hi'
                        ? `मैंने ग्राहक से ${formatINR(activeOrder.total)} नकद ले लिए हैं`
                        : `I have collected ${formatINR(activeOrder.total)} cash from the customer`}
                    </span>
                  </label>
                )}
                <button
                  onClick={async () => {
                    try {
                      await riderDeliverOrder(activeOrder, deliveryCodeInput, cashConfirmed, user!, rider!);
                      setDeliveryCodeInput('');
                      setCashConfirmed(false);
                      notify('Order delivered! Earnings added.');
                    } catch (e) {
                      notify((e as Error).message, 'err');
                    }
                  }}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {tr.deliverOrder}
                </button>
              </div>
            )}
          </div>
        )}

        {!activeOrder && !offerOrder && (
          <div className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center space-y-2">
            <Wallet className="w-9 h-9 mx-auto text-neutral-400" />
            <p className="font-semibold">
              {rider?.online
                ? lang === 'hi' ? 'नए ऑर्डर का इंतज़ार है...' : 'Waiting for delivery offers...'
                : lang === 'hi' ? 'ऑर्डर लेने के लिए ऑनलाइन हों' : 'Go online to receive delivery offers'}
            </p>
          </div>
        )}
      </main>
    </div>
  );
};

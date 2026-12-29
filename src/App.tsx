import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query } from 'firebase/firestore';
import {
  AppView,
  Banner,
  Category,
  Coupon,
  FeeSettings,
  Language,
  PolicyTab,
  Product,
  Store,
  UserProfile,
} from './types';
import { auth, db, googleProvider, testConnection } from './lib/firebase';
import { ensureUserProfile } from './lib/orderService';
import {
  DEFAULT_FEES,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_STORES,
} from './lib/seedData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PwaControls';
import { LauncherHub } from './components/LauncherHub';
import { CustomerApp } from './components/CustomerApp';
import { StoreApp } from './components/StoreApp';
import { RiderApp } from './components/RiderApp';
import { AdminPanel } from './components/AdminPanel';
import { PolicyPages } from './components/PolicyPages';

function getInitialView(): AppView {
  const hash = window.location.hash.replace('#/', '').split('?')[0];
  if (hash === 'customer' || hash === 'store' || hash === 'rider' || hash === 'admin' || hash === 'policies') {
    return hash;
  }
  return 'hub';
}

export default function App() {
  const [view, setView] = useState<AppView>(getInitialView);
  const [policyTab, setPolicyTab] = useState<PolicyTab>('privacy');
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('tezthela_lang');
    return saved === 'hi' ? 'hi' : 'en';
  });
  const [dark, setDark] = useState<boolean>(() => {
    return localStorage.getItem('tezthela_theme') === 'dark';
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [stores, setStores] = useState<Store[]>(SEED_STORES);
  const [categories, setCategories] = useState<Category[]>(SEED_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [banners, setBanners] = useState<Banner[]>(SEED_BANNERS);
  const [coupons, setCoupons] = useState<Coupon[]>(SEED_COUPONS);
  const [fees, setFees] = useState<FeeSettings>(DEFAULT_FEES);
  const [catalogIsLive, setCatalogIsLive] = useState(false);

  // Register lightweight service worker for PWA
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    void testConnection();
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      localStorage.setItem('tezthela_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('tezthela_theme', 'light');
    }
  }, [dark]);

  // Persist language choice
  useEffect(() => {
    localStorage.setItem('tezthela_lang', lang);
  }, [lang]);

  // Sync hash navigation
  const navigate = (next: AppView, policy?: PolicyTab) => {
    setView(next);
    if (policy) setPolicyTab(policy);
    window.location.hash = next === 'hub' ? '/' : `/${next}`;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  useEffect(() => {
    const onHash = () => setView(getInitialView());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Auth listener & live user profile sync
  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = undefined;
      }
      if (!fbUser) {
        setUser(null);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await ensureUserProfile(
          fbUser.uid,
          fbUser.email || '',
          fbUser.displayName || 'User'
        );
        setUser(profile);
        unsubProfile = onSnapshot(doc(db, 'users', fbUser.uid), (snap) => {
          if (snap.exists()) {
            setUser(snap.data() as UserProfile);
          }
        });
      } catch (err) {
        console.error('Auth profile error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => {
      unsubAuth();
      unsubProfile?.();
    };
  }, []);

  // Public catalog real-time listeners (falls back cleanly to bundled seed catalog until Admin clicks Sync)
  useEffect(() => {
    const unsubStores = onSnapshot(
      query(collection(db, 'stores'), limit(20)),
      (snap) => {
        if (!snap.empty) {
          setStores(snap.docs.map((d) => d.data() as Store));
        }
      },
      () => undefined
    );
    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), limit(30)),
      (snap) => {
        if (!snap.empty) {
          const sorted = snap.docs
            .map((d) => d.data() as Category)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          setCategories(sorted);
        }
      },
      () => undefined
    );
    const unsubProds = onSnapshot(
      query(collection(db, 'products'), limit(200)),
      (snap) => {
        if (!snap.empty) {
          setProducts(snap.docs.map((d) => d.data() as Product));
          setCatalogIsLive(true);
        } else {
          setCatalogIsLive(false);
        }
      },
      () => undefined
    );
    const unsubBanners = onSnapshot(
      query(collection(db, 'banners'), limit(10)),
      (snap) => {
        if (!snap.empty) {
          setBanners(snap.docs.map((d) => d.data() as Banner));
        }
      },
      () => undefined
    );
    const unsubCoupons = onSnapshot(
      query(collection(db, 'coupons'), limit(25)),
      (snap) => {
        if (!snap.empty) {
          setCoupons(snap.docs.map((d) => d.data() as Coupon));
        }
      },
      () => undefined
    );
    const unsubFees = onSnapshot(
      doc(db, 'settings', 'fees'),
      (snap) => {
        if (snap.exists()) {
          setFees(snap.data() as FeeSettings);
        }
      },
      () => undefined
    );

    return () => {
      unsubStores();
      unsubCats();
      unsubProds();
      unsubBanners();
      unsubCoupons();
      unsubFees();
    };
  }, []);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Google Sign-In error:', err);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-[#FACC15] border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <OfflineIndicator lang={lang} />
      {view === 'hub' && (
        <LauncherHub
          lang={lang}
          dark={dark}
          user={user}
          onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
          onToggleDark={() => setDark((d) => !d)}
          onNavigate={navigate}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
        />
      )}
      {view === 'customer' && (
        <CustomerApp
          lang={lang}
          dark={dark}
          user={user}
          stores={stores}
          categories={categories}
          products={products}
          banners={banners}
          coupons={coupons}
          fees={fees}
          catalogIsLive={catalogIsLive}
          onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
          onToggleDark={() => setDark((d) => !d)}
          onBackHub={() => navigate('hub')}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onOpenPolicies={() => navigate('policies', 'refund')}
        />
      )}
      {view === 'store' && (
        <StoreApp
          lang={lang}
          dark={dark}
          user={user}
          stores={stores}
          products={products}
          onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
          onToggleDark={() => setDark((d) => !d)}
          onBackHub={() => navigate('hub')}
          onSignIn={() => void handleSignIn()}
        />
      )}
      {view === 'rider' && (
        <RiderApp
          lang={lang}
          dark={dark}
          user={user}
          stores={stores}
          onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
          onToggleDark={() => setDark((d) => !d)}
          onBackHub={() => navigate('hub')}
          onSignIn={() => void handleSignIn()}
        />
      )}
      {view === 'admin' && (
        <AdminPanel
          lang={lang}
          dark={dark}
          user={user}
          stores={stores}
          categories={categories}
          products={products}
          banners={banners}
          coupons={coupons}
          fees={fees}
          catalogIsLive={catalogIsLive}
          onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
          onToggleDark={() => setDark((d) => !d)}
          onBackHub={() => navigate('hub')}
          onSignIn={() => void handleSignIn()}
        />
      )}
      {view === 'policies' && (
        <PolicyPages
          lang={lang}
          initialTab={policyTab}
          onBack={() => navigate('hub')}
        />
      )}
    </ErrorBoundary>
  );
}

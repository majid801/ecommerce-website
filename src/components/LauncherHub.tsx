import React from 'react';
import { ArrowRight, Bike, Globe, Moon, ShieldCheck, ShoppingBag, Store as StoreIcon, Sun, Zap } from 'lucide-react';
import { AppView, Language, PolicyTab, UserProfile } from '../types';
import { t } from '../lib/i18n';
import { PWAInstallButton } from './PwaControls';

interface LauncherHubProps {
  lang: Language;
  dark: boolean;
  user: UserProfile | null;
  onToggleLang: () => void;
  onToggleDark: () => void;
  onNavigate: (view: AppView, policy?: PolicyTab) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const LauncherHub: React.FC<LauncherHubProps> = ({
  lang,
  dark,
  user,
  onToggleLang,
  onToggleDark,
  onNavigate,
  onSignIn,
  onSignOut,
}) => {
  const tr = t(lang);

  const apps: {
    view: AppView;
    title: string;
    subtitle: string;
    meta: string;
    icon: React.ReactNode;
    img?: string;
    accent: string;
  }[] = [
    {
      view: 'customer',
      title: tr.customerApp,
      subtitle:
        lang === 'hi'
          ? '12 श्रेणियाँ, 60 उत्पाद, हिंदी व स्मार्ट खोज, कार्ट, कूपन, डेमो भुगतान और लाइव ट्रैकिंग।'
          : 'Browse 12 categories & 60 items, fuzzy/Hindi search, coupons, demo payment, and live map tracking.',
      meta: lang === 'hi' ? 'ग्राहक · मोबाइल व डेस्कटॉप' : 'Shopper · Mobile & Desktop',
      icon: <ShoppingBag className="w-5 h-5" />,
      img: '/src/assets/images/banner_morning_fresh_1798536728548.jpg',
      accent: 'bg-[#FACC15] text-[#0E0E0E]',
    },
    {
      view: 'store',
      title: tr.storeApp,
      subtitle:
        lang === 'hi'
          ? 'नया ऑर्डर अलार्म, शेल्फ के हिसाब से पैकिंग, रिप्लेसमेंट/रिफंड और लाइव स्टॉक प्रबंधन।'
          : 'Loud order alerts, shelf-sorted packing list, replacement/refund modal, and live stock updates.',
      meta: lang === 'hi' ? 'स्टोर स्टाफ़ · 2 हब' : 'Store Staff · 2 Local Hubs',
      icon: <StoreIcon className="w-5 h-5" />,
      img: '/src/assets/images/store_packing_shelves_1798536730030.jpg',
      accent: 'bg-[#0E0E0E] text-[#FACC15] dark:bg-white dark:text-[#0E0E0E]',
    },
    {
      view: 'rider',
      title: tr.riderApp,
      subtitle:
        lang === 'hi'
          ? 'ऑनलाइन/ऑफ़लाइन स्विच, 30s ऑफर, मैप रूट, राइड सिम्युलेटर, 4-अंक कोड व कैश पुष्टि।'
          : 'Online toggle, 30s delivery offers, map route, ride simulator, 4-digit code & COD cash check.',
      meta: lang === 'hi' ? 'राइडर · फ़ोन फ़र्स्ट' : 'Delivery Partner · Phone First',
      icon: <Bike className="w-5 h-5" />,
      img: '/src/assets/images/rider_express_hub_1798536729728.jpg',
      accent: 'bg-[#0E0E0E] text-white dark:bg-[#262626] dark:text-[#FACC15]',
    },
    {
      view: 'admin',
      title: tr.adminPanel,
      subtitle:
        lang === 'hi'
          ? 'लाइव डैशबोर्ड, चार्ट, ऑर्डर इतिहास, CSV इंपोर्ट/एक्सपोर्ट, कूपन, शुल्क और रिफंड मंजूरी।'
          : 'Live dashboard, charts, order audit trail, CSV import/export, coupons, fees & refund approvals.',
      meta: lang === 'hi' ? 'एडमिन · डेस्कटॉप कंसोल' : 'Admin · Desktop Console',
      icon: <ShieldCheck className="w-5 h-5" />,
      accent: 'bg-neutral-900 text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0E0E0E]',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] text-[#111111] dark:text-[#F8F6F1]">
      {/* Top Bar Contract: Brand — Nav Links — Primary Action */}
      <header className="sticky top-0 z-30 bg-[#FAF7F0]/92 dark:bg-[#0D0D0D]/92 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <button
            onClick={() => onNavigate('hub')}
            className="text-xl font-bold tracking-tight flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-[#FACC15] text-[#0E0E0E] flex items-center justify-center">
              <Zap className="w-4 h-4 fill-current" />
            </span>
            TezThela
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-neutral-600 dark:text-neutral-300">
            <button onClick={() => onNavigate('customer')} className="hover:text-[#0E0E0E] dark:hover:text-[#FACC15] whitespace-nowrap shrink-0 cursor-pointer">
              {tr.customerApp}
            </button>
            <button onClick={() => onNavigate('store')} className="hover:text-[#0E0E0E] dark:hover:text-[#FACC15] whitespace-nowrap shrink-0 cursor-pointer">
              {tr.storeApp}
            </button>
            <button onClick={() => onNavigate('rider')} className="hover:text-[#0E0E0E] dark:hover:text-[#FACC15] whitespace-nowrap shrink-0 cursor-pointer">
              {tr.riderApp}
            </button>
            <button onClick={() => onNavigate('admin')} className="hover:text-[#0E0E0E] dark:hover:text-[#FACC15] whitespace-nowrap shrink-0 cursor-pointer">
              {tr.adminPanel}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            <button
              onClick={() => onNavigate('customer')}
              className="px-4 py-2 rounded-xl bg-[#0E0E0E] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0E0E0E] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
            >
              {lang === 'hi' ? 'ऑर्डर शुरू करें' : 'Order Now'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-6 py-2">
            <div className="space-y-4">
              <div className="flex items-center gap-3 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                <span>{lang === 'hi' ? 'लोकल किराना हब' : 'Local Dark Stores'}</span>
                <span aria-hidden="true">·</span>
                <span>{lang === 'hi' ? '10 मिनट डिलीवरी' : '10-Minute Delivery'}</span>
                <span aria-hidden="true">·</span>
                <span>{lang === 'hi' ? 'लाइव सिंक' : 'Live Realtime Sync'}</span>
              </div>

              <h1 className="text-[clamp(2.25rem,4.5vw,3.6rem)] font-bold leading-[1.08] tracking-tight text-balance">
                {lang === 'hi'
                  ? 'चारों ऐप, एक ही लाइव प्लेटफ़ॉर्म पर।'
                  : 'Four connected apps for 10-minute local delivery.'}
              </h1>

              <p className="text-base text-neutral-600 dark:text-neutral-300 max-w-xl leading-relaxed">
                {lang === 'hi'
                  ? 'ग्राहक ऑर्डर करता है, स्टोर तुरंत शेल्फ से पैक करता है, राइडर मैप और 4-अंक कोड से डिलीवर करता है, और एडमिन पूरा कारोबार एक जगह से देखता है।'
                  : 'Customers shop live local stock, store staff pack by shelf location, riders deliver with a 4-digit verification code, and admins oversee every order and refund.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => onNavigate('customer')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0E0E0E] text-sm font-semibold cursor-pointer transition-colors"
              >
                {tr.customerApp}
                <ArrowRight className="w-4 h-4" />
              </button>

              {user ? (
                <button
                  onClick={onSignOut}
                  className="px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-medium cursor-pointer hover:bg-white dark:hover:bg-[#1A1A1A]"
                >
                  {user.displayName} · {tr.signOut}
                </button>
              ) : (
                <button
                  onClick={onSignIn}
                  className="px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#161616] text-sm font-medium cursor-pointer hover:border-[#FACC15]"
                >
                  {tr.signInGoogle}
                </button>
              )}

              <div className="flex items-center gap-2 ml-auto sm:ml-0">
                <button
                  onClick={onToggleLang}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#161616] text-xs font-semibold cursor-pointer"
                  aria-label="Toggle language"
                >
                  <Globe className="w-3.5 h-3.5" />
                  {lang === 'en' ? 'हिंदी' : 'English'}
                </button>
                <button
                  onClick={onToggleDark}
                  className="p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#161616] cursor-pointer"
                  aria-label="Toggle theme"
                >
                  {dark ? <Sun className="w-4 h-4 text-[#FACC15]" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-[#181818] min-h-[280px] lg:min-h-[380px]">
            <img
              src="/src/assets/images/hero_tezthela_groceries_1798536728444.jpg"
              alt="Fresh local groceries ready for 10-minute delivery"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-6">
              <div className="text-white space-y-1">
                <p className="text-xs font-medium text-[#FACC15]">
                  {lang === 'hi' ? 'डेमो भुगतान मोड सक्रिय' : 'Built-in Demo Payment Mode'}
                </p>
                <p className="text-lg font-semibold">
                  {lang === 'hi'
                    ? '2 स्टोर हब · 12 श्रेणियाँ · 60 किराना उत्पाद'
                    : '2 Local Hubs · 12 Categories · 60 Generic SKUs'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Apps Grid */}
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <h2 className="text-2xl font-bold tracking-tight">
              {lang === 'hi' ? 'ऐप चुनें' : 'Choose Workspace'}
            </h2>
            {user && (
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {lang === 'hi' ? 'भूमिका:' : 'Role:'}{' '}
                <strong className="text-neutral-900 dark:text-[#FACC15]">{user.role}</strong>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {apps.map((app) => (
              <button
                key={app.view}
                onClick={() => onNavigate(app.view)}
                className="group text-left bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden hover:border-[#EAB308] transition-all cursor-pointer flex flex-col"
              >
                {app.img ? (
                  <div className="h-44 w-full overflow-hidden bg-neutral-200 dark:bg-neutral-800">
                    <img
                      src={app.img}
                      alt={app.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : (
                  <div className="h-44 w-full bg-[#0E0E0E] dark:bg-[#1E1E1E] p-6 flex flex-col justify-between text-white">
                    <div className="flex items-center justify-between text-xs text-neutral-400">
                      <span>{lang === 'hi' ? 'ऑपरेशंस व रिपोर्ट' : 'Operations & Reports'}</span>
                      <ShieldCheck className="w-5 h-5 text-[#FACC15]" />
                    </div>
                    <div className="grid grid-cols-3 gap-4 tabular-nums">
                      <div>
                        <p className="text-2xl font-bold text-[#FACC15]">2</p>
                        <p className="text-[11px] text-neutral-400">{lang === 'hi' ? 'स्टोर हब' : 'Store Hubs'}</p>
                      </div>
                      <div>
                        <p className="text-2xl font-bold">60</p>
                        <p className="text-[11px] text-neutral-400">{lang === 'hi' ? 'उत्पाद' : 'Catalog SKUs'}</p>
                      </div>
                      <div>
                        <p className="text-2xl font-bold">3</p>
                        <p className="text-[11px] text-neutral-400">{lang === 'hi' ? 'कूपन' : 'Coupons'}</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">{app.meta}</p>
                    <h3 className="text-xl font-bold flex items-center justify-between gap-2">
                      <span>{app.title}</span>
                      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${app.accent}`}>
                        {app.icon}
                      </span>
                    </h3>
                    <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                      {app.subtitle}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E0E0E] dark:text-[#FACC15]">
                    {lang === 'hi' ? 'खोलें' : 'Open'}
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-200 dark:border-neutral-800 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500 dark:text-neutral-400">
          <p>© {new Date().getFullYear()} TezThela · {lang === 'hi' ? 'डेमो भुगतान — कोई असली पैसा नहीं कटता' : 'Demo payments only — no real money moves'}</p>
          <div className="flex items-center gap-5">
            <button onClick={() => onNavigate('policies', 'privacy')} className="hover:text-neutral-900 dark:hover:text-white cursor-pointer">
              {tr.privacy}
            </button>
            <button onClick={() => onNavigate('policies', 'terms')} className="hover:text-neutral-900 dark:hover:text-white cursor-pointer">
              {tr.terms}
            </button>
            <button onClick={() => onNavigate('policies', 'refund')} className="hover:text-neutral-900 dark:hover:text-white cursor-pointer">
              {tr.refundPolicy}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

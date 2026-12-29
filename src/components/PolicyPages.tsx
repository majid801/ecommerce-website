import React, { useState } from 'react';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { Language, PolicyTab } from '../types';
import { t } from '../lib/i18n';

interface PolicyPagesProps {
  lang: Language;
  initialTab?: PolicyTab;
  onBack: () => void;
}

export const PolicyPages: React.FC<PolicyPagesProps> = ({
  lang,
  initialTab = 'privacy',
  onBack,
}) => {
  const [tab, setTab] = useState<PolicyTab>(initialTab);
  const tr = t(lang);

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0D0D0D] text-[#111111] dark:text-[#F8F6F1]">
      <header className="sticky top-0 z-30 bg-[#FAF7F0]/90 dark:bg-[#0D0D0D]/90 backdrop-blur border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium hover:text-[#CA8A04] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            {tr.openHub}
          </button>
          <span className="text-sm font-semibold">{tr.policies}</span>
          <div className="w-16" />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-100/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p>
            {lang === 'hi'
              ? 'महत्वपूर्ण: वास्तविक ग्राहकों को सेवा देने से पहले इन नीति पृष्ठों में अपने व्यापार का विवरण भरें और किसी योग्य वकील/पेशेवर से जाँच करवाएँ।'
              : 'Important: Fill in your business placeholders below and have a qualified legal professional review these policy pages before serving real customers.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-xl w-fit">
          {(['privacy', 'terms', 'refund'] as PolicyTab[]).map((p) => (
            <button
              key={p}
              onClick={() => setTab(p)}
              className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                tab === p
                  ? 'bg-[#0E0E0E] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0E0E0E]'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {p === 'privacy' ? tr.privacy : p === 'terms' ? tr.terms : tr.refundPolicy}
            </button>
          ))}
        </div>

        <article className="bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 space-y-5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          {tab === 'privacy' && (
            <>
              <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">
                {tr.privacy}
              </h1>
              <p>
                Operated by <strong>[YOUR BUSINESS LEGAL NAME]</strong>, located at{' '}
                <strong>[REGISTERED STREET ADDRESS, CITY, PIN CODE]</strong>. Contact:{' '}
                <strong>[SUPPORT EMAIL]</strong> · <strong>[SUPPORT PHONE]</strong>.
              </p>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                Information We Collect
              </h2>
              <p>
                We collect your Google account email, name, delivery phone number, saved delivery
                addresses (including map coordinates), order history, and wallet ledger strictly to
                fulfil your grocery deliveries and provide customer support.
              </p>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                Data Protection & Payments
              </h2>
              <p>
                Online payment in this starter app is a built-in demo. No real card numbers or bank
                credentials are collected or stored. When moving to production, integrate a licensed
                payment gateway and update this notice accordingly.
              </p>
            </>
          )}

          {tab === 'terms' && (
            <>
              <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">
                {tr.terms}
              </h1>
              <p>
                Effective Date: <strong>[DD MONTH YYYY]</strong> · Operator:{' '}
                <strong>[YOUR BUSINESS LEGAL NAME]</strong>.
              </p>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                Orders & Availability
              </h2>
              <p>
                All orders are subject to real-time local store stock. Delivery time estimates (~10
                minutes) are approximate and may vary due to traffic, weather, or peak demand.
              </p>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                Delivery Verification Code
              </h2>
              <p>
                Each order generates a 4-digit delivery code. Riders complete delivery only after
                confirming this code with the recipient and confirming cash collected on COD orders.
              </p>
            </>
          )}

          {tab === 'refund' && (
            <>
              <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">
                {tr.refundPolicy}
              </h1>
              <p>
                Support Contact: <strong>[GRIEVANCE OFFICER NAME]</strong> ·{' '}
                <strong>[SUPPORT EMAIL]</strong> · Response time: <strong>[24–48 HOURS]</strong>.
              </p>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                Cancellations Before Store Acceptance
              </h2>
              <p>
                Customers may cancel an order directly from My Orders before the local store accepts
                it. Refunds for prepaid or unavailable items are credited to the TezThela Wallet or
                original payment source upon verification.
              </p>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                Missing or Damaged Items
              </h2>
              <p>
                Report missing, damaged, or wrong items via the Help button on any delivered order.
                Once reviewed and approved by the Admin team, the refund amount is credited directly
                to your TezThela Wallet.
              </p>
            </>
          )}
        </article>
      </main>
    </div>
  );
};

import React from 'react';

interface ProductSvgProps {
  type: string;
  className?: string;
}

export const ProductSvg: React.FC<ProductSvgProps> = ({ type, className = 'w-16 h-16' }) => {
  switch (type) {
    case 'tomato':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <circle cx="40" cy="44" r="24" fill="#EF4444" />
          <ellipse cx="32" cy="36" rx="6" ry="10" fill="#F87171" opacity="0.6" transform="rotate(-20 32 36)" />
          <path d="M40 21c-4-7-10-6-12-2 5 2 8 3 12 6 4-3 7-4 12-6-2-4-8-5-12 2z" fill="#16A34A" />
          <rect x="38" y="12" width="4" height="10" rx="2" fill="#15803D" />
        </svg>
      );
    case 'potato':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <ellipse cx="40" cy="43" rx="25" ry="19" fill="#C29B61" transform="rotate(-12 40 43)" />
          <ellipse cx="35" cy="36" rx="14" ry="8" fill="#D4B27D" opacity="0.55" transform="rotate(-12 35 36)" />
          <circle cx="29" cy="45" r="2" fill="#8D6E3E" />
          <circle cx="48" cy="39" r="1.8" fill="#8D6E3E" />
          <circle cx="43" cy="51" r="2.2" fill="#8D6E3E" />
        </svg>
      );
    case 'onion':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M40 16c-5 10-22 18-22 33a22 22 0 0044 0c0-15-17-23-22-33z" fill="#9333EA" />
          <path d="M40 24c-3 8-13 15-13 26a13 13 0 0026 0c0-11-10-18-13-26z" fill="#C084FC" opacity="0.45" />
          <path d="M36 68l4 4 4-4" stroke="#7E22CE" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'greens':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M40 62c0-20-18-28-20-40 12 0 22 10 20 40z" fill="#16A34A" />
          <path d="M40 62c0-22 18-30 22-42-14 2-24 12-22 42z" fill="#22C55E" />
          <path d="M40 66V26" stroke="#14532D" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'banana':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M18 52c14 14 40 6 44-22-4-2-7-1-9 2-3 18-19 25-33 14-3-2-5 3-2 6z" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
          <path d="M22 44c12 10 31 4 36-18-3-1-6 0-7 2-3 15-16 19-28 11-2-1-4 3-1 5z" fill="#FDE047" />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M40 26c-12-7-24 4-22 20 2 14 10 22 17 20 3-1 7-1 10 0 7 2 15-6 17-20 2-16-10-27-22-20z" fill="#DC2626" />
          <ellipse cx="30" cy="39" rx="4" ry="8" fill="#FCA5A5" opacity="0.55" transform="rotate(-15 30 39)" />
          <path d="M40 24c1-6 5-9 9-10" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
          <path d="M42 20c5-7 13-6 15-2-4 5-11 6-15 2z" fill="#22C55E" />
        </svg>
      );
    case 'mango':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M52 20c-16-4-32 10-32 28 0 12 10 18 20 14 14-6 26-26 18-38-1-2-3-3-6-4z" fill="#F59E0B" />
          <ellipse cx="35" cy="40" rx="8" ry="12" fill="#FCD34D" opacity="0.6" transform="rotate(20 35 40)" />
          <path d="M50 18c2-4 6-6 9-6" stroke="#713F12" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'orange':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <circle cx="40" cy="42" r="23" fill="#F97316" />
          <circle cx="31" cy="34" r="5" fill="#FDBA74" opacity="0.6" />
          <path d="M40 19c3-5 10-6 13-3-3 4-8 6-13 3z" fill="#16A34A" />
        </svg>
      );
    case 'milk':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M29 14h22v10l8 12v30a4 4 0 01-4 4H25a4 4 0 01-4-4V36l8-12V14z" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2.5" />
          <rect x="27" y="10" width="26" height="6" rx="2" fill="#2563EB" />
          <rect x="22" y="42" width="36" height="14" fill="#3B82F6" opacity="0.18" />
          <circle cx="40" cy="49" r="5" fill="#2563EB" />
        </svg>
      );
    case 'curd':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M20 32h40l-5 32a4 4 0 01-4 3H29a4 4 0 01-4-3l-5-32z" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="2.5" />
          <ellipse cx="40" cy="30" rx="22" ry="7" fill="#0EA5E9" />
          <ellipse cx="40" cy="29" rx="16" ry="4" fill="#E0F2FE" />
        </svg>
      );
    case 'paneer':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <polygon points="40,18 64,30 40,42 16,30" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="2" />
          <polygon points="16,30 40,42 40,62 16,50" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2" />
          <polygon points="64,30 40,42 40,62 64,50" fill="#FDE68A" stroke="#F59E0B" strokeWidth="2" />
        </svg>
      );
    case 'butter':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="14" y="46" width="52" height="12" rx="4" fill="#E2E8F0" />
          <rect x="20" y="28" width="40" height="22" rx="4" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
          <rect x="26" y="33" width="22" height="4" rx="2" fill="#FEF08A" />
        </svg>
      );
    case 'eggs':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <ellipse cx="29" cy="46" rx="13" ry="17" fill="#D97706" />
          <ellipse cx="50" cy="44" rx="13" ry="18" fill="#F59E0B" />
          <ellipse cx="40" cy="49" rx="13" ry="16" fill="#FBBF24" />
        </svg>
      );
    case 'bread':
    case 'bun':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M18 36a14 14 0 0122-12 14 14 0 0122 12v22a6 6 0 01-6 6H24a6 6 0 01-6-6V36z" fill="#D97706" />
          <path d="M24 38a9 9 0 0116-7 9 9 0 0116 7v19a3 3 0 01-3 3H27a3 3 0 01-3-3V38z" fill="#FDE68A" />
        </svg>
      );
    case 'atta':
    case 'rice':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="20" y="18" width="40" height="48" rx="6" fill={type === 'rice' ? '#F8FAFC' : '#FDE68A'} stroke={type === 'rice' ? '#64748B' : '#B45309'} strokeWidth="2.5" />
          <path d="M20 34h40" stroke={type === 'rice' ? '#94A3B8' : '#D97706'} strokeWidth="2" />
          <circle cx="40" cy="49" r="9" fill={type === 'rice' ? '#10B981' : '#B45309'} opacity="0.85" />
          <path d="M36 49l4-4 4 4-4 4-4-4z" fill="#FFFFFF" />
        </svg>
      );
    case 'dal':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M14 40h52c0 16-11 26-26 26S14 56 14 40z" fill="#78350F" />
          <ellipse cx="40" cy="40" rx="26" ry="8" fill="#F59E0B" />
          <circle cx="32" cy="39" r="2.5" fill="#FEF3C7" />
          <circle cx="42" cy="37" r="2.5" fill="#FEF3C7" />
          <circle cx="49" cy="41" r="2.5" fill="#FEF3C7" />
        </svg>
      );
    case 'oil':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="33" y="12" width="14" height="8" rx="2" fill="#DC2626" />
          <path d="M26 26h28l4 10v28a4 4 0 01-4 4H26a4 4 0 01-4-4V36l4-10z" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" />
          <circle cx="40" cy="48" r="8" fill="#FEF08A" />
        </svg>
      );
    case 'spice':
    case 'salt':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="26" y="14" width="28" height="8" rx="2" fill="#334155" />
          <rect x="22" y="22" width="36" height="44" rx="8" fill={type === 'salt' ? '#E0F2FE' : '#F59E0B'} stroke="#1E293B" strokeWidth="2" />
          <rect x="28" y="34" width="24" height="18" rx="3" fill="#FFFFFF" opacity="0.85" />
        </svg>
      );
    case 'tea':
    case 'coffee':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <path d="M18 32h34v22a14 14 0 01-14 14H32a14 14 0 01-14-14V32z" fill={type === 'coffee' ? '#78350F' : '#15803D'} />
          <path d="M52 37h6a7 7 0 010 14h-6" stroke={type === 'coffee' ? '#78350F' : '#15803D'} strokeWidth="5" strokeLinecap="round" />
          <path d="M28 24c0-4 4-4 4-8M40 24c0-4 4-4 4-8" stroke="#9CA3AF" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'sugar':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="20" y="20" width="40" height="46" rx="6" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="2.5" />
          <rect x="30" y="36" width="9" height="9" rx="1.5" fill="#E2E8F0" />
          <rect x="41" y="42" width="9" height="9" rx="1.5" fill="#CBD5E1" />
        </svg>
      );
    case 'juice':
    case 'soda':
    case 'water':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="33" y="10" width="14" height="7" rx="2" fill={type === 'juice' ? '#EA580C' : type === 'soda' ? '#16A34A' : '#0284C7'} />
          <path d="M26 24h28v38a6 6 0 01-6 6H32a6 6 0 01-6-6V24z" fill={type === 'juice' ? '#FB923C' : type === 'soda' ? '#4ADE80' : '#38BDF8'} />
          <rect x="26" y="38" width="28" height="14" fill="#FFFFFF" opacity="0.55" />
        </svg>
      );
    case 'chips':
    case 'noodles':
    case 'oats':
    case 'biscuit':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="18" y="16" width="44" height="48" rx="8" fill={type === 'chips' ? '#EF4444' : type === 'noodles' ? '#F59E0B' : '#10B981'} />
          <circle cx="40" cy="40" r="14" fill="#FEF08A" />
          <path d="M32 40c4-4 12-4 16 0" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'chocolate':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="20" y="14" width="40" height="52" rx="5" fill="#451A03" />
          <rect x="26" y="20" width="12" height="12" rx="2" fill="#78350F" />
          <rect x="42" y="20" width="12" height="12" rx="2" fill="#78350F" />
          <rect x="26" y="36" width="12" height="12" rx="2" fill="#78350F" />
          <rect x="42" y="36" width="12" height="12" rx="2" fill="#78350F" />
        </svg>
      );
    case 'icecream':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <polygon points="28,42 52,42 40,68" fill="#D97706" />
          <circle cx="34" cy="34" r="11" fill="#FDE68A" />
          <circle cx="46" cy="34" r="11" fill="#FBCFE8" />
          <circle cx="40" cy="24" r="11" fill="#FFFFFF" />
        </svg>
      );
    case 'nuts':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <ellipse cx="32" cy="44" rx="11" ry="16" fill="#92400E" transform="rotate(-25 32 44)" />
          <ellipse cx="48" cy="42" rx="10" ry="15" fill="#B45309" transform="rotate(20 48 42)" />
        </svg>
      );
    case 'soap':
    case 'shampoo':
    case 'toothpaste':
    case 'detergent':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="20" y="24" width="40" height="36" rx="10" fill={type === 'soap' ? '#22C55E' : type === 'detergent' ? '#2563EB' : '#06B6D4'} />
          <circle cx="32" cy="20" r="5" fill="#BAE6FD" />
          <circle cx="48" cy="18" r="7" fill="#E0F2FE" />
          <rect x="28" y="36" width="24" height="12" rx="4" fill="#FFFFFF" opacity="0.65" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none">
          <rect x="18" y="22" width="44" height="40" rx="8" fill="#FACC15" />
          <path d="M28 22a12 12 0 0124 0" stroke="#111111" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
  }
};

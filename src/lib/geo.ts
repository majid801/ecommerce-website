import { CartItem, Coupon, FeeSettings, Product, Store } from '../types';

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function estimateDeliveryMinutes(distanceKm: number): number {
  if (distanceKm <= 1.2) return 8;
  if (distanceKm <= 2.2) return 10;
  if (distanceKm <= 3.5) return 13;
  return 16;
}

export function findNearestStore(
  lat: number,
  lng: number,
  stores: Store[]
): { store: Store; distanceKm: number; inZone: boolean; etaMinutes: number } | null {
  const active = stores.filter((s) => s.active);
  if (active.length === 0) return null;
  let best = active[0];
  let bestDist = haversineKm(lat, lng, best.lat, best.lng);
  for (let i = 1; i < active.length; i++) {
    const d = haversineKm(lat, lng, active[i].lat, active[i].lng);
    if (d < bestDist) {
      best = active[i];
      bestDist = d;
    }
  }
  const dist = Number(bestDist.toFixed(2));
  return {
    store: best,
    distanceKm: dist,
    inZone: dist <= best.radiusKm,
    etaMinutes: estimateDeliveryMinutes(dist),
  };
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = Math.min(prev, dp[j], dp[j - 1]) + 1;
      }
      prev = temp;
    }
  }
  return dp[n];
}

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/(.)\1+/g, '$1')
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
    .trim();
}

export function matchesProductQuery(product: Product, query: string): boolean {
  const qRaw = query.trim().toLowerCase();
  if (!qRaw) return true;
  if (
    product.name.toLowerCase().includes(qRaw) ||
    product.nameHi.toLowerCase().includes(qRaw) ||
    product.shelfLocation.toLowerCase().includes(qRaw) ||
    product.svgType.toLowerCase().includes(qRaw)
  ) {
    return true;
  }

  const qNorm = normalizeText(qRaw);
  const nameNorm = normalizeText(product.name);
  if (nameNorm.includes(qNorm)) return true;

  const qTokens = qRaw.split(/\s+/).filter(Boolean);
  const wordCandidates = [
    ...product.name.toLowerCase().split(/\s+/),
    ...nameNorm.split(/\s+/),
    ...product.nameHi.split(/\s+/),
  ].filter((w) => w.length >= 2);

  return qTokens.every((token) => {
    const tNorm = normalizeText(token);
    const maxDist = token.length <= 4 ? 1 : token.length <= 7 ? 2 : 3;
    return wordCandidates.some((word) => {
      if (word.includes(token) || word.includes(tNorm)) return true;
      return (
        levenshtein(token, word) <= maxDist ||
        levenshtein(tNorm, word) <= maxDist
      );
    });
  });
}

export interface BillSummary {
  itemTotal: number;
  mrpTotal: number;
  productDiscount: number;
  deliveryFee: number;
  handlingFee: number;
  smallCartFee: number;
  couponDiscount: number;
  riderTip: number;
  total: number;
  totalSavings: number;
  amountForFreeDelivery: number;
}

export function calculateCouponDiscount(subtotal: number, coupon: Coupon | null): number {
  if (!coupon || !coupon.active) return 0;
  if (subtotal < coupon.minOrder) return 0;
  const raw = coupon.type === 'flat' ? coupon.value : (subtotal * coupon.value) / 100;
  return Math.min(Math.round(raw), coupon.maxDiscount || Math.round(raw), subtotal);
}

export function calculateBill(
  items: CartItem[],
  fees: FeeSettings,
  coupon: Coupon | null,
  riderTip = 0
): BillSummary {
  const itemTotal = items.reduce((sum, ci) => sum + ci.product.price * ci.qty, 0);
  const mrpTotal = items.reduce((sum, ci) => sum + ci.product.mrp * ci.qty, 0);
  const productDiscount = Math.max(0, mrpTotal - itemTotal);
  const deliveryFee = itemTotal === 0 || itemTotal >= fees.freeDeliveryAbove ? 0 : fees.deliveryFee;
  const handlingFee = itemTotal === 0 ? 0 : fees.handlingFee;
  const smallCartFee =
    itemTotal > 0 && itemTotal < fees.smallCartThreshold ? fees.smallCartFee : 0;
  const couponDiscount = itemTotal === 0 ? 0 : calculateCouponDiscount(itemTotal, coupon);
  const tip = Math.max(0, riderTip);
  const total = Math.max(
    0,
    itemTotal + deliveryFee + handlingFee + smallCartFee - couponDiscount + tip
  );
  const deliverySavings =
    itemTotal >= fees.freeDeliveryAbove && itemTotal > 0 ? fees.deliveryFee : 0;
  const totalSavings = productDiscount + couponDiscount + deliverySavings;
  const amountForFreeDelivery = Math.max(0, fees.freeDeliveryAbove - itemTotal);

  return {
    itemTotal,
    mrpTotal,
    productDiscount,
    deliveryFee,
    handlingFee,
    smallCartFee,
    couponDiscount,
    riderTip: tip,
    total,
    totalSavings,
    amountForFreeDelivery,
  };
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 120);
}

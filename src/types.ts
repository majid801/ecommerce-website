export type UserRole = 'customer' | 'store_staff' | 'rider' | 'admin';
export type Language = 'en' | 'hi';
export type AppView = 'hub' | 'customer' | 'store' | 'rider' | 'admin' | 'policies';
export type PolicyTab = 'privacy' | 'terms' | 'refund';

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'packing'
  | 'ready'
  | 'picked_up'
  | 'delivered'
  | 'cancelled'
  | 'rejected';

export type PaymentMethod = 'cod' | 'wallet' | 'demo_online';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  role: UserRole;
  assignedStoreId?: string;
  walletBalance: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoleAssignment {
  email: string;
  role: UserRole;
  storeId?: string;
  updatedAt: string;
}

export interface Store {
  id: string;
  name: string;
  nameHi: string;
  area: string;
  areaHi: string;
  address: string;
  lat: number;
  lng: number;
  radiusKm: number;
  openTime: string;
  closeTime: string;
  active: boolean;
  avgPackMinutes?: number;
}

export interface Category {
  id: string;
  name: string;
  nameHi: string;
  sortOrder: number;
  color: string;
  svgType: string;
}

export interface Product {
  id: string;
  name: string;
  nameHi: string;
  categoryId: string;
  packSize: string;
  mrp: number;
  price: number;
  shelfLocation: string;
  svgType: string;
  active: boolean;
  bestSeller?: boolean;
  stockByStore: Record<string, number>;
  updatedAt?: string;
}

export interface Banner {
  id: string;
  title: string;
  titleHi: string;
  subtitle: string;
  subtitleHi: string;
  couponCode?: string;
  active: boolean;
}

export interface Coupon {
  code: string;
  description: string;
  descriptionHi: string;
  type: 'flat' | 'percent';
  value: number;
  minOrder: number;
  maxDiscount: number;
  singleUsePerUser?: boolean;
  active: boolean;
  expiresAt?: string;
}

export interface FeeSettings {
  deliveryFee: number;
  freeDeliveryAbove: number;
  handlingFee: number;
  smallCartFee: number;
  smallCartThreshold: number;
  riderBasePay: number;
  riderPerKmPay: number;
}

export interface SavedAddress {
  id: string;
  ownerId: string;
  label: string;
  name: string;
  phone: string;
  line1: string;
  note?: string;
  lat: number;
  lng: number;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  nameHi: string;
  packSize: string;
  mrp: number;
  price: number;
  qty: number;
  requestedQty?: number;
  shelfLocation: string;
  svgType: string;
  categoryId: string;
  packed?: boolean;
  unavailable?: boolean;
  replacedWith?: string;
}

export interface OrderAddressSnapshot {
  label: string;
  name: string;
  phone: string;
  line1: string;
  note?: string;
  lat: number;
  lng: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  storeId: string;
  storeName?: string;
  storeLat?: number;
  storeLng?: number;
  address?: OrderAddressSnapshot;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  handlingFee: number;
  smallCartFee: number;
  couponCode?: string;
  couponDiscount: number;
  riderTip: number;
  total: number;
  savings: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  demoPaymentRef?: string;
  deliveryCode: string;
  riderId?: string;
  riderName?: string;
  riderPhone?: string;
  riderLat?: number;
  riderLng?: number;
  riderHeading?: number;
  cashCollected?: boolean;
  etaMinutes?: number;
  distanceKm?: number;
  riderEarning?: number;
  rejectReason?: string;
  rating?: number;
  ratingComment?: string;
  packingStartedAt?: string;
  packedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderHistoryEntry {
  id: string;
  status: string;
  actorId: string;
  actorRole: string;
  actorName?: string;
  note?: string;
  createdAt: string;
}

export interface RiderProfile {
  userId: string;
  name: string;
  phone?: string;
  online: boolean;
  lat: number;
  lng: number;
  currentOrderId?: string;
  todayEarnings: number;
  weekEarnings: number;
  cashToHandOver: number;
  completedToday?: number;
  updatedAt: string;
}

export interface HelpRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName?: string;
  issueType: 'missing' | 'damaged' | 'wrong' | 'other';
  itemName?: string;
  requestedAmount: number;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface AreaRequest {
  id: string;
  userId: string;
  areaText: string;
  phone?: string;
  lat: number;
  lng: number;
  createdAt: string;
}

export interface WalletTx {
  id: string;
  ownerId: string;
  amount: number;
  type: 'credit' | 'debit';
  reason: string;
  orderId?: string;
  createdAt: string;
}

export interface CartItem {
  product: Product;
  qty: number;
}

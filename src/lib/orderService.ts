import {
  collection,
  doc,
  getDoc,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Banner,
  CartItem,
  Coupon,
  FeeSettings,
  HelpRequest,
  Order,
  OrderAddressSnapshot,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  RiderProfile,
  Store,
  UserProfile,
} from '../types';
import { BOOTSTRAPPED_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';
import { calculateBill, emailToKey, haversineKm } from './geo';
import {
  DEFAULT_FEES,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_STORES,
} from './seedData';

function generateDeliveryCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function generateOrderNumber(): string {
  const num = Math.floor(10000 + Math.random() * 89999);
  return `TZ-${num}`;
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string
): Promise<UserProfile> {
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    const now = new Date().toISOString();
    const isAdminEmail = email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      if (isAdminEmail && data.role !== 'admin') {
        await updateDoc(userRef, { role: 'admin', updatedAt: now });
        return { ...data, role: 'admin', updatedAt: now };
      }
      return data;
    }

    const newProfile: UserProfile = {
      uid,
      email,
      displayName: displayName || email.split('@')[0] || 'Customer',
      role: isAdminEmail ? 'admin' : 'customer',
      walletBalance: isAdminEmail ? 500 : 250,
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(userRef, newProfile);
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function recordDemoPayment(
  userId: string,
  method: 'upi' | 'card' | 'netbanking',
  amount: number,
  outcome: 'success' | 'failed'
): Promise<{ ref: string; status: 'success' | 'failed' }> {
  const paymentId = `pay_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const ref = `DEMO-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  const path = `demoPayments/${paymentId}`;
  try {
    await setDoc(doc(db, 'demoPayments', paymentId), {
      userId,
      method,
      amount,
      status: outcome,
      ref,
      createdAt: new Date().toISOString(),
    });
    return { ref, status: outcome };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedInitialData(): Promise<void> {
  const batch = writeBatch(db);
  SEED_STORES.forEach((store) => {
    batch.set(doc(db, 'stores', store.id), store);
  });
  SEED_CATEGORIES.forEach((cat) => {
    batch.set(doc(db, 'categories', cat.id), cat);
  });
  SEED_PRODUCTS.forEach((prod) => {
    batch.set(doc(db, 'products', prod.id), prod);
  });
  SEED_COUPONS.forEach((c) => {
    batch.set(doc(db, 'coupons', c.code), c);
  });
  SEED_BANNERS.forEach((b) => {
    batch.set(doc(db, 'banners', b.id), b);
  });
  batch.set(doc(db, 'settings', 'fees'), DEFAULT_FEES);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_initial_data');
  }
}

export interface PlaceOrderInput {
  user: UserProfile;
  store: Store;
  cart: CartItem[];
  address: OrderAddressSnapshot;
  fees: FeeSettings;
  coupon: Coupon | null;
  riderTip: number;
  paymentMethod: PaymentMethod;
  demoPaymentRef?: string;
}

export async function placeOrderAtomic(input: PlaceOrderInput): Promise<Order> {
  const { user, store, cart, address, fees, coupon, riderTip, paymentMethod, demoPaymentRef } =
    input;

  if (cart.length === 0) throw new Error('Cart is empty.');
  const distKm = haversineKm(address.lat, address.lng, store.lat, store.lng);
  if (distKm > store.radiusKm) {
    throw new Error('Selected address is outside the delivery zone.');
  }
  if (paymentMethod === 'demo_online' && !demoPaymentRef) {
    throw new Error('Complete demo online payment before placing this order.');
  }

  const orderId = `ord_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const orderRef = doc(db, 'orders', orderId);
  const now = new Date().toISOString();
  const bill = calculateBill(cart, fees, coupon, riderTip);

  try {
    const createdOrder = await runTransaction(db, async (tx) => {
      // 1. Read user doc if wallet payment
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await tx.get(userRef);
      const liveWallet = userSnap.exists() ? Number(userSnap.data().walletBalance || 0) : 0;

      if (paymentMethod === 'wallet' && liveWallet < bill.total) {
        throw new Error(`Insufficient wallet balance (₹${liveWallet}).`);
      }

      // 2. Check single-use coupon redemption atomically
      const redemptionId = coupon ? `${user.uid}_${coupon.code}` : '';
      const redemptionRef = coupon ? doc(db, 'couponRedemptions', redemptionId) : null;
      if (coupon && coupon.singleUsePerUser && redemptionRef) {
        const redSnap = await tx.get(redemptionRef);
        if (redSnap.exists()) {
          throw new Error(`Coupon ${coupon.code} has already been used on this account.`);
        }
      }

      // 3. Read & verify every product stock atomically
      const prodSnaps = await Promise.all(
        cart.map((ci) => tx.get(doc(db, 'products', ci.product.id)))
      );

      const orderItems: OrderItem[] = [];
      const stockUpdates: { id: string; nextStockMap: Record<string, number> }[] = [];

      for (let i = 0; i < cart.length; i++) {
        const ci = cart[i];
        const snap = prodSnaps[i];
        if (!snap.exists()) {
          throw new Error(`${ci.product.name} is currently unavailable in the live store catalog.`);
        }
        const liveProd = snap.data() as Product;
        const stockMap = { ...(liveProd.stockByStore || {}) };
        const available = Number(stockMap[store.id] ?? 0);
        if (available < ci.qty) {
          throw new Error(
            `Only ${available} of ${ci.qty} left for ${liveProd.name}. Please update your cart.`
          );
        }
        stockMap[store.id] = available - ci.qty;
        stockUpdates.push({ id: liveProd.id, nextStockMap: stockMap });
        orderItems.push({
          productId: liveProd.id,
          name: liveProd.name,
          nameHi: liveProd.nameHi,
          packSize: liveProd.packSize,
          mrp: liveProd.mrp,
          price: liveProd.price,
          qty: ci.qty,
          requestedQty: ci.qty,
          shelfLocation: liveProd.shelfLocation,
          svgType: liveProd.svgType,
          categoryId: liveProd.categoryId,
          packed: false,
          unavailable: false,
        });
      }

      // 4. Write stock decrements
      for (const upd of stockUpdates) {
        tx.update(doc(db, 'products', upd.id), {
          stockByStore: upd.nextStockMap,
          updatedAt: now,
        });
      }

      // 5. Deduct wallet if wallet payment
      if (paymentMethod === 'wallet') {
        tx.update(userRef, {
          walletBalance: Math.max(0, liveWallet - bill.total),
          updatedAt: now,
        });
        const txId = `wtx_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        tx.set(doc(db, 'users', user.uid, 'walletTransactions', txId), {
          ownerId: user.uid,
          amount: bill.total,
          type: 'debit',
          reason: `Paid for order`,
          orderId,
          createdAt: now,
        });
      }

      // 6. Mark coupon redemption
      if (coupon && redemptionRef) {
        tx.set(redemptionRef, {
          userId: user.uid,
          couponCode: coupon.code,
          orderId,
          createdAt: now,
        });
      }

      const riderEarning = Math.round(fees.riderBasePay + distKm * fees.riderPerKmPay + riderTip);
      const orderPayload: Omit<Order, 'id'> = {
        orderNumber: generateOrderNumber(),
        customerId: user.uid,
        customerName: address.name || user.displayName,
        customerPhone: address.phone || '',
        storeId: store.id,
        storeName: store.name,
        storeLat: store.lat,
        storeLng: store.lng,
        address,
        status: 'placed',
        items: orderItems,
        subtotal: bill.itemTotal,
        deliveryFee: bill.deliveryFee,
        handlingFee: bill.handlingFee,
        smallCartFee: bill.smallCartFee,
        couponCode: coupon?.code || '',
        couponDiscount: bill.couponDiscount,
        riderTip,
        total: bill.total,
        savings: bill.totalSavings,
        paymentMethod,
        paymentStatus:
          paymentMethod === 'wallet' || paymentMethod === 'demo_online' ? 'paid' : 'pending',
        demoPaymentRef: demoPaymentRef || '',
        deliveryCode: generateDeliveryCode(),
        riderId: '',
        riderName: '',
        riderPhone: '',
        riderLat: store.lat,
        riderLng: store.lng,
        cashCollected: false,
        etaMinutes: Math.max(8, Math.round(distKm * 3.5 + 5)),
        distanceKm: Number(distKm.toFixed(2)),
        riderEarning,
        createdAt: now,
        updatedAt: now,
      };

      tx.set(orderRef, orderPayload);
      tx.set(doc(db, 'orders', orderId, 'history', `h_${Date.now()}`), {
        status: 'placed',
        actorId: user.uid,
        actorRole: user.role,
        actorName: user.displayName,
        note: `Order placed via ${paymentMethod.replace('_', ' ')}`,
        createdAt: now,
      });

      return { id: orderId, ...orderPayload };
    });

    return createdOrder;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('left for') || error.message.includes('already been used') || error.message.includes('Insufficient wallet') || error.message.includes('outside the delivery'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function addOrderHistory(
  orderId: string,
  status: string,
  actor: UserProfile,
  note: string
): Promise<void> {
  const histId = `h_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  try {
    await setDoc(doc(db, 'orders', orderId, 'history', histId), {
      status,
      actorId: actor.uid,
      actorRole: actor.role,
      actorName: actor.displayName,
      note,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}/history/${histId}`);
  }
}

export async function cancelOrderByCustomer(order: Order, user: UserProfile): Promise<void> {
  if (order.status !== 'placed') {
    throw new Error('Order can only be cancelled before the store accepts it.');
  }
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'cancelled',
      paymentStatus: order.paymentStatus === 'paid' ? 'refunded' : 'pending',
      updatedAt: now,
    });
    await addOrderHistory(order.id, 'cancelled', user, 'Cancelled by customer before store accept');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function storeUpdateOrderStatus(
  orderId: string,
  status: OrderStatus,
  actor: UserProfile,
  extra: Record<string, unknown> = {},
  note?: string
): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      ...extra,
      updatedAt: now,
    });
    await addOrderHistory(orderId, status, actor, note || `Status changed to ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function storeRefundAndRemoveItem(
  order: Order,
  itemIndex: number,
  actor: UserProfile,
  replacementProduct?: Product
): Promise<void> {
  const now = new Date().toISOString();
  const nextItems = [...order.items];
  const target = { ...nextItems[itemIndex] };

  try {
    if (replacementProduct) {
      target.replacedWith = replacementProduct.name;
      target.name = replacementProduct.name;
      target.nameHi = replacementProduct.nameHi;
      target.productId = replacementProduct.id;
      target.packSize = replacementProduct.packSize;
      target.svgType = replacementProduct.svgType;
      target.shelfLocation = replacementProduct.shelfLocation;
      target.packed = true;
      nextItems[itemIndex] = target;
      await updateDoc(doc(db, 'orders', order.id), {
        items: nextItems,
        updatedAt: now,
      });
      await addOrderHistory(
        order.id,
        order.status,
        actor,
        `Replaced unavailable item with ${replacementProduct.name}`
      );
      return;
    }

    const refundAmt = target.price * target.qty;
    target.unavailable = true;
    target.qty = 0;
    nextItems[itemIndex] = target;

    const nextSubtotal = Math.max(0, order.subtotal - refundAmt);
    const nextTotal = Math.max(0, order.total - refundAmt);

    await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'users', order.customerId);
      const custSnap = await tx.get(custRef);
      tx.update(doc(db, 'orders', order.id), {
        items: nextItems,
        subtotal: nextSubtotal,
        total: nextTotal,
        updatedAt: now,
      });
      if (custSnap.exists() && refundAmt > 0) {
        const currentBal = Number(custSnap.data().walletBalance || 0);
        tx.update(custRef, { walletBalance: currentBal + refundAmt, updatedAt: now });
        const txId = `wtx_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        tx.set(doc(db, 'users', order.customerId, 'walletTransactions', txId), {
          ownerId: order.customerId,
          amount: refundAmt,
          type: 'credit',
          reason: `Refund for unavailable ${target.name} (${order.orderNumber})`,
          orderId: order.id,
          createdAt: now,
        });
      }
    });

    await addOrderHistory(
      order.id,
      order.status,
      actor,
      `Removed unavailable ${target.name} & refunded ₹${refundAmt} to wallet`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}

export async function assignRiderToOrder(
  order: Order,
  rider: RiderProfile,
  actor: UserProfile
): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      riderId: rider.userId,
      riderName: rider.name,
      riderPhone: rider.phone || '',
      riderLat: rider.lat,
      riderLng: rider.lng,
      updatedAt: now,
    });
    await updateDoc(doc(db, 'riders', rider.userId), {
      currentOrderId: order.id,
      updatedAt: now,
    });
    await addOrderHistory(order.id, order.status, actor, `Assigned rider ${rider.name}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}

export async function riderPickupOrder(
  order: Order,
  enteredOrderNum: string,
  actor: UserProfile
): Promise<void> {
  if (enteredOrderNum.trim().toUpperCase() !== order.orderNumber.toUpperCase()) {
    throw new Error(`Order number does not match ${order.orderNumber}`);
  }
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'picked_up',
      riderId: actor.uid,
      riderName: actor.displayName,
      updatedAt: now,
    });
    await addOrderHistory(order.id, 'picked_up', actor, `Picked up order ${order.orderNumber}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function riderDeliverOrder(
  order: Order,
  enteredCode: string,
  cashConfirmed: boolean,
  actor: UserProfile,
  riderProfile: RiderProfile
): Promise<void> {
  if (enteredCode.trim() !== order.deliveryCode) {
    throw new Error('Wrong 4-digit delivery code. Ask the customer and try again.');
  }
  if (order.paymentMethod === 'cod' && !cashConfirmed) {
    throw new Error('Please confirm cash collected before completing this COD delivery.');
  }
  const now = new Date().toISOString();
  const earning = order.riderEarning || 35;
  const cashAdd = order.paymentMethod === 'cod' ? order.total : 0;

  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'delivered',
      cashCollected: order.paymentMethod === 'cod' ? true : Boolean(order.cashCollected),
      etaMinutes: 0,
      updatedAt: now,
    });
    await updateDoc(doc(db, 'riders', actor.uid), {
      currentOrderId: '',
      todayEarnings: (riderProfile.todayEarnings || 0) + earning,
      weekEarnings: (riderProfile.weekEarnings || 0) + earning,
      cashToHandOver: (riderProfile.cashToHandOver || 0) + cashAdd,
      completedToday: (riderProfile.completedToday || 0) + 1,
      updatedAt: now,
    });
    await addOrderHistory(
      order.id,
      'delivered',
      actor,
      order.paymentMethod === 'cod'
        ? `Delivered with code & collected ₹${order.total} cash`
        : 'Delivered with verified 4-digit code'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}

export async function adminApproveHelpRequest(req: HelpRequest, admin: UserProfile, note: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'users', req.customerId);
      const custSnap = await tx.get(custRef);
      tx.update(doc(db, 'helpRequests', req.id), {
        status: 'approved',
        adminNote: note || 'Approved & refunded to wallet',
        resolvedAt: now,
      });
      if (custSnap.exists() && req.requestedAmount > 0) {
        const currentBal = Number(custSnap.data().walletBalance || 0);
        tx.update(custRef, { walletBalance: currentBal + req.requestedAmount, updatedAt: now });
        const txId = `wtx_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        tx.set(doc(db, 'users', req.customerId, 'walletTransactions', txId), {
          ownerId: req.customerId,
          amount: req.requestedAmount,
          type: 'credit',
          reason: `Support refund for ${req.orderNumber}: ${req.itemName || req.issueType}`,
          orderId: req.orderId,
          createdAt: now,
        });
      }
    });
    await addOrderHistory(
      req.orderId,
      'refund_approved',
      admin,
      `Help request approved: ₹${req.requestedAmount} credited to wallet`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `helpRequests/${req.id}`);
  }
}

export async function adminAssignRoleByEmail(
  email: string,
  role: UserProfile['role'],
  storeId: string | undefined,
  existingUser?: UserProfile
): Promise<void> {
  const now = new Date().toISOString();
  const key = emailToKey(email);
  try {
    await setDoc(doc(db, 'roleAssignments', key), {
      email: email.trim().toLowerCase(),
      role,
      storeId: storeId || '',
      updatedAt: now,
    });
    if (existingUser) {
      await updateDoc(doc(db, 'users', existingUser.uid), {
        role,
        assignedStoreId: storeId || '',
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `roleAssignments/${key}`);
  }
}

export async function adminSaveBanner(banner: Banner): Promise<void> {
  try {
    await setDoc(doc(db, 'banners', banner.id), banner);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `banners/${banner.id}`);
  }
}

export async function adminSaveCoupon(coupon: Coupon): Promise<void> {
  try {
    await setDoc(doc(db, 'coupons', coupon.code.toUpperCase()), {
      ...coupon,
      code: coupon.code.toUpperCase(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `coupons/${coupon.code}`);
  }
}

export async function adminSaveFees(fees: FeeSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'fees'), fees);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/fees');
  }
}

export async function adminSaveStore(store: Store): Promise<void> {
  try {
    await setDoc(doc(db, 'stores', store.id), store);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${store.id}`);
  }
}

export async function adminSaveProduct(product: Product): Promise<void> {
  try {
    await setDoc(doc(db, 'products', product.id), {
      ...product,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
  }
}

export { collection };

# TezThela Firestore Security Specification

## 1. Data Invariants
1. **Identity & Privilege Isolation**: Users cannot assign themselves `admin`, `store_staff`, or `rider` roles on account creation or update. Only the verified bootstrapped admin (`smaajid49@gmail.com`) or an existing `admin` may elevate roles.
2. **Order Ownership & Isolation**: Customers can only read (`get`/`list`) orders where `customerId == request.auth.uid`. Customers can only cancel an order while `status == 'placed'` and can only submit a rating after `status == 'delivered'`.
3. **Delivery Code & Cash Integrity**: Only `rider` (assigned to the order) or `admin` can transition an order to `picked_up` or `delivered`, and cash orders must record `cashCollected == true`.
4. **Store Staff Scoping**: Store staff can accept, reject, pack, modify unavailable items, and assign riders, and adjust product `stockByStore`, without altering unrelated catalog fields like prices or admin settings.
5. **Single-Use Coupon Enforcement**: `couponRedemptions/{userId}_{couponCode}` documents are immutable once created and keyed strictly to the redeeming user.
6. **PII Protection**: User documents (`users/{uid}`), saved addresses (`users/{uid}/addresses`), and wallet transactions (`users/{uid}/walletTransactions`) are readable only by the owner or an admin.
7. **Idempotent Boundary Limits**: All IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars), all strings enforce max length, and order item arrays are strictly capped at `<= 30` items.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: Customer creates `users/{uid}` with `role: "admin"`. -> DENIED.
2. **Role Tampering**: Customer updates `users/{uid}` changing `role` to `"store_staff"`. -> DENIED.
3. **Unverified Admin Spoof**: User with `email: "smaajid49@gmail.com"` and `email_verified: false` reads `orders`. -> DENIED.
4. **Cross-Customer Order Read**: Customer A reads Customer B's order `/orders/orderB`. -> DENIED.
5. **Post-Accept Cancellation**: Customer attempts to cancel order whose status is `"packing"`. -> DENIED.
6. **Price Manipulation on Order Update**: Customer updates their order's `total` from `450` to `1`. -> DENIED.
7. **Shadow Field Injection**: User updates profile with extra field `isVerifiedAdmin: true`. -> DENIED.
8. **ID Poisoning**: Creating `/orders/` with a 500-char ID or invalid characters (`../hack`). -> DENIED.
9. **Cross-User Address Snooping**: Customer A reads `/users/userB/addresses/addr1`. -> DENIED.
10. **Fake Refund Approval**: Customer updates `/helpRequests/req1` setting `status: "approved"`. -> DENIED.
11. **Coupon Redemption Deletion**: Customer deletes `/couponRedemptions/{uid}_WELCOME50` to reuse coupon. -> DENIED.
12. **Catalog Sabotage**: Customer modifies `/products/prod1` changing `price` to `0`. -> DENIED.

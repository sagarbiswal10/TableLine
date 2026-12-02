# Security Specification — Tableline Multi-Tenant Restaurant Platform

## 1. Data & Operational Invariants

1. **Tenant Isolation (Firestore & Storage)**: Every restaurant-owned resource (`staff`, `staffInvites`, `auditLogs`, `categories`, `menuItems`, `menuScans`, `tables`, `publicTableTokens`, `orders`, `publicOrderViews`, `analyticsDaily`, and Storage paths under `restaurants/{restaurantId}/...`) is strictly scoped to `restaurantId`. Active membership in `restaurants/{restaurantId}/staff/{uid}` (`status == 'ACTIVE'`) is the single source of truth for administrative, kitchen, and Storage authorization.
2. **Ownership Non-Takeover**: An authenticated, email-verified user can create a brand-new restaurant only when `!exists(/databases/$(database)/documents/restaurants/$(restaurantId))` and `incoming().ownerId == request.auth.uid`. Nobody can claim ownership of an existing restaurant.
3. **Atomic Bootstrap**: Creating a restaurant atomically writes `restaurants/{restaurantId}`, `restaurants/{restaurantId}/staff/{uid}` (`role: 'OWNER'`, `status: 'ACTIVE'`), `publicRestaurants/{slug}`, and `userMemberships/{uid}/restaurants/{restaurantId}` in a single batch verified by `existsAfter`/`getAfter`.
4. **Public vs. Private Separation**: Public customer menu lookups hit `publicRestaurants/{slug}` (excluding private `phone`, `email`, `address`, and internal staff records). Customer order tracking hits single-document `publicOrderViews/{accessToken}` (never listable, opaque 32-char token, zero customer phone PII).
5. **No Self-Assigned Roles & Immediate Deactivation**: Users cannot elevate or assign themselves roles in `users/{uid}`, `userMemberships/{uid}/restaurants/{restaurantId}`, or `restaurants/{restaurantId}/staff/{uid}`. Deactivated staff (`status == 'INACTIVE'`) immediately fail `isActiveStaff` and `hasRestaurantRole` checks in Firestore, Storage, and server endpoints.
6. **Temporal, URL & Schema Integrity**: Every create validates `createdAt == request.time && updatedAt == request.time`, every update validates `updatedAt == request.time`, `createdAt == existing().createdAt`, immutable identity keys (`restaurantId`, `ownerId`, `slug`), strict `hasOnly()` key boundaries, and safe URL schemes (blocking `javascript:` and `data:` URLs).
7. **Server-Side Order Validation & Idempotency**: Customer orders are created through `/api/orders`, which re-fetches live menu items, prices, availability, restaurant published/open/paused state, and active table status before writing. Deterministic order IDs derived from `sha256(restaurantId:requestId)` prevent duplicate orders on retries or server restarts.
8. **Terminal Order Locking & Valid Transitions**: Order status transitions follow `PENDING -> CONFIRMED -> PREPARING -> READY -> COMPLETED` (or `PENDING -> CANCELLED`). Once an order reaches `COMPLETED` or `CANCELLED`, non-platform-admin writes are rejected.
9. **Server-Side AI Menu Scanner Authorization**: `/api/menu-scanner/extract` verifies the caller's Firebase ID token signature (RS256 against Google public certificates), `email_verified`, rate limits, and active `OWNER`/`ADMIN`/`MANAGER` membership in Firestore before invoking Gemini with the server-side `GEMINI_API_KEY`.
10. **Append-Only Audit Trails**: Operational and governance events in `restaurants/{restaurantId}/auditLogs/{logId}` are append-only (`allow update, delete: if false`) and never allow clients to spoof `actorUid`.

## 2. Adversarial Test Matrix

| # | Attack Vector | Target Path / Endpoint | Adversarial Payload / Action | Expected Result |
|---|---------------|------------------------|------------------------------|-----------------|
| 1 | Shadow Field Injection | `/restaurants/{id}` | Create with extra key `"isVerified": true` | `PERMISSION_DENIED` |
| 2 | Ownership Hijack | `/restaurants/{existingId}/staff/{attackerUid}` | Create self as `OWNER` on existing restaurant | `PERMISSION_DENIED` |
| 3 | Slug Squatting / Overwrite | `/publicRestaurants/{existingSlug}` | Update or overwrite another tenant's slug | `PERMISSION_DENIED` |
| 4 | PII Blanket Scrape | `/restaurants/{id}` or `/restaurants/{id}/orders` | `get` or `list` as non-member or unauthenticated user | `PERMISSION_DENIED` |
| 5 | Cross-Tenant Menu Tamper | `/restaurants/{restB}/menuItems/{itemId}` | Owner of Restaurant A modifies Restaurant B price | `PERMISSION_DENIED` |
| 6 | Cross-Tenant Storage Tamper | `Storage /restaurants/{restB}/branding/logo/*` | Verified user of Restaurant A uploads to Restaurant B | `PERMISSION_DENIED` |
| 7 | Self-Role Escalation | `/restaurants/{id}/staff/{kitchenUid}` | Kitchen user updates own `role` to `OWNER` | `PERMISSION_DENIED` |
| 8 | Deactivated Staff Action | `/restaurants/{id}/orders/{orderId}` | Staff with `status: 'INACTIVE'` updates order status | `PERMISSION_DENIED` |
| 9 | Client Price Tampering | `POST /api/orders` | Submit `unitPrice: 0` or `total: 1` for a ₹500 item | Ignored; server recalculates live Firestore price |
| 10 | Duplicate Order Replay | `POST /api/orders` | Replay checkout with identical `requestId` | Idempotent response / single order document |
| 11 | Unauthenticated AI Scanner | `POST /api/menu-scanner/extract` | Missing or non-member Bearer token | `401 Unauthorized` / `403 Forbidden` |
| 12 | Terminal Order Mutation | `/restaurants/{id}/orders/{orderId}` | Kitchen updates order already in `COMPLETED` or `CANCELLED` | `PERMISSION_DENIED` |
| 13 | Paused Restaurant Order | `/restaurants/{id}/orders/{orderId}` | Create order while `orderingPaused == true` or unpublished | `PERMISSION_DENIED` / `409 Conflict` |
| 14 | Script URL Injection | `/restaurants/{id}/menuItems/{itemId}` | Set `imageUrl: "javascript:alert(1)"` | `PERMISSION_DENIED` |

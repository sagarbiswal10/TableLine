# Security Summary

During production hardening, we audited and strengthened the application across authentication, database rules, file storage, server endpoints, and order integrity:

- **Tenant-Isolated Database & Storage Rules**: Every restaurant record, order, table, staff document, analytics rollup, and uploaded file path is scoped under `restaurants/{restaurantId}`. Firebase Storage rules now cross-check the user's active staff record and role in Firestore before permitting writes, deletes, or access to private menu scan documents.
- **Server-Side Staff Authorization & Rate Limiting**: The `/api/menu-scanner/extract` endpoint verifies the caller's Firebase ID token signature (RS256), email verification, rate limits, and active `OWNER`/`ADMIN`/`MANAGER` (or `edit_menu`) staff membership in Firestore before invoking Gemini. Rate limits also protect `/api/orders` and `/api/orders/:orderId/customer-cancel`.
- **Tamper-Resistant Ordering & Duplicate Prevention**: `/api/orders` re-reads live published menu items, prices, availability, restaurant open/paused status, and active table QR tokens on the server. Deterministic order IDs derived from `sha256(restaurantId:requestId)` combined with `sessionStorage`-backed checkout request keys prevent duplicate orders across double-clicks, refreshes, retries, or server restarts.
- **Safe URLs, Headers & Log Hygiene**: Firestore rules and server helpers reject `javascript:` and `data:` URLs on logos, covers, websites, and menu images. Express responses set `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`, and production logs strip bearer tokens, API keys, and email addresses.
- **Fixed Tenant-Scoped Analytics Query**: Corrected `analyticsService.ts` to query `restaurants/{restaurantId}/orders` (matching Firestore rules) and aligned daily analytics rollups with the strict schema validator.

Before launching broadly to real customers, we recommend reviewing `firestore.rules` and `storage.rules` and running `firebase deploy --only storage,firestore:indexes` to ensure Storage rules and composite indexes are active in your Firebase project.

## PoC Verification

The following security and reliability checks were verified via automated unit tests (`src/utils/productionHardening.test.ts`), Firestore rules linting (`npx eslint firestore.rules`), and live HTTP/browser checks against the running Express server:

1. **Unauthenticated AI Menu Scanner Blocked (`401`)**: Calling `POST /api/menu-scanner/extract` without a valid Firebase Bearer token returns HTTP `401` (`unauthorized`) before reaching Gemini.
2. **Invalid / Empty Order Payloads Rejected (`400`)**: Calling `POST /api/orders` with missing restaurant identifiers or an empty cart returns HTTP `400` without touching Firestore.
3. **Price & Cross-Tenant Item Tampering Rejected**: Unit tests verify `recalculateAndValidateOrderItems` ignores tampered client prices (`displayedUnitPrice: 1` vs live `340`) and rejects items belonging to another restaurant (`ITEM_UNAVAILABLE`).
4. **Deterministic Idempotency**: Unit tests verify `deriveDeterministicOrderId(restaurantId, requestId)` produces identical Firestore document IDs across retries and distinct IDs across tenants/carts.
5. **Deactivated Staff Access Revocation**: Unit tests and Firestore/Storage rules verify that setting a staff member's `status` to `INACTIVE` immediately revokes admin, menu, order, kitchen, and Storage permissions.
6. **Security Headers & Robots Hygiene**: Live HTTP checks verify `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` on responses, `/robots.txt` disallows `/admin/`, `/kitchen`, `/cart`, `/checkout`, `/order/`, and `/api/`, and private routes render `<meta name="robots" content="noindex, nofollow">`.

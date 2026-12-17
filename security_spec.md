# Security Specification & Payload-First Security TDD

## 1. Data Invariants
1. **Zero Collection Enumeration**: No client can execute `list` queries against `draws`, `reveals`, or `wishlists`. Every read requires knowledge of an unguessable 144-bit cryptographic document ID (`drawId`, `revealToken`, or `wishlistId`).
2. **Envelope Immutability**: Once created, `draws/{drawId}` and `reveals/{revealToken}` can NEVER be updated or deleted. Nobody can tamper with who drew whom or the AI-generated Christmas message.
3. **No Self-Draw Invariant**: `reveals/{revealToken}` strictly enforces `giverName != receiverName` and `ownWishlistId != targetWishlistId`.
4. **Atomic Creation**: A `reveal` or `wishlist` document can only be created atomically alongside an existing or synchronously created parent `draws/{drawId}` document (`existsAfter`).
5. **Bounded Payload & Strict Keys**: Every document enforces exact key allowlists (`hasAll` + `hasOnly`), strict `.size()` limits on all strings and arrays, `isValidId()` regex validation on all document IDs, and server-verified timestamps (`request.time`).
6. **Wishlist Action-Based Updates**: Updating `wishlists/{wishlistId}` is strictly limited to `['items', 'notes', 'updatedAt']` while keeping `drawId`, `participantName`, and `createdAt` immutable.

## 2. The "Dirty Dozen" Malicious Payloads
1. **Global Enumeration (`list` on `/reveals`)**: Attempting to scrape all secret pairings. -> Must return `PERMISSION_DENIED`.
2. **Global Enumeration (`list` on `/draws`)**: Attempting to list other people's Secret Santa groups. -> Must return `PERMISSION_DENIED`.
3. **Global Enumeration (`list` on `/wishlists`)**: Attempting to read all wishlists. -> Must return `PERMISSION_DENIED`.
4. **Reveal Tampering (`update` on `/reveals/{token}`)**: Attempting to swap `receiverName` after creation. -> Must return `PERMISSION_DENIED`.
5. **Reveal Deletion (`delete` on `/reveals/{token}`)**: Attempting to erase someone's envelope. -> Must return `PERMISSION_DENIED`.
6. **Self-Draw Injection (`create` `/reveals/{token}` with `giverName == receiverName`)**: Attempting to force a self-draw. -> Must return `PERMISSION_DENIED`.
7. **Orphaned Reveal (`create` `/reveals/{token}` pointing to nonexistent `drawId`)**: Missing parent draw. -> Must return `PERMISSION_DENIED`.
8. **Shadow Field Injection (`create` `/draws/{id}` with extra `isAdmin: true`)**: Extra unallowed key. -> Must return `PERMISSION_DENIED`.
9. **Wishlist Identity Hijack (`update` `/wishlists/{id}` changing `participantName` or `drawId`)**: Mutating immutable identity fields. -> Must return `PERMISSION_DENIED`.
10. **Denial-of-Wallet Oversized String (`update` `/wishlists/{id}` with 100KB `notes`)**: Exceeds 400-char boundary. -> Must return `PERMISSION_DENIED`.
11. **Array Flood (`update` `/wishlists/{id}` with 50 items)**: Exceeds max 10 items boundary. -> Must return `PERMISSION_DENIED`.
12. **Timestamp Forgery (`create` or `update` with client-forged past `updatedAt != request.time`)**: Violates temporal integrity. -> Must return `PERMISSION_DENIED`.

# Security Specification — Meridian Ad Studio

## 1. Data Invariants
1. Every document across `/posts`, `/campaigns`, `/campaignFolders`, `/campaignAssets`, and `/characters` is strictly owned by a single verified Firebase Auth user (`ownerId == request.auth.uid` and `request.auth.token.email_verified == true`).
2. `campaignFolders/{folderId}` must match `folderId == campaignId` and reference an existing `campaigns/{campaignId}` owned by the same user (`existsAfter` + `getAfter`).
3. `campaignAssets/{assetId}` must reference an existing `campaigns/{campaignId}` owned by the same user (`existsAfter` + `getAfter`).
4. `createdAt` and `ownerId` (and `campaignId` on folders/assets) are immortal after document creation.
5. Terminal statuses (`posts.status == 'archived'`, `campaigns.status == 'completed'`, `characters.status == 'archived'`) lock documents against further client updates.
6. All strings, numbers, and arrays enforce explicit `.size()` and range bounds matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Email Write**: Creating a `characters/{id}` doc when `email_verified == false`.
2. **Owner Spoofing**: Creating a `campaignAssets/{id}` with `ownerId: "victim_uid"`.
3. **Orphaned Campaign Asset**: Creating a `campaignAssets/{id}` referencing a `campaignId` that does not exist or belongs to another user.
4. **Shadow Ghost Field**: Creating/updating a `characters/{id}` with extra field `isAdmin: true`.
5. **Path ID Poisoning**: Creating a document at `/characters/bad id with spaces!!!`.
6. **Master Seed Out-of-Range**: Setting `masterSeed: -50` or `masterSeed: "abc"`.
7. **Unbounded Array DoW**: Sending 25 items in `referenceSheets` or 50 items in `deliverables`.
8. **Timestamp Forgery**: Setting `createdAt` to a client-chosen past timestamp instead of `request.time`.
9. **Immutable Field Hijack**: Updating `campaignId` on an existing `campaignAssets/{id}` doc.
10. **Terminal State Resurrection**: Updating a `characters/{id}` doc whose `status` is `'archived'`.
11. **Blanket Collection Scraping**: Listing `/characters` or `/campaignAssets` without `where('ownerId', '==', uid)`.
12. **Value Poisoning on Update**: Updating `brief` on `campaignFolders/{id}` with a 5,000-character string exceeding the 2,000-char blueprint limit.

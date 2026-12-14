# CTRL Security Rules Specification

## Data Invariants
1. All Firestore reads and writes require verified authentication (`request.auth != null && request.auth.token.email_verified == true`), with a top-level deny-all catch-all fallback.
2. `/users/{userId}` documents contain user PII (`email`, `displayName`) and are strictly private to the owning user (`request.auth.uid == userId`) or the verified Admin (`qzohaib489@gmail.com` with `email_verified == true`). Collection `list` queries are restricted strictly to verified Admin.
3. Self-promotion prevention: A non-admin user creating `/users/{userId}` cannot set `tier` to anything other than `'local'` or `accountStatus` to anything other than `'active'`. On update, only verified Admin can modify `tier`, `accountStatus`, or `membershipUpdatedAt`; owners can only update profile metadata (`displayName`, `email`, `providerId`, `accountCreatedAt`, `lastLoginAt`).
4. `/users/{userId}/workspace/{docId}` only permits `docId == 'state'`, requires parent `/users/{userId}` existence on creation, enforces bounded native array fields (`tasks`, `notes`, `projects`, `accounts`, `emails`, `vaultItems`, `devices`, `workflows`, `connectors`, `completedModuleIds`), and restricts `get`/`create`/`update`/`delete` strictly to the owning UID (or Admin for `get`/`delete`). Collection `list` on `workspace` is denied.
5. `/membershipRequests/{requestId}` requires `ownerUid == request.auth.uid`, `email == request.auth.token.email`, initial `status == 'pending'`, and parent `/users/{ownerUid}` existence on creation. Only the owner or Admin may `get` or `list` (for `list`, `resource.data.ownerUid == request.auth.uid || isAdmin()`). Only verified Admin may `update` (`status`, `updatedAt`) and only while not re-opening terminal states without Admin privilege.
6. Document IDs must match `^[a-zA-Z0-9_\-]+$` (max 128 chars), and all server timestamps (`createdAt`, `lastLoginAt`, `updatedAt`, `membershipUpdatedAt`) must equal `request.time`.

## Adversarial Payloads Tested
1. Unauthenticated read/write to `/users/{uid}`, `/users/{uid}/workspace/state`, or `/membershipRequests/{id}` -> DENIED
2. Cross-user read/write (`uidA` accessing `/users/uidB`, `/users/uidB/workspace/state`, or `uidB`'s membership request) -> DENIED
3. Collection list query on `/users` by non-Admin user -> DENIED
4. Unscoped collection list query on `/membershipRequests` -> DENIED unless `where('ownerUid', '==', uid)` or Admin
5. Self-promotion on create (`{ ..., tier: 'member' }`) or update (`affectedKeys` includes `tier` or `accountStatus`) by non-Admin -> DENIED
6. Unverified email claim spoofing (`email: qzohaib489@gmail.com, email_verified: false`) -> DENIED
7. Shadow privilege field injection (`{ ..., isAdmin: true }`) -> DENIED
8. Owner UID spoofing (`uid !== request.auth.uid` or `ownerUid !== request.auth.uid`) -> DENIED
9. Forging approved status on membership request creation (`status: 'approved'`) -> DENIED
10. Non-Admin updating membership request `status` -> DENIED
11. Client-forged `createdAt` / `updatedAt` != `request.time` or mutating immutable fields -> DENIED
12. Invalid path document ID containing forbidden characters or exceeding 128 chars -> DENIED

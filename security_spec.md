# CTRL Security Rules Specification

## Data Invariants
1. All Firestore reads and writes require verified authentication (`request.auth != null && request.auth.token.email_verified == true`), with a top-level deny-all catch-all fallback.
2. `/users/{userId}` documents contain user PII (`email`, `displayName`) and are strictly private to the owning user (`request.auth.uid == userId`) or the verified Admin (`qzohaib489@gmail.com` with `email_verified == true`). Collection `list` queries are restricted strictly to verified Admin.
3. `/users/{userId}/workspace/{docId}` only permits `docId == 'state'`, requires parent `/users/{userId}` existence on creation, enforces bounded native array fields (`tasks`, `notes`, `projects`, `accounts`, `emails`, `vaultItems`, `devices`, `workflows`, `connectors`, `completedModuleIds`), and restricts `get`/`create`/`update`/`delete` strictly to the owning UID (or Admin for `get`/`delete`). Collection `list` on `workspace` is denied.
4. Document IDs must match `^[a-zA-Z0-9_\-]+$` (max 128 chars).
5. Timestamps (`createdAt`, `lastLoginAt`, `updatedAt`) must equal `request.time`; `uid` and `createdAt` are immutable on update.
6. No shadow/unlisted keys (`role`, `isAdmin`, etc.) may be injected into `/users/{userId}` or `/users/{userId}/workspace/state`.

## Adversarial Payloads Tested
1. Unauthenticated read/write to `/users/{uid}` or `/users/{uid}/workspace/state` -> DENIED
2. Cross-user read/write (`uidA` accessing `/users/uidB` or `/users/uidB/workspace/state`) -> DENIED
3. Collection list query on `/users` by non-Admin user -> DENIED
4. Collection list query on `/users/{uid}/workspace` -> DENIED
5. Unverified email claim spoofing (`email: qzohaib489@gmail.com, email_verified: false`) -> DENIED
6. Shadow privilege field injection (`{ ..., isAdmin: true }`) -> DENIED
7. Owner UID spoofing (`uid !== request.auth.uid`) -> DENIED
8. Invalid workspace docId (`docId != 'state'`) or orphaned workspace creation without parent `/users/{uid}` -> DENIED
9. Oversized arrays (`tasks.size() > 120` or wrong element types) -> DENIED
10. Client-forged `createdAt` / `updatedAt` != `request.time` -> DENIED
11. Mutating immutable `createdAt` or `uid` on update -> DENIED
12. Invalid path document ID containing forbidden characters -> DENIED

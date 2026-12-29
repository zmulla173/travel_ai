# Taverse AI — Phase 2 Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny:** Any path not explicitly allowed under `match /databases/{database}/documents` is denied for all reads and writes.
2. **PII Isolation:** `/users/{userId}` contains `email` and account metadata. Only the account owner (`request.auth.uid == userId`) or a verified admin (`isAdmin()`) may read it.
3. **No Cross-User Access:** User A can never read, list, create, update, or delete User B's `/users/{userId}` document or any subcollection (`memory`, `favorites`, `notifications`).
4. **No Self-Assigned Admin Role:** On profile creation, an anonymous guest may only set `role: "guest"` and `accountType: "guest"`. A verified registered user may only set `role: "registered"` and `accountType: "registered"`. Setting `role: "admin"` is always denied.
5. **Immutable Identity & Role Fields:** On update, `uid`, `role`, `accountType`, and `createdAt` can never be changed by the user.
6. **Guest Feature Restriction (PRD §6):** Anonymous guest users cannot create, read, or modify `memory`, `favorites`, or `notifications`. Only verified registered users with an existing non-guest `/users/{userId}` parent document can access these subcollections.
7. **Master Gate Relational Sync:** Subcollection writes (`memory`, `favorites`, `notifications`) verify the parent `/users/{userId}` exists and `ownerId == userId == request.auth.uid`.
8. **Temporal Integrity:** `createdAt` and `updatedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on updates.
9. **Path Variable & Field Bounds:** Every ID matches `^[a-zA-Z0-9_\-]+$` with length `<= 128`. Every string field has strict `.size()` bounds. No shadow/unknown fields are permitted (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
10. **Trusted Admin Verification:** Email-based bootstrap admin requires `request.auth.token.email_verified == true`. `/admins/{adminId}` and `/auditLogs/{logId}` deny all client writes.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)

1. **Privilege Escalation on Signup:** User creates `/users/userA` with `{ role: "admin" }`.
2. **Role Mutation on Update:** User updates `/users/userA` changing `role` from `"registered"` to `"admin"`.
3. **Shadow Field Injection (Create):** User creates `/users/userA` with extra unknown field `{ isVerified: true }`.
4. **Shadow Field Injection (Update):** User updates `/users/userA` with `{ displayName: "New", plan: "enterprise" }`.
5. **Cross-User Read (PII Leak):** User B executes `get` on `/users/userA`.
6. **Cross-User Write / Spoofed Owner:** User B creates `/users/userA/memory/m1` with `ownerId: "userA"`.
7. **Blanket List Scraping:** Non-admin user attempts `list` on `/users`.
8. **Guest Accessing Registered Subcollection:** Anonymous user attempts to create `/users/guest1/memory/m1`.
9. **Email Spoofing Admin Bypass:** Attacker token has `email: "zm301556@gmail.com"` with `email_verified: false` and tries to read `/auditLogs/l1`.
10. **ID Poisoning / Resource Exhaustion:** User creates `/users/userA/memory/<150-char-invalid-id>` or `value` of length 2,000 characters.
11. **Temporal Forgery:** User creates `/users/userA` with client-forged `createdAt` not equal to `request.time`.
12. **Type Poisoning on Whitelisted Update Field:** User updates `/users/userA` setting `displayName: 12345` or `currency: "BTC"`.

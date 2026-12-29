# Security Summary

**Reviewed Files**: 36
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Missing Admin Role Check | `server.ts` | 378 | `POST /api/knowledge/refresh` accepted any signed-in verified user instead of restricting cache invalidation to admins. | Medium | Fixed | Switched the route guard to `isAdminCaller(req)` so non-admin callers receive `403 Forbidden`. |
| Incomplete Account Deletion & Ordering | `src/features/account/profileRepository.ts`, `src/components/account/AccountView.tsx` | 287, 273 | Account deletion skipped `/chats` (+ `messages`), `/trips` (+ `versions`), `/shares`, and owned `/groups` (+ `expenses`), did not paginate past 100 items, and deleted Firestore data before confirming recent Firebase Auth sign-in. | High | Fixed | Added paginated cleanup across all owned collections, subcollections, and shares, plus recent-session re-authentication (`reauthenticateUser`) before removing database records. |
| Guest Quota Bypass, Missing IP Rate Limits & Headers | `server/auth/verifyToken.ts`, `server/rateLimits/usageLimiter.ts`, `server.ts` | 62, 34, 267 | Guest quota keys included client-supplied `guestSessionId`, public lookup routes (`/api/weather`, `/api/geo/search`, `/api/routes`, `/api/knowledge/search`, `/api/currency/rates`, `/api/chat/limits`) had no per-IP throttling, caches/maps were unbounded, and baseline HTTP security headers were omitted. | Medium | Fixed | Keyed guest callers strictly by trusted `req.ip`, added a 60 req/min per-IP limiter on public lookup endpoints, capped in-memory cache/quota maps (`MAX_TRACKED_KEYS` / `MAX_CACHE_ENTRIES`), disabled `x-powered-by`, and added `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`. |
| Unvalidated Image URL Schemes & List Elements | `firestore.rules`, `src/lib/validation.ts`, `src/features/discovery/destinationRepository.ts` | 15, 134, 107 | `Destination.imageUrl` and `UserProfile.photoURL` only checked length without restricting URI schemes, and list fields checked outer lengths without element type/allowlist constraints. | Medium | Fixed | Added `isSafeImageUrl` (enforcing `https://` or bundled `/src/assets/images/` paths) in both `firestore.rules` and UI/repository layers, plus `hasOnly`/first-item type checks on rule arrays. |
| PII Email Exposure in Client Error Logs | `src/lib/firebase.ts` | 40 | `handleFirestoreError` included `authInfo.email` and `providerInfo[].email` in client error JSON and `console.error` output. | Low | Fixed | Removed email fields from client `FirestoreErrorInfo` construction and error logging while keeping non-PII diagnostic fields (`userId`, `operationType`, `path`). |
| Free-Tier Architectural & Pre-Launch Controls | `docs/02-Architecture`, `docs/04-Data-Model` | — | Direct client writes (no server `firebase-admin` on Starter Tier), in-memory `usageCounters`, unpopulated `auditLogs`, Firebase App Check + reCAPTCHA, and Gemini paid privacy tier before storing real user PII. | Informational | Needs Follow-Up | Documented in architecture notes; App Check and Gemini paid privacy tier remain external console steps when moving beyond preview. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & AI Calls | `server/providers/ai/geminiProvider.ts` | `GEMINI_API_KEY` stays strictly server-side in environment secrets; all Gemini calls run on Express and AI output is validated and labeled `estimated`. |
| Admin Access & RBAC | `server/auth/verifyToken.ts`, `firestore.rules` | Admin actions verify Google/Firebase ID tokens and check verified bootstrap email or `/admins/{uid}` with client writes to `/admins` and `/auditLogs` denied. |
| Private Notes & Groups Isolation | `firestore.rules` | `/users/{uid}/documents` is strictly owner-only (even admins denied), and `/groups/{groupId}/expenses` enforces verified parent `memberUids` membership. |
| Share Links | `firestore.rules`, `src/features/trip/tripRepository.ts` | `/shares/{token}` denies `list` enumeration, requires 24–128 char unguessable tokens, omits owner email/private notes, expires within 30 days, and supports immediate revocation. |

## PoC Verification

### 1. Unauthorized Knowledge Cache Refresh by Non-Admin User
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Role Authorization Check |
| Impact | Medium |
| Affected File | `server.ts:378` |
| Test Scenario | `POST /api/knowledge/refresh` sent with an unauthenticated request or a standard verified non-admin user's Bearer token |

#### How It Was Fixed
Replaced `resolveCallerIdentity(req)` + `caller.tier !== 'registered'` with `isAdminCaller(req)`, aligning cache invalidation with `/api/admin/status`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `POST /api/knowledge/refresh` at `server.ts:378` | Enters route handler |
| 2 | `isAdminCaller(req)` (`server/auth/verifyToken.ts:122`) verifies ID token and checks verified admin email or `/admins/{uid}` doc | Returns `{ ok: false }` for guests and non-admin users |
| 3 | `if (!ok)` branch at `server.ts:380` returns `403` before `clearKnowledgeCache()` runs | **Handled Safely (`403 Forbidden`)** |

#### Conclusion
**Fix Verified** — Non-admin and unauthenticated callers are rejected with `403 Forbidden` before the knowledge cache can be cleared.

---

### 2. Guest AI Quota Bypass via Spoofed Session IDs
#### Summary
| Field | Value |
|---|---|
| Issue Type | Rate Limit Key Manipulation |
| Impact | Medium |
| Affected File | `server/auth/verifyToken.ts:44` |
| Test Scenario | Repeated `POST /api/chat/stream` or `POST /api/trips/generate` requests from the same IP rotating random `guestSessionId` strings (`g-1`, `g-2`, `g-3`) |

#### How It Was Fixed
`resolveCallerIdentity` now uses Express-resolved `req.ip` and keys all guest and unverified callers strictly as `guest:${getClientIp(req)}`, ignoring `guestSessionId` for quota tracking.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `/api/chat/stream` or `/api/trips/generate` with arbitrary `body.guestSessionId` | Enters `resolveCallerIdentity(req, guestSessionId)` |
| 2 | `fallbackGuestKey` (`server/auth/verifyToken.ts:60`) derives key strictly from Express `req.ip` | All rotating session IDs resolve to the identical `guest:<ip>` key |
| 3 | `tryConsumeMessageQuota` / `tryConsumeItineraryQuota` enforces the single daily guest cap across that IP | **Handled Safely (`429 Too Many Requests` after cap)** |

#### Conclusion
**Fix Verified** — Changing `guestSessionId` or spawning anonymous sessions from the same IP no longer resets daily guest AI limits.

---

### 3. Unsafe URI Injection in `Destination.imageUrl`
#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted Image URL Scheme |
| Impact | Medium |
| Affected File | `firestore.rules:15`, `src/lib/validation.ts:138`, `src/components/discovery/ExploreView.tsx:439` |
| Test Scenario | Admin payload or stored document containing `imageUrl: "javascript:alert(1)"` or `/src/assets/images/../../secret.jpg` |

#### How It Was Fixed
Added `isSafeImageUrl` in `firestore.rules` and `sanitizeSafeImageUrl` in `src/lib/validation.ts`, enforcing `https://` or valid bundled `/src/assets/images/` asset filenames on write and before rendering `<img>` tags.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload hits `saveDestinationAdmin` (`destinationRepository.ts:108`) or Firestore write (`firestore.rules:121`) | Evaluated by `isSafeImageUrl` |
| 2 | Neither `https://` RFC3986 URL nor valid `/src/assets/images/<name>.(jpg|jpeg|png|webp|avif)` matches | Rejected at repository & rejected by Firestore rules |
| 3 | Even if legacy/corrupt data reaches UI (`ExploreView.tsx:439`, `DestinationDetailView.tsx:99`), `sanitizeSafeImageUrl` substitutes the default bundled banner | **Handled Safely** |

#### Conclusion
**Fix Verified** — Unsafe URI schemes and path traversal image strings are blocked on write and neutralized before rendering.

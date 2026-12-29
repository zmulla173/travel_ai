# Taverse AI: System Architecture

## 1. Big picture
One Next.js application holds both the website and the backend. It is hosted on Vercel and uses Firebase for data and login, and Gemini for AI.

- The browser talks to the Next.js app on Vercel.
- Login goes through Firebase Authentication.
- Files upload securely from the browser to Firebase Storage.
- The server reads and writes Firestore, including vector search.
- The server calls Gemini and the map, weather and exchange-rate providers.
- A background worker processes documents and saves the results.

## 2. Layers
- **Interface:** pages and components. No secrets, no business rules.
- **API:** route handlers that check identity, validate input and apply limits.
- **Services:** trips, budgets, chat, search, documents, groups, expenses.
- **Data access:** the only layer that talks to Firestore and Storage.
- **Providers:** replaceable adapters for AI, maps, weather, currency and email.

## 3. Key decisions
| Decision | Choice | Reason |
|---|---|---|
| App shape | Single modular app | Simple to build alone, can be split later |
| Writes | Through the server | One place for validation and permissions |
| AI calls | Server only | Protects the API key |
| AI output | Structured and validated | Itineraries stay editable |
| Page rendering | Static for destinations, dynamic for dashboard | Speed and search visibility |
| Calculations | Done by the app, not the AI | Totals and splits must be exact |
| Large uploads | Browser to Storage directly | Vercel limits request size (about 4.5 MB) |
| Document processing | Background job | Long tasks should not block a request |

## 4. Folder structure
- **src/app**: pages and API routes
  - public: home, explore, destination, assistant, about, contact, legal
  - auth: login, register
  - dashboard: the 11 user pages
  - admin: the 9 admin pages
  - api: chat, trips, itineraries, documents, share, admin
- **src/components**: ui, layout, chat, trip, destination, map, admin
- **src/features**: logic grouped by feature
- **src/server**: services, repositories, auth, rate limits
- **src/providers**: ai, maps, weather, currency, email
- **src/lib**: shared helpers, validation, translation
- **src/types**: shared data types
- **firebase**: security rules and index definitions
- **docs**: these seven files
- **tests**: unit, rules and end-to-end tests

## 5. External services and keys
| Service | Used for | Needed from | Cost note |
|---|---|---|---|
| Gemini API | Chat, itineraries, embeddings | Phase 3 | Free tier exists, see warning below |
| Firebase Auth and Firestore | Login and data | Phase 2 | No-cost quota |
| Firebase Storage | Files and images | When uploads or images are added | Requires Blaze (pay-as-you-go) plan |
| Firebase App Check with reCAPTCHA | Blocks abuse | Phase 2 | Check quota |
| GitHub | Private source code | Phase 1 | Free |
| Vercel | Hosting | Phase 1 | Hobby is personal, non-commercial only |
| Maps, routes, places | Phase 6 | Phase 6 | Paid beyond free usage |
| Weather | Forecasts | Phase 6 | Check licence terms |
| Exchange rates | Currency conversion | Phase 4 | Free options exist |
| Email provider | Notifications | Phase 8 | Free tier usually enough at first |
| Error monitoring | Crash reports | Phase 9 | Free tier usually enough at first |

**Warning:** on the Gemini free tier, Google can use prompts and replies to improve its products. Use the paid tier before real users share personal data or documents.

## 6. Security
- The server verifies the Firebase token on every protected request.
- Roles come from trusted server-side claims, never from the browser.
- Firestore and Storage rules deny by default.
- App Check, rate limits and daily caps protect cost.
- Inputs and uploads are validated by type and size.
- Share links use long random tokens, are read-only, can be revoked and can expire.
- Admin actions are written to an audit log.
- Secrets live only in environment variables.
- Account deletion removes data, files and vectors.

## 7. Performance and reliability
- Cache weather, routes, rates and popular destination data, within provider terms.
- Paginate all lists.
- Show partial replies while the AI is writing.
- If a provider fails, show a clear message and never a made-up answer.
- Keep database and server region close to India.

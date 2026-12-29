# Taverse AI: Roadmap, Risks and Setup

## 1. Roadmap
| Phase | Delivers | Done when |
|---|---|---|
| 1 Foundation | Setup, design system, homepage, themes, GitHub, Vercel | Live homepage works on phone and desktop |
| 2 Accounts | Guest, Google, email, roles, rules | Access tests pass |
| 3 Assistant | Gemini, streaming, history, limits, languages | Chat works and limits apply |
| 4 Planning | Inputs, itinerary, budget, editing, PDF, sharing | Full trip from idea to PDF |
| 5 Discovery | Listings, filters, destination pages, basic admin editing | Admin publishes, user finds |
| 6 Live data | Weather, maps, routes, attractions, then hotels and flights | Sources and times shown |
| 7 RAG | Ingestion, search, citations | Cited answers from approved files |
| 8 Advanced | Voice, documents, groups, expenses, safety, notifications | Each released separately |
| 9 Production | Full admin, security review, testing, monitoring | Launch checklist passes |

Security and testing happen in every phase, not only in Phase 9.

**(Proposed)** Public launch after Phase 5, with content for 20 to 30 Indian destinations.

## 2. Main risks
| Risk | Effect | Plan |
|---|---|---|
| AI invents facts | Loss of trust | Sources, labels, validation |
| Free platform, rising AI and map costs | Unexpected bills | Limits, caps, budget alerts, caching |
| Guest abuse | Quota used up | App Check, rate limits, daily cap |
| Gemini free tier uses data | Privacy problem | Paid tier before real users |
| Storage needs Blaze plan | Billing card required | Set alerts, or delay uploads |
| Vercel Hobby is non-commercial | Upgrade needed if use changes | Recheck before launch |
| Scope is very large | Never ships | Strict phases |
| Indian scripts in PDF | Broken letters | Test PDF tool early with all scripts |
| Hotel and flight data access | Hard or costly | Use external links first |
| Visa and safety advice | Real harm if wrong | Official sources, dates, disclaimers |
| Privacy law (India DPDP, GDPR) | Legal exposure | Consent, deletion, legal review |
| Photo licensing | Takedowns | Licensed or owned images with credits |
| AI Studio changes your structure | Messy code | Small tasks, review changes, keep these docs in the project |
| Firebase browser code added by AI Studio | Bypasses server checks | Review rules and data access each time |

## 3. Open decisions
1. Budget per month.
2. Personal project or future business.
3. First public launch scope.
4. Map provider.
5. Interface translation at launch or later.
6. Who writes and checks destination content.
7. Domain name and trademark check for "Taverse".

## 4. Accounts to create
- Google account for AI Studio.
- GitHub account.
- Vercel account.
- Firebase project (Phase 2).

## 5. First step in Google AI Studio
1. Open Google AI Studio and go to Build.
2. Start a new web app and choose Next.js in the settings.
3. Add these seven files to the project as reference.
4. Ask it for Phase 1 only: structure, design colours, fonts, themes, navigation and empty homepage sections.
5. Tell it not to add login, database or AI yet.
6. Check the preview on phone and desktop sizes.
7. Connect a private GitHub repository and sync.
8. Import that repository into Vercel.

Screen labels in AI Studio may differ slightly, since the product changes often.

## 6. Phase 1 test checklist
- Homepage loads with no errors.
- Menu works on a small screen.
- Light and dark themes both read well.
- Keyboard can reach every button.
- Unfinished buttons are marked as placeholders.
- No keys or secrets appear in GitHub.

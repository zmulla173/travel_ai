# Taverse AI: Product Requirements (PRD)

Version 1.0 draft, 28 December 2026. Items marked **(Proposed)** are suggestions that need your approval.

## 1. Summary
Taverse AI is a free, AI-powered travel planning and discovery website. Travellers discover places, plan trips through conversation, get day-wise itineraries and budgets, and manage the whole trip in one place. It focuses on India first and supports worldwide travel.

## 2. Problem
- Planning a trip means jumping between search, maps, blogs, booking sites, chats and spreadsheets.
- General chatbots can invent prices, timings and availability.
- Group trips are hard to agree on and costs are hard to split.
- Indian travellers often prefer their own language and INR budgets.

## 3. Goals
- Get a usable itinerary within a few minutes of arriving.
- Make every fact either sourced or clearly labelled as an estimate.
- Feel like a premium travel platform, not a plain chatbot.
- Keep running costs controlled while free for users.

## 4. Not in scope at launch
- Payments, direct booking or money transfers.
- Subscriptions, paywalls or ads.
- Browser push notifications.
- Continuous real-time voice conversation.
- Native mobile apps.

## 5. Target users **(Proposed)**
- Indian domestic travellers: families, couples, friends.
- Solo and budget travellers.
- Indians planning international trips.
- Group organisers.
- Admins who maintain travel content.

## 6. Roles
| Feature | Guest | Registered | Admin |
|---|---|---|---|
| Browse, chat, plan, estimate | Yes, limited | Yes | Yes |
| PDF download and share link | Yes | Yes | Yes |
| Save trips and history | Temporary | Permanent | Permanent |
| Profile, memory, documents | No | Yes | Yes |
| Groups and expenses | No | Yes | Yes |
| Manage content and users | No | No | Yes |

## 7. Features and priority
P1 = first public launch, P2 = next, P3 = later.

| Feature | What the user gets | Priority |
|---|---|---|
| Accounts | Guest, Google, email, password reset | P1 |
| AI assistant | Streaming chat, follow-up questions, comparisons | P1 |
| Trip planning | Flexible inputs, day-wise itinerary | P1 |
| Itinerary editing | Add, remove, reorder, regenerate, versions | P1 |
| Budget estimate | Category breakdown, currencies | P1 |
| PDF and sharing | Download and secure link | P1 |
| Discovery | Search, filters, destination pages | P1 |
| Languages | 7 languages | P1 for chat, P2 for full interface |
| Maps, weather, routes | Markers, day routes, forecast | P2 |
| Knowledge base (RAG) | Answers with citations | P2 |
| Voice | Speak and listen | P2 |
| Personal documents | Summaries, booking details, conflicts | P3 |
| Groups and expenses | Voting, splitting, settlements | P3 |
| Safety and alerts | Official advisories, affected activities | P3 |
| Hotels and flights | Research and external links | P3 |
| Notifications | In-app and email | P3 |
| Admin dashboard | Content, documents, users, usage | Basic in P1, full in P3 |

## 8. Key requirements
### Planning
- Inputs: origin, destination, dates, duration, travellers, budget, currency, interests, transport, stay, pace, special needs.
- No long mandatory form. The assistant asks only for what is essential.
- Each day has morning, afternoon, evening, food, transport, time, cost, distance and tips.

### Budget
- Categories: stay, food, local transport, intercity transport, activities, attractions, shopping, other.
- Currencies: INR, USD, EUR, GBP, JPY.
- Show original and converted amount, rate source, update time, and estimated or verified label.

### Trust
- Never invent live prices, availability, opening hours or ticket costs.
- Official alerts are kept separate from unverified reports.
- Sample testimonials are clearly labelled.

### Privacy
- Personal documents are visible only to their owner.
- User uploads never enter the global knowledge base.
- Users can view, edit, switch off and delete memory, documents and account.

## 9. Non-functional requirements **(Proposed targets)**
- First words of an AI reply within 3 seconds in most cases.
- Full itinerary within 30 seconds for trips up to 7 days.
- Public pages load within 2.5 seconds on a mid-range phone.
- WCAG 2.2 AA accessibility.
- Works on mobile, tablet and desktop.

## 10. Usage limits **(Proposed starting values)**
- Guest: 10 AI messages and 2 itineraries per day.
- Registered: 50 AI messages and 10 itineraries per day.
- A global daily spending cap protects the project.

## 11. Success measures **(Proposed)**
- Share of visitors who generate an itinerary.
- Share of itineraries saved, shared or downloaded.
- Share of users returning within 30 days.
- Thumbs-up rate on answers.
- AI cost per active user.

## 12. P1 is done when
- A guest can plan, edit, download and share a trip.
- A user can sign in and find the trip again later.
- Estimates are clearly labelled everywhere.
- One user cannot read another user's data (tested).
- Admin can publish destinations.

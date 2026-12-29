# Taverse AI: Data Model

## 1. Principles
- Every private record has an owner.
- Large lists use subcollections.
- Files live in Storage; Firestore keeps only their details.
- Every record has created and updated times.

## 2. Collections
| Path | Holds | Who can read |
|---|---|---|
| users | Account, language, currency | Owner, admin (limited) |
| users/memory | Saved preferences | Owner |
| users/favorites | Saved destinations | Owner |
| users/notifications | Alerts and read status | Owner |
| chats | Conversation title, linked trip | Owner |
| chats/messages | Messages and citations | Owner |
| trips | Inputs, dates, travellers, budget | Owner, group members |
| trips/itineraries | Current plan | Same as trip |
| trips/itineraries/versions | Earlier plans | Same as trip |
| trips/bookings | References and times | Owner, or members if shared |
| trips/expenses | Amounts, payer, shares | Trip members |
| groups | Group and linked trip | Members |
| groups/members | Role and preferences | Members |
| groups/votes | Votes | Members |
| shares | Token, expiry, read-only copy | Through server only |
| destinations | Published guides | Everyone |
| attractions | Places linked to destinations | Everyone |
| homepageContent | Featured items | Everyone |
| knowledgeDocuments | Approval and processing status | Admin |
| knowledgeChunks | Approved text and vectors | Server only |
| uploadedFiles | Personal file details | Owner |
| userChunks | Private text and vectors | Server only, filtered by owner |
| usageCounters | Limits per user or guest | Server only |
| auditLogs | Privileged actions | Admin |

Global and private knowledge are kept in separate collections so they cannot mix by mistake.

## 3. Relationships
- One user has many trips, chats, files and favorites.
- One trip has one current itinerary and many versions.
- One group links to one trip and many members.
- One destination has many attractions.
- One document has many chunks.

## 4. Important fields
- **Trip:** owner, origin, destination, dates, travellers, budget, currency, pace, interests, status.
- **Activity:** day, time slot, order, place, duration, cost, cost type (estimated or verified), source.
- **Expense:** amount, currency, rate used, category, payer, split method, shares.
- **Destination:** country, state, city, categories, best months, budget level, sources, review date.
- **Chunk:** text, vector, document, page, language, topic, place.

## 5. Indexes needed
- Trips by owner and date.
- Chats by owner and last activity.
- Destinations by country, category and popularity.
- Expenses by trip and date.
- Vector index on knowledge chunks, filtered by topic or place.
- Vector index on private chunks, filtered by owner.

## 6. Retention **(Proposed)**
- Guest data: deleted after 7 days.
- Guest share links: expire after 30 days, with their own read-only copy.
- Deleted accounts: fully removed within 30 days.
- Old itinerary versions: keep the latest 20.

## 7. Search limitation
Firestore is not a full-text search engine. Start with filters and tags, add semantic search, and consider a search service later if needed.

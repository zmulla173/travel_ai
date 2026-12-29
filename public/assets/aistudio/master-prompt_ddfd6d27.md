# Taverse AI: Master Prompt

Update my existing Taverse AI app. Do not rebuild it. Keep the current design, login and working features.
This prompt replaces any earlier instruction about data, search or photos.

## Goal
A travel assistant for Karnataka. Gemini writes the answers, my approved knowledge base supplies all facts, Pinecone finds them, and suggestions follow each user's interests and explored places.

## Attached files
- destinations.csv: 20 places
- faqs.csv: 27 questions and answers
- pinecone-records.jsonl: the text and metadata format for search records (no vectors; all still unapproved)

## Data and admin
- Firestore collections: destinations, faqs, users (interests, saved, viewed, visited).
- Admin-only CSV import, preview, add, edit, approve and delete. Import as draft, no duplicates, never overwrite edits without asking, keep blanks blank.

## Pinecone
- Free Starter plan, AWS us-east-1, cosine index, 768 dimensions, Gemini Embedding 2.
- Build each record from the approved Firestore entry, using the format in the JSONL file.
- Approve or edit updates the record; unapprove or delete removes it. Add a re-sync button.

## Answers
- Search Pinecone, load the approved entries from Firestore, give only those to Gemini.
- Never use general AI knowledge or guess prices, timings or availability.
- No good match: say "I don't have information on that yet" and suggest what you can answer.
- Show the source. Greetings are fine. Decline unrelated topics. For urgent danger in India, say to call 112.

## Photos from the internet
- Admin clicks "Find photo"; search Wikimedia Commons first, Unsplash or Pexels as optional backups.
- Admin picks the correct photo. Save its link, author, licence and source page.
- Follow each provider's rules and always show the required credit.
- Show a placeholder if there is no approved photo. No AI-generated photos.
- Photos are for display only and never a source of facts.

## Interests and explore
- Picture-based interest picker.
- Track views, saves and "visited" inside the app only. No GPS.
- For You: rank by interests first, then saved and viewed, then similar and nearby. Leave visited places out of new suggestions and add some variety.
- Show a short "why this" for each suggestion.
- Explore page with filters for category, district and interest.
- Users can view, reset or switch off their history. Guests keep it for the session only.

## Rules
- Keys stay in server-side secrets. Check admin role on the server. Users see only their own data.
- No paid services without asking. Show clear errors, never made-up answers.

## How to work
First inspect my code and show what exists, what will change and what I must set up. Wait for approval. Then build one stage at a time and tell me how to test each:
A data import and approval, B Pinecone sync and search, C grounded chat, D photo picker and cards, E interests and history, F For You and Explore.

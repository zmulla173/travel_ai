# Taverse AI: Workflows

## 1. First visit
1. Visitor lands on the homepage.
2. Types a trip idea or picks a destination.
3. A temporary guest session starts.
4. Assistant asks only for missing essentials.
5. Itinerary and budget appear.
6. Guest can edit, download or share.
7. Saving prompts sign-up, and the guest's work moves to the new account.

## 2. Trip planning
1. User sends a request.
2. If details are missing, the assistant asks one or two questions.
3. App gathers the profile and trusted sources.
4. AI drafts a structured plan.
5. App checks days, dates and totals.
6. Itinerary is shown with estimate labels.
7. User edits by hand or by chat.
8. App saves a new version.

## 3. Itinerary editing
- Manual edits: add, remove, edit, reorder, move between days.
- AI edits: assistant proposes a change, user sees it, then accepts or rejects.
- Each accepted change creates a version.
- Users can compare and restore versions.
- Regenerating one day leaves other days untouched.

## 4. Chat
1. Check session and usage limit.
2. Detect language, or use the chosen one.
3. Decide intent: plan, compare, budget, document question or general.
4. Fetch knowledge and live data if needed.
5. Stream the reply with cards and citations.
6. Save history (permanent for users, temporary for guests).

## 5. Knowledge document (admin)
1. Upload PDF.
2. Validate type and size.
3. Extract and clean text.
4. Split into chunks and create embeddings.
5. Status moves: uploaded, processing, ready for review, approved, or failed.
6. Only approved documents are searchable.
7. Deleting a document removes its file, chunks and vectors.

## 6. Personal document (user)
1. User uploads a ticket or booking.
2. It stays private to that user.
3. AI extracts flights, hotels, check-in and check-out.
4. User confirms the details.
5. App builds a timeline and flags clashes.
6. Itinerary changes happen only after approval.

## 7. Group trip
1. Owner creates a group and sends invite links.
2. Members sign in and add preferences.
3. App combines interests and highlights conflicts.
4. Members vote on destinations and activities.
5. Owner or editors finalise the plan.
- Roles: owner, editor, viewer.

## 8. Expenses
1. Add amount, currency, category, payer and participants.
2. Split equally or by custom shares.
3. App stores the exchange rate used at that time.
4. App calculates balances and suggested settlements.
5. Compare with estimate and download a report.
- Money is never transferred inside the app.

## 9. Alerts and notifications
1. App checks supported official sources.
2. Matches alerts to trip places and dates.
3. Marks affected activities.
4. Sends in-app and optional email notice.
5. Suggests alternatives for the user to approve.

## 10. Booking research
- Compare options only where reliable data exists.
- Book on the external website.
- Save the booking reference back into the trip.

## 11. Admin publishing
1. Create or edit destination.
2. Add sources and review date.
3. Preview.
4. Publish.
5. Action is logged.

## 12. Development workflow
1. Agree one small task.
2. Build it in Google AI Studio.
3. Sync to GitHub.
4. Test against the checklist.
5. Vercel creates a preview.
6. Approve and merge to live.

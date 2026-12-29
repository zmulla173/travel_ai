# Taverse AI: Build Steps

## A. Before you start
1. Create a GitHub account and a Vercel account.
2. Keep your Google account ready for AI Studio.
3. Unzip the documents on your computer.

## B. Start the project
1. Open Google AI Studio and go to Build.
2. Choose Next.js as the framework in settings.
3. Use the Add files (+) button to attach documents 01 to 07 and AGENTS.md.
4. Paste the master prompt from 00-Master-Prompt.
5. Ask it to put AGENTS.md in the project's main folder.
6. Read its plan, answer questions, then type "go".
7. In Settings, open GitHub and create a private repository.

## C. Repeat for every task
1. Paste the task prompt.
2. Read the plan and approve it.
3. Test in the preview, on phone and desktop sizes.
4. If something is wrong, say what you did, what you expected and what happened.
5. When it works, sync to GitHub with a clear message.
6. Start the next task only after this one passes.

## D. Task prompts and checks

### Phase 1: Foundation
1. "Build Phase 1 task 1: project structure, design colours, fonts, light and dark themes."
   - Check: both themes are readable.
2. "Build task 2: navigation bar, wordmark, footer and mobile menu."
   - Check: menu works on a small screen.
3. "Build task 3: homepage sections in the order in 05, with marked placeholders."
   - Check: no sideways scrolling.
4. Import the GitHub repository into Vercel and deploy.
   - Check: the live link opens on your phone.

### Phase 2: Accounts
1. "Set up Firebase with server-side checks. List every manual step for me."
2. "Add guest, Google and email login, password reset and logout."
3. "Add profiles, roles and security rules, with tests."
- Check: two test users cannot see each other's data.
- Add your Vercel address to Firebase's authorised domains, or Google login will fail there.

### Phase 3: AI assistant
1. "Add Gemini on the server with a provider layer and streaming chat."
2. "Add chat history, usage limits and error messages."
3. "Add the 7 languages and a manual selector."
- Check: limits block extra messages, and no key appears in the browser.

### Phase 4: Planning
1. "Add trip inputs and structured day-wise itineraries."
2. "Add budget estimates and currency conversion with source and time."
3. "Add editing, chat changes and versions."
4. "Add PDF download and secure share links."
- Check: totals add up and Indian scripts print correctly in the PDF.

### Phase 5: Discovery
1. "Add destination data, basic admin editing and admin-only access."
2. "Add explore, search, filters and destination pages."
3. "Add saved destinations and recommendations with reasons."
- Check: a normal user cannot open admin pages.
- Then do the launch review in section E.

### Phase 6: Live services
- One task each: weather, maps, routes, attractions. Hotels and flights come later.
- Before each: "Compare providers, cost and licence terms, then wait for my choice."

### Phase 7: Knowledge base
1. "Add admin PDF upload, validation and status." (needs Blaze)
2. "Add extraction, chunking and embeddings as a background job."
3. "Add retrieval, reranking and citations."
- Check: unapproved documents never appear in answers.

### Phase 8: Advanced
- One task each, in this order: voice, personal documents, groups, expenses, safety, notifications.

### Phase 9: Production
1. "Complete the admin dashboard."
2. "Review security against 02 and 04, and list problems before fixing."
3. "Improve speed and accessibility, and add error monitoring."

## E. Before public launch
- Gemini moved to the paid tier if real users share personal data.
- Hosting plan checked against Vercel's terms.
- Budget alerts and daily caps set.
- Privacy policy and terms reviewed.
- Account deletion tested.
- Someone who reads each language has checked it.

## F. If a chat gets confused
Start a new chat and say: "Read AGENTS.md and the docs folder. Tell me the current state from the code, then wait."

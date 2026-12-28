# Sarvam Year-End Hackathon Compliance Checklist

Selected track: **Resolution 01 — Read More Books**
Problem: Students reading a technical textbook can work through a difficult line in their preferred language, save what they understood and come back to the evidence without losing their place.

Product evidence updated after the live permission replay. The links and points below are from the earlier event review. Final form and deadline verification remain open.
Primary source: <https://www.sarvam.ai/year-end-hackathon>
FAQ: <https://www.sarvam.ai/year-end-hackathon/faq>

## How to use this file

Check the boxes as we complete the project. Before submitting, resolve every item marked **Required** and verify the final submission instructions in the hackathon Discord. The public website explicitly says that the update form is for leaderboard points only, not the final submission.

## 1. Eligibility and registration

- [ ] **Required:** Register on Luma using the email we will use for all hackathon forms.
- [ ] **Required:** Join the official Sarvam Discord.
- [ ] **Required:** A working API key is configured. Confirm the account and key origin match the registration rules.
- [ ] Confirm whether we are submitting solo or as a team.
- [ ] If a team: keep the team at four or fewer people, have every teammate register on Luma, and use the exact same team name in updates.

## 2. Track fit

- [ ] **Required:** Select **Read More Books / Resolution 01** as the one main track in the final submission.
- [x] **Required:** The product clearly helps users read more, remember what they read, or both.
- [x] Write a one-sentence problem statement that makes the reading benefit obvious.
- [x] Define the target reader and the specific reading behavior we are improving.
- [x] Demonstrate the complete user loop: input a book/text → useful reading support → retention or follow-up action.
- [x] Avoid presenting the project primarily as a generic chatbot, summarizer, or unrelated productivity tool.

The [recording](frontend/public/demo/Reading-Companion-15s.mp4) follows a new reader through the library, on-page Hindi translation, note saving and a return to the source. For a live retention check, select **Highlights → Review my highlights**, recall the passage from a note and reveal it. This works before chapter completion.

## 3. Sarvam product requirement

- [x] **Required:** Use at least one Sarvam AI product in the working product.
- [x] **Required:** Make a real API call from the application code.
- [ ] **Required:** Keep the repository public so judges can verify product usage.
- [x] **Required:** Document exactly which Sarvam product(s) are used, where they are used, and what value they provide.
- [ ] If using multiple products, confirm that each one is genuinely integrated and demonstrable.
- [ ] Keep API keys and secrets out of the repository; provide environment-variable setup instructions instead.

### Products used and evidence

Use the [product table in the README](README.md#sarvam-products-used) for the complete implementation and code links. The eight rows cover language generation, evidence checking, translation, speech, note dictation, document parsing and hosted embeddings. The optional deployed Voice Agent is excluded from the working-product list. Individual point categories still need confirmation against the submission form.

### Recorded integrations

- **Sarvam 105B** checks ambiguous evidence, streams answers and generates quizzes and revision cards. See [chat](backend/routers/chat.py) and [study](backend/routers/study.py).
- **Sarvam Embeddings** serves EmbeddingGemma 2 for [book ingestion](backend/ingest.py) and question retrieval. Qdrant holds the passage vectors. The [benchmark](backend/evaluation/README.md) records the live results.
- **Saaras v4** transcribes [dictated questions](frontend/components/chat/useDictation.ts) into an editable chat draft. Browser verification used generated speech.
- **Bulbul v4 Flash** reads [chat replies](frontend/components/chat/MessageBubble.tsx) aloud while the PDF stays open. Both speech features use the [speech provider](backend/speech_provider/sarvam_speech.py).

## 4. Build and progress points

The leaderboard is worth 10% of the final score. The other 90% comes from judges reviewing the submission.

### Leaderboard checklist

The [official points page](https://www.sarvam.ai/year-end-hackathon#points) awards 10 points for each of the first three products used in a real feature and 5 for each additional product. The [FAQ](https://www.sarvam.ai/year-end-hackathon/faq) confirms the 10% leaderboard weighting. These are leaderboard points. Final judging also considers how central Sarvam is to the reading experience.

- [ ] Verify the approved product names on the update form. Match the [eight integration rows](README.md#sarvam-products-used) to the actual choices. Confirm embedding eligibility and whether the form groups products. Count Dictate for spoken notes and Saaras for question drafts. Hold Voice Agents until a deployed call succeeds.
- [ ] Record the latest stage only. Started earns 10, Building 30 and Shipped 50. Shipping requires submission, a setup README and a working link or demo video.
- [ ] Check public commits for each build day. Each day earns 5 with a 15-point bonus for all five days.
- [ ] Verify each supported Indian language end to end. Each earns 2 points for up to 10 languages.
- [ ] Collect a working public link and demo video worth 10 each, plus 5 for setup instructions in the README.
- [ ] Keep approved social post links. Each earns 4 points up to five posts per day, resetting at midnight IST. Include `@SarvamAI`, `@SarvamForDevs` and `#SarvamYearEndHackathon`.
- [ ] Submit detailed product feedback once for 10 points using the registered email.
- [ ] Review the five project criteria worth up to 10 each. They cover functionality, Sarvam depth, usefulness, originality and polish.

### Reader integrations and verification

- [Paper reading](README.md#paper-books) uses [Sarvam 105B for passage questions](backend/routers/reader.py), translation, speech and dictation. Chrome checks covered local barcode and printed text recognition, bookmarks, daily credit and recall. The [explanation test](backend/tests/test_reader.py) uses a simulated model response. The [account test](backend/tests/test_accounts.py) verifies text and progress storage in PostgreSQL.

- [Prism](backend/routers/chat.py) checks whether the selected chapters support all parts of a question. The [saved live replay](backend/evaluation/README.md#live-permission-replay) passed all 16 scoped decisions. Separate synthetic cases also passed.
- [Sarvam Translate](frontend/components/reader/PassageTools.tsx) overlays Hindi and Tamil on PDF passages and pages with read-aloud. Technical tokens are restored after translation. Short chat replies and practice cards share the same translation control.
- [Document AI](backend/routers/reader.py) extracted regions from an original scanned exercise. Scan lab includes the saved result, a live parse and a citation that focuses the selected region.
- [Dictate](frontend/components/chat/useDictation.ts) adds spoken notes to highlights. The live test used synthesized speech. The question microphone still uses Saaras.
- [Voice Agents](frontend/components/reader/VoiceRevision.tsx) has a browser SDK and a backend signing route. Verify an actual call after deployment before claiming this product. Spoken flashcards work with the speech and chat services independently.

The [15-second walkthrough](frontend/public/demo/Reading-Companion-15s.mp4) shows the production reader, in-place translation, a saved note and a jump to its highlighted source.

### Findings for the update form

- The initial rewrite search confused scheduling tickets with ticket locks and asked to expand scope on two supported comparisons. Hybrid retrieval plus Prism and quote review resolved the three cases on the saved histories. Seven of the 45 whole-book questions still lack at least one expected fact in the first five results.
- Switching languages could leave hidden audio playing. The reader now stops the player when hiding the translation and keeps the translated text available. Hindi and Tamil playback reached the Stop state during the narrow-screen walkthrough.
- The actual recording shows the preloaded reader. The original scanned exercise is available separately. A live Voice Agents call, hardware microphone and independent reader evaluation are pending.

## 5. Submission readiness

- [x] [Reading Companion promo](frontend/public/demo/Reading-Companion-Promo.mp4) and [English captions](demo/Reading-Companion-Promo.srt). The 75-second cut covers the PDF and paper reading flows, Scan lab, practice, sync and daily goals. It uses sample practice questions and reading histories, synthetic narration and original music.

- [ ] **Required:** Public GitHub repository URL is final and accessible without credentials.
- [x] **Required:** README includes project purpose, target user, track, feature overview, Sarvam products used, setup steps, environment variables, and run instructions.
- [x] **Required:** The [15-second video](frontend/public/demo/Reading-Companion-15s.mp4) plays from the local production build. A shareable URL is pending.
- [x] Demo shows the main user journey in a short, reliable sequence.
- [x] The recording shows a real English selection becoming a Hindi PDF overlay. The [README](README.md#sarvam-products-used) names the translation service.
- [x] README includes limitations, known issues, and any content/licensing assumptions.
- [ ] README includes team members and roles, if applicable.
- [ ] Final submission names the problem statement and selected track consistently with this file.
- [ ] **Required:** Follow the final submission format and deadline announced in Discord; the public page says details will be shared there before the deadline.
- [ ] Confirm the actual deadline/timezone in Discord. The public page lists submissions closing on Dec 30, while the FAQ says the event ends at 12 AM IST on Dec 30 and Dec 29 is the last full build day.

## 6. Quality bar for judging

These are practical best practices derived from the page's “Build. Experiment. Ship.” emphasis and the fact that judges determine 90% of the result:

- [ ] Solve one clear reading problem exceptionally well instead of building a broad collection of loosely connected features.
- [ ] Make the first useful result fast and obvious.
- [ ] Show a complete, polished happy path with sensible empty, loading, and error states.
- [x] Quiz favors recently completed chapters. Revise uses flashcards weighted toward older completions. Both skip quick scans, front matter and dialogues.
- [x] Chat searches completed and Quick Scan chapters. [Source links](frontend/components/chat/MessageBubble.tsx) show reading status and follow book order. Practice still requires completion.
- [ ] Test with real reading material and at least a few representative users or reading sessions.
- [x] Hindi and Tamil overlays and audio playback were checked with a long English test passage at 375 × 667. The video demonstrates Hindi.
- [ ] Verify script quality and code-mixed terms on a physical phone with a fluent reader.
- [x] Report what worked, what failed, and what we learned from using Sarvam products.
- [x] Keep the demo reproducible: seed data, sample document, fallback behavior, and clear setup instructions.
- [ ] Do not claim features, accuracy, language support, or model usage that the demo cannot substantiate.

### Video preparation

- [x] [Agent Vector product review](frontend/public/demo/Agent-Vector-Review.mp4) with synthetic narration, [captions](demo/Agent-Vector-Review.srt), touch indicators and a closing assessment. This is an AI walkthrough with a real reading bookmark and streak. Independent reader testing is pending.

- [x] Slide 8 shows the daily goal recommendation with seven two-page days. In the isolated browser the three-page suggestion and manual ten-page override both saved. Slides 9 and 10 use the original mascot artwork at 24 fps.

- [x] The last slide shows the proud cat using a staged seven-day streak. It opens the PDF after the tears. Both mascot scenes run locally.

- [x] [Editable final walkthrough](demo/Reading-Companion.pptx) and [PDF preview](demo/Reading-Companion.pdf) with a 15-second product capture, timed presenter notes and measured retrieval results.
- [x] Verified the ten-day animation and its two actions with a saved test bookmark. The appearance is controlled by browser-local time. The previous 15-second capture predates the illustrated dialogs.
- [ ] Record and review the final cut. Use the 29th as the working target and confirm the submission deadline separately.

### Final reading check

Open the book and save a note, then use **Review my highlights → Reveal passage → View in PDF → Back to reading**. Verify the return bookmark. Opening chat at the chapter end must keep the reading marker at 100%. The physical phone and first-time reader checks are tracked in the [handoff](HANDOFF.md#remaining-checks).

## 7. Evidence to collect before submission

- [x] [Retrieval stress run](backend/evaluation/README.md#retrieval-stress-suite). Hybrid retrieved all labeled evidence for 71/97 answerable cases. Zero scope violations across 42 restricted cases. Three-part questions remain open at 0/4 complete. This run measured retrieval only.

- [x] [Saved development results](backend/evaluation/README.md). All labeled evidence was present in the first five results for 38/45 whole-book questions and 8/8 supported histories. The 16 live permission decisions matched the labels with no scope violations. The earlier rewrite pipeline scored 35/45 and made three incorrect permission decisions.

- [ ] Repository URL:
- [ ] Live app URL:
- [x] [Local MP4](frontend/public/demo/Reading-Companion-15s.mp4) and [setup instructions](README.md#run-locally).
- [ ] Public demo URL verified in a signed-out browser.
- [x] Selected track: Resolution 01 — Read More Books
- [x] Reader problem: Technical readers lose their place when they leave the book to understand a difficult passage.
- [x] [Sarvam products, features and implementation links](README.md#sarvam-products-used).
- [ ] Registered email:
- [ ] Team name and members:
- [ ] Social post URLs:
- [ ] Product feedback URL or confirmation:
- [ ] Discord final-submission instructions checked on:
- [ ] Final deadline confirmed as:

## 8. Known ambiguities to re-check

- The page heading says “8 tracks, 8 winners,” while the FAQ refers to 9 tracks including Open Initiative. Confirm the current track list and whether Open Initiative is selectable at submission time.
- The public page does not contain the final submission form or complete submission fields. Treat Discord as the source of truth immediately before submitting.
- The page's dates should be confirmed in Discord, including the exact closing time and timezone.

## Final sign-off

- [x] The product genuinely fits Read More Books.
- [x] At least one Sarvam API is used in working code.
- [ ] Public repo, README, live link/demo, and final submission are ready.
- [ ] Progress updates, daily commits, and social posts have been recorded where applicable.
- [ ] Discord instructions and deadline have been checked immediately before submission.
- [ ] A final teammate review has verified every **Required** item.

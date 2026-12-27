# Reader handoff for the next chat

**Start here.** Run `git status --short` and `make eval` at the repo root. The working tree on `main` contains substantial uncommitted and untracked work, including the reader, voice input, tests, labels and benchmark runs. Preserve it. Read [agents.md](agents.md) and, before frontend changes, [frontend/AGENTS.md](frontend/AGENTS.md).

## Current reader and backlog

The [README](README.md) covers setup, the user walkthrough and the [Sarvam product list](README.md#sarvam-products-used). [The compliance checklist](HACKATHON_COMPLIANCE.md) tracks registration, judging evidence and submission. Keep the [15-second recording](frontend/public/demo/Reading-Companion-15s.mp4) as the ordinary product path. No lab or test screens appear in it.

### Completed

- [x] [Agent Vector review](frontend/public/demo/Agent-Vector-Review.mp4) and [matching SRT](demo/Agent-Vector-Review.srt). The recording uses a real bookmarked browser session. The daily count moved from zero to one during active reading. New note on page 2, return to page 3, then library and reopen. Final critique starts at 00:59. The three suggestions cover quiz availability, a direct shortcut for highlight review and skipping a note before revealing it. The verdict starts at 01:18. Speech is synthetic. The product recording remains separate from the original 15-second cut and the slide deck.

- [x] Daily page goals, suggestions and the weekly streak calendar are on the library and in the wide reader toolbar. Verified both options in an isolated test profile with seven two-page days. Both GIFs average 24 fps. Slide 8 has the goal editor and slides 9–10 have the updated animations.

- [x] Seven completed goal days trigger the [proud cat](frontend/public/bookcat-proud.gif) once per streak. Verified the timed automatic return to chapter 4, page 3 on an isolated origin using the real PDF. Playback respects reduced motion. [Local tests](frontend/lib/returnVisit.test.mjs) cover gaps, repeat visits and multiple sessions.

- [x] [Final demo deck](demo/Reading-Companion.pptx) and [static preview](demo/Reading-Companion.pdf). Ten slides, timing and narration in the notes, the MP4 embedded on slide 3 and both mascot greetings at the end. The 29th is the working wrap-up target. Confirm the official deadline separately.
- [x] Restyled the note, translation, highlight review, scan, quiz, revision and delete dialogs. Checked the saved note review on the production reader. Verified dismissal and a simulated ten-day return on an isolated origin at 360 × 640. The [time checks](frontend/lib/returnVisit.test.mjs) cover the boundary and duplicate visits.
- [x] **Review my highlights** works from Highlights or a locked practice screen with one saved note. The answer stays hidden until revealed. Readers can continue, finish or open the source. Practice eligibility is unchanged.
- [x] Replayed all 16 approved scoped checks against the indexed hybrid contexts. Eight questions had complete support and eight required permission. All 16 decisions matched, with zero scope violations. The [report](backend/evaluation/README.md) separates this replay from the earlier three errors and from final-answer review.
- [x] Browser walkthrough in an isolated local session. Opened the library and PDF, saved notes, used passage chat, followed two references across chapters, returned, and reopened the saved page. A controlled two-source response tested navigation. The prior production walkthrough also opened a real answer citation.
- [x] At 375 × 667, scrolled long Hindi and Tamil translations to the final line and observed playback in each language. Used newly written text with the live translation and speech services. Language changes now stop the old audio. Closing restores the prior PDF scroll position.
- [x] Checked locked practice, quick scans, PDF retry, sustained reading and a three-question quiz after a simulated study failure. Tested generation on original disk-layout examples. Fixed an unreachable final marker on pages shorter than the window. The [regression test](frontend/lib/readerProgress.test.mjs) covers the spacer and reopening.
- [x] Verified the local production app, PostgreSQL migrations, Docker health and the MP4. Added setup, demo, product usage and evaluation notes to the project guides.

- [x] Checked all 810 saved source ranges against the selectable PDF word layer across 651 distinct pages. Every chapter and page was available, and both word offsets were in bounds. This checks link destinations. Whether an answer actually follows from that passage needs claim-by-claim review.

### Remaining checks

- [ ] First-time reader: ask someone to translate a line, save a note, move away and find the passage without showing the recording. Record where they hesitate. Collect fresh questions and check answers, citation support and unsupported claims separately.
- [ ] Hardware: repeat the overlay and Listen check on a physical phone. Test note dictation, chat and spoken recall using a microphone. Earlier dictation tests used generated speech.
- [ ] Optional deployed Voice Agent: configure the four server settings described in [setup](README.md#voice-agents), restart the API, check `GET /reader/agent`, then verify a full call and disconnect. The unconfigured endpoint returns disabled.
- [ ] Release: confirm the deadline and submission format in Discord, registration and team details, repository visibility and shareable demo link. Check textbook and video distribution terms before publishing. Personal uploads remain deferred.
- [ ] Before sharing, rotate the previously shared Qdrant key, update local credentials and verify connectivity. The root `.env` is ignored. Keep account details and secrets outside project documents.
- [ ] If hosting, set the frontend API URL at build time, allow the HTTPS origin on the API and test PDFs, streaming chat, recording and audio over HTTPS.

## Product decisions to preserve

- Keep the existing landing colors and typography, centered single CTA, Your books library, preloaded OSTEP and subtle + with a coming-soon notice. Personal book uploads are deferred by request. Future book titles and descriptions should come from the submitted document.
- Opening the book restores the PDF and adjustable red reading marker. Highlights, conversations, progress and position are browser-local. Sustained reads and quick scans differ. The next arrow unlocks at chapter end.
- Keep three icon actions with hover hints. Quiz favors recent completions, Revise favors older ones. Both skip quick scans and introductory material. Practice opens over the blurred reader.
- Chat starts at 40% desktop width or half the phone height. The draggable divider remembers each layout. History and progress live inside chat. Readers can delete chats. Selected passages go directly to chat. Ordinary questions search completed chapters first.
- The live reader uses scoped hybrid search. Rewriting is part of the recorded baseline. See the [product table](README.md#sarvam-products-used) for model and feature details.

## Restart and verification

Check the [library](http://localhost:3000/books), [health](http://localhost:8000/health) and `docker compose ps` before restarting services. Use `make be` for the API and database, or `make restart` to rebuild them. The local vector collection is populated. Reuse it. For the frontend, follow the [development and production instructions](frontend/README.md).

```sh
make eval
(cd backend && .venv/bin/python -m unittest discover -s tests)
(cd frontend && node_modules/.bin/tsc --noEmit && node_modules/.bin/eslint .)
(cd frontend && node --experimental-strip-types --test lib/*.test.mjs)
```

The backend suite passed 23 checks with the live synthetic case skipped. The provider smoke test and the 16-case replay ran separately. Browser checks confirmed the final marker stays at 100% through chat open and close, and through reviewing a note from another chapter and returning. TypeScript, lint, both frontend test files and the production build passed.

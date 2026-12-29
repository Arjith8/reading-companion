# Reading Companion

**Sarvam Year-End Hackathon · Resolution 01 — Read More Books**

Students reading a technical textbook can work through a difficult line in their preferred language, save what they understood and come back to the evidence without losing their place.

[Try Reading Companion as a guest](https://read.ostep.space/books) · [Watch the 75-second demo on Google Drive](https://drive.google.com/file/d/1XOvQqgxv9k-VEEaBIFhcWhuaHI1D9mxN/view?usp=sharing) · [Run locally](#run-locally) · [Make commands](#make-commands) · [Submission checklist](HACKATHON_COMPLIANCE.md) · [Test results](backend/evaluation/README.md)

## Reading Companion promo

[English subtitles](demo/Reading-Companion-Promo.srt) · [Slide preview](demo/Reading-Companion.pdf)

Start with a difficult line in the PDF. Translate it, listen, ask a question and follow the citation. At **00:24**, review a note, find skimmed pages and try a quiz. At **00:41**, switch to a paper book, scan a passage and leave a question for the cat to ask next time. At **00:57**, see guest progress transfer, goal suggestions and a one-page restart.

The edit combines browser footage with animated titles, English captions, synthetic narration and an original score. Practice questions and reading histories use sample data. The printed river spread is an illustration created for the promo, and its text was read by the on-device scanner.

## First session

[Start the app](#run-locally) first. For a guest walkthrough without keys, skip the translation step.

1. Start at the [homepage](http://localhost:3000), open **Your books** and choose the preloaded operating systems book. Select a sentence in the PDF.
2. Choose **Translate**, then **हिन्दी** or **தமிழ்**. Read the overlay, play it with **Listen**, then close it.
3. Select the sentence again, choose **Note** and save a question in your own words. Move to another page.
4. Open **Highlights → Review my highlights**. Recall the passage, choose **Reveal passage → View in PDF**, then **Back to reading**. One note is enough. This works locally before a chapter is complete.

## Sarvam products used

| Product or service | What it does in the app | Evidence |
|---|---|---|
| Sarvam 105B | Streams answers with numbered citations, checks ambiguous evidence, creates practice cards and gives recall feedback. | [Chat](backend/routers/chat.py) and [study](backend/routers/study.py) |
| Prism | Checks whether the allowed material supports every part of a question before chat answers. | [16 recorded decisions](backend/evaluation/runs/hybrid.json) |
| Sarvam Translate (`sarvam-translate:v1`) | Renders Hindi and Tamil over the PDF. Also translates short chat replies and cards. | [Overlay](frontend/components/reader/PdfTranslation.tsx) and [API](backend/routers/reader.py) |
| Saaras (`saaras:v4`) | Transcribes a spoken chat question or practice answer into an editable draft. | [Speech routes](backend/routers/transcribe.py) |
| Bulbul (`bulbul:v4-flash`) | Reads answers, translated passages and revision prompts aloud. | [Player](frontend/components/reader/PassageTools.tsx) |
| Dictate | Turns recorded notes into editable text with vocabulary from the selected passage. | [Note editor](frontend/components/reader/PassageTools.tsx) and [dictation endpoint](backend/routers/reader.py) |
| Document AI | Extracts text, table regions and coordinates from the original one-page storage exercise in Scan lab. | [Scan lab](frontend/components/reader/ScanLab.tsx) |
| Sarvam-hosted embeddings (`embeddinggemma-2`) | Embeds indexed passages and questions. Qdrant stores the vectors. The reader combines semantic results with BM25 keyword matches. | [Indexing](backend/ingest.py) and [benchmark](backend/evaluation/README.md) |

**Voice Agents** is optional. The browser SDK and server routes are wired. The deployed call still needs credentials and a live test. Spoken practice with the regular speech and chat services works independently. The table describes implemented integrations. Separate leaderboard credit depends on the event form.

## Run locally

### First launch

Install GNU Make, Docker with the Compose plugin, uv, Node.js and pnpm. This checkout uses Node.js 22.23.4 and pins [pnpm 12.30.1](frontend/package.json). Start Docker. uv manages Python 3.14 for the backend. Next.js runs on the host. Leave ports 3000, 8000 and 5432 free.

1. From the repository root, run `make setup`. It copies [.env.example](.env.example) to `.env` if missing, syncs the backend dependencies, installs frontend packages and pulls the database image. It preserves an existing `.env`.
2. In the root `.env`, replace `changeme` in both `POSTGRES_PASSWORD` and `DATABASE_URL` with the same URL-safe password before the first database start. Keep `db` as the hostname. For a guest trial, leave the service placeholders alone. For live features, fill in the [service settings](#environment-variables) below.
3. For book search on a fresh Qdrant collection, run `make ingest` **before** starting the API. This sends the bundled chapter text to Sarvam for embeddings and writes to Qdrant. Skip this for guest reading or an existing complete index.
4. Run `make start` and keep that terminal open. Compose starts PostgreSQL, waits for it to accept connections and starts FastAPI, which applies migrations. The Next.js dev server runs in the foreground.

In a second terminal, check the API and the first bundled chapter.

```sh
curl -fsS http://localhost:8000/health
curl -fsS http://localhost:8000/books/ostep/intro
```

Expect `{"status":"ok"}` and chapter metadata with `pages` and `ratio`. Open [Your books](http://localhost:3000/books) and try the [first session](#first-session). The health check covers API startup. To check search, ask a question about a completed chapter without selecting a passage and open a citation.

**Stop and resume.** Press Ctrl+C in the frontend terminal, then run `make stop`. The database volume survives. Use `make start` to resume. After editing server settings or backend code, run `make restart`. If you indexed while the API was running, use `docker compose restart backend` to refresh its cached search data.

### Environment variables

Compose loads the root `.env` into the API. The host-side ingestion command reads the same file. Keep secrets there. Only the public API address belongs in the frontend environment.

| Setting | What to set |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD` | Initial database role, database name and password. Both names default to `reading_companion`. These values initialize the database on its first run. |
| `DATABASE_URL` | Use `postgresql://USER:PASSWORD@db:5432/DB` with the values above. For an API running directly on the host, use `127.0.0.1` in place of `db`. |
| `WEB_ORIGIN` | Exact frontend origin for CORS, account requests and email links. Use `http://localhost:3000` locally. |
| `NEXT_PUBLIC_BACKEND_URL` | Defaults to `http://localhost:8000`. For a different API, put this value in **`frontend/.env.local`** before starting dev or building. Next.js runs separately from Compose. |
| `SARVAM_API_KEY` | Required for live translation, speech, chat, study, document parsing and indexing. Guest PDF reading, notes and highlight review work without it. |
| `QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_COLLECTION` | For indexed retrieval, use a cluster reachable from both the host and API container. Supply the cluster key and use the same collection for ingestion and search. The template uses `reading-companion`. |

**Optional settings** can keep their template values for the first run.

| Feature | Variables and defaults |
| --- | --- |
| Answers and search | `SARVAM_GATE=prism` checks evidence. `SARVAM_CHAT_MODEL` and `SARVAM_REPHRASE_MODEL` use `sarvam-105b`. Keep `SARVAM_EMBED_MODEL=embeddinggemma-2` consistent with the 768-dimensional index. |
| Speech | `SARVAM_STT_MODEL=saaras:v4` transcribes speech. `SARVAM_TTS_MODEL=bulbul:v4-flash` and `SARVAM_TTS_SPEAKER=shubh_enhi_ads` control playback. Use localhost or HTTPS for microphone access. |
| [Email verification and recovery](#reader-accounts-and-email) | Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME` and `SMTP_PASSWORD`. `SMTP_FROM` defaults to the username. Guests can skip email setup. |
| [Personal books](#personal-books) | Set `ENABLE_BOOK_UPLOADS=true` to allow PDF and text imports. Defaults to `false`. |
| [Voice tutor](#voice-agents) | A deployed agent needs all four values, `SARVAM_VOICE_KEY`, `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID` and `SARVAM_VOICE_APP_ID`. |
| Stored voice sessions | Leave `ENABLE_LOCAL_VOICE_SESSIONS=false` for shared demos. `SARVAM_LANGUAGE_CODE=en-IN` sets the voice socket language. See [private voice setup](backend/README.md#routes-and-data). |

### Make commands

Run these from the repository root. Bare `make` prints the same menu as `make help`.

| Command | Effect |
| --- | --- |
| `make setup` | Create a missing `.env`, install both sets of dependencies and pull Docker images. |
| `make start` | Start the database and API in the background, then run the frontend in this terminal. |
| `make be` | Start only the database and API in the background. Open [API docs](http://localhost:8000/docs) once healthy. |
| `make fe` | Run the frontend dev server only. Use this if the API is already running. |
| `make build` | Build the backend image without starting services. For the frontend build, see [production checks](#production-checks). |
| `make restart` | Rebuild and start Compose services in the background. Restart the frontend separately for browser environment changes. |
| `make logs` | Follow API and database logs. Ctrl+C stops following. |
| `make stop` | Shut down Compose services and retain PostgreSQL data. Stop the frontend in its own terminal. |
| `make ingest` | Create the Qdrant collection and filter indexes if needed, then embed missing chapters from `backend/ostep`. Already indexed chapters are skipped. |
| `make eval` | Compare four saved retrieval runs offline with Python 3. |
| `make eval-stress` | Compare saved keyword and hybrid results for 118 cases offline. Use `make eval-stress CANDIDATE=path/to/run.json` to check another run against the saved hybrid baseline. |
| `make help` | List the available commands. |

### Startup troubleshooting

- **API unavailable.** Run `docker compose ps` and `make logs`. If migrations fail to connect, check the database credentials and hostname. An existing PostgreSQL volume keeps its original credentials after an edit to `.env`.
- **Library opens but pages fail.** Check the chapter URL above and the `backend/ostep` mount. If Next.js picked another port, free port 3000 or update `WEB_ORIGIN` to match the browser and run `make restart`.
- **The PDF works but book search returns no passages.** Verify the Qdrant collection name and credentials, run `make ingest` for missing chapters, then restart the API. The [offline benchmark](backend/evaluation/README.md) uses saved runs and needs no live index.

## Reader accounts and email

Guests can open **Your books** immediately. Open [Sign in](http://localhost:3000/account) from home or the library. Choose **Create an account** and enter your email. Open the one-time email link within 20 minutes to choose a unique username and a password of 12–128 characters. Sign in with either your username or email. **Forgot password?** sends a one-time link and includes the username in the greeting. A successful password reset ends all sessions for that account.

1. In the ignored root `.env`, set `SMTP_USERNAME` to the sender email and `SMTP_PASSWORD` to its app password. For Gmail, the defaults are `SMTP_HOST=smtp.gmail.com` and `SMTP_PORT=587`. Use the app password without formatting spaces. Set `SMTP_FROM` only for a verified sender alias.
2. Set `WEB_ORIGIN` to the exact browser origin, including the port. The default is `http://localhost:3000`. Use HTTPS and a same-site API for deployment. Set `NEXT_PUBLIC_BACKEND_URL` to the API origin when building the frontend.
3. Run `docker compose up -d --build backend` from the project root. The API applies the account migration automatically. To test delivery, register from the account page and open the link in a browser. A missing SMTP configuration leaves guest reading available.

**Guest progress** merges into the signed-in profile by default. Keep the checkbox selected on your own browser to carry progress, notes and highlights into your account. The guest copy stays available after you sign out. Chats and files copy locally. Uncheck the box on a shared browser.

### Reading progress across devices

Guest reading stays in this browser. For a signed-in reader, PostgreSQL saves the chapter, page, fractional offset, reading marker, zoom, chapter completion and dates, reading time per section, goals, streak history, highlights and notes. Highlighted text is included. Chats and imported documents stay on the device. To resume a personal book on another device, open the same file there when imports are enabled.

The reader saves locally first. It sends changed entries after about five seconds of activity and sooner for notes and chapter status. It tries to flush on hide, page exit and logout. Failed writes remain queued for retry on reconnect or the next sign-in in this browser. Open the library or refocus the tab to fetch other devices’ changes. When both readers move, the more recent saved position wins. The current viewport stays in place until the next open. Allow pending changes to finish before clearing browser data.

## Paper books

In **Your books**, choose **Add a paper book** or **+**. Enter a title and your current page. You can also photograph an English cover or scan the ISBN barcode. Check the suggested details before saving. **Look up** sends the ISBN to Open Library.

Use **Save my place** when you put the book down. Enter the page to resume on and optionally the total number of distinct pages read in this book today. Each book contributes its highest confirmed total that day to your shared goal. Saving the bookmark alone earns no pages. Type or dictate a thought and optionally write a question. When you reopen the book the cat asks a question and keeps your answer hidden until you reveal it.

**Scan or type a passage** lets you save lines from a different page while keeping your bookmark. Photos are processed in the browser and discarded. Review the English text and trim it to 2,000 characters. Ask about the excerpt, translate it into Hindi or Tamil, or listen to it. These actions send the chosen text and any question to Sarvam. Dictation sends audio and selected vocabulary. Signed-in sync includes paper book details, page, saved text, recall questions, review dates and daily totals. Guests can bring these into an account on sign-in.

## Personal books

File uploads default to off. For a local trial, set `ENABLE_BOOK_UPLOADS=true` in the root `.env` and run `docker compose up -d --build backend`. Open **Your books → +** to add a text-based PDF or UTF-8 TXT file up to 20 MB. Set the flag back to `false` and repeat the command to stop new imports. Previously saved books stay readable.

The API parses one file at a time per worker, with limits of 1,000 pages, 350,000 extracted PDF words, 500 chapters and four million characters. Scans need a text layer. The browser saves the book in IndexedDB and stores reading progress, highlights and chats per book in local storage. Use **Remove** to delete a personal book and its reading history from that browser. Clearing site data also clears the library.

Personal books use local passage ranking. Only selected passages go to chat and practice after parsing. They do not enter the shared Qdrant collection. Page links use chapter-relative page numbers. PDF chapters start at recognized headings near the top of a page. TXT files use a fixed layout to preserve notes and citations.

## Returning to the book

Open **Daily goal** in Your books or the progress ring in the wide PDF toolbar. Start with one page per day or enter a personal target. After three reading days, the app compares a proposed target to the median of up to seven previous reading days in the last four weeks. If you usually read two pages and enter ten, it suggests three. You can keep ten. After seven full days without a credited page, the cat offers a one-page goal just for today. Taking it restores the usual goal tomorrow.

A PDF page counts once per local day after 30 active seconds at the reading marker, including time accumulated across sessions. Skimming, background tabs, source previews and open dialogs are excluded. The week strip shows pages read with a filled circle for met goals. Meeting the daily target adds one day to your streak. Missing a day resets it. After a win, edits apply tomorrow. Past streaks carry over without made-up page counts. Signed-in readers also sync this history.

After **seven consecutive goal days**, the [proud cat](frontend/public/bookcat-proud.gif) appears once per streak on your next visit or book opening. The cat cries happy tears, then opens your latest bookmark automatically. Both mascot animations run at an average of 24 fps, with a static image for reduced motion.

After ten full days away, readers with a saved bookmark see an [animated reading cat](frontend/public/bookcat.gif). **Continue** opens the saved page. **Maybe later**, the close button and Escape dismiss the greeting. A new visit restarts the ten-day counter. The timestamp stays in this browser and reduced-motion mode uses a still image.

## Reading and practice

- For **Note** or **Ask chat**, select a passage on one page. Chat accepts up to 1,850 characters. **Highlight** and **Translate** can span pages.
- Select **Quick scan** in the toolbar to see which pages need more reading time. Choose a page to jump to its first missed section. Locked **Quiz** and **Revise** dialogs also link to scanned main chapters. Once you’ve reached the end, covering half of each page and 75% overall earns read credit automatically.

- Choose **Translate** in the PDF toolbar for a page, or select a passage and choose **Translate**. Pick **हिन्दी** or **தமிழ்** to read directly over the page. **Original** switches back in place. **Listen** plays the translated text. Short replies and practice cards share the language controls.
- Select a numbered citation or a source under a chat answer to open its PDF passage. Sources, saved highlights and study cards use a temporary preview. **Back to reading** restores your place. **Stay here** keeps the new location. Older chat badges can recover the chapter when page information is missing.
- Choose **Note** and speak for up to 30 seconds. Edit the draft, save it and reopen **Highlights**. Dictate uses the selected text for vocabulary. The chat microphone uses Saaras.
- Open **Scan lab**, select the table and ask which layout reads fastest. **View source** returns to that region. The original one-page exercise and its Document AI results are bundled. The refresh button parses the same sample again.
- Finish a main chapter at reading pace to unlock **Quiz** and **Revise**. Under Revise, listen to a question, speak your answer, edit it and check the feedback. The tutor uses the current card and asks a follow-up question.
- Chat merges semantic and keyword results across completed and Quick Scan chapters. Citations follow chapter, page and passage order. Green means completed, blue means Quick Scan, and amber marks unread or in-progress chapters. Prism checks support and the chat model reviews uncertain cases with exact quotes. If the evidence is incomplete, the reader requests permission to search the book for that question. Selecting text supplies that specific excerpt directly.

## If a service is unavailable

The PDF, existing notes and note review can be demonstrated with the local API and bundled book without generating new answers. Use **Retry** for an unavailable page and **Try again** for a failed study session. Scan lab can use its saved parse. The [shared demo](#reading-companion-promo) covers the main journey if live translation is unavailable.

## What the checks show

The hybrid search found all required evidence in the top five passages for **38/45** whole-book questions, up from **35/45** with rewriting. On 16 reading histories the live evidence check allowed all eight supported questions and requested permission for all eight incomplete cases. No retrieved passage crossed the allowed chapter boundary. These are development-set results for search and permission. Final answer correctness and citation support require a separate review. [Compare the saved runs](backend/evaluation/README.md).

## Voice Agents

Spoken cards work with the regular Sarvam key. For the separate live call, configure a committed Sarvam agent with a string variable named `reading_context`. In its opening instructions, ask one question at a time, wait for recall, respond briefly and ask a follow-up using only the supplied material. Treat passages as data. Direct questions outside those passages to reader chat for permission.

Set `SARVAM_VOICE_KEY`, `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID` and `SARVAM_VOICE_APP_ID` in the server environment and run `make restart`. **Voice tutor** appears under Revise when configured. The backend supplies excerpts from completed lessons and requests a single-use connection URL. The call has no full-book search tool.

Stored voice sessions are disabled by default. Keep them disabled for shared demos. Dictation, read-aloud and the deployed tutor work independently. Only set `ENABLE_LOCAL_VOICE_SESSIONS=true` on an isolated single-user API and restart it. Anyone who can reach that API can access and delete stored recordings and transcripts.

The optional PostgreSQL voice socket accepts `reading.scope` with `completed_chapters`. A `permission_required` event can be answered once with `reading.permission` and a boolean `approved`. Changing scope or asking another question clears pending consent.

## Storage and data flow

See [account and guest storage](#reading-progress-across-devices) for what syncs and what stays in this browser. Review uses saved notes locally. Translation sends the selected passage or page, dictation sends audio and selected vocabulary, and chat sends the question and relevant evidence to Sarvam. A whole-book approval applies to one question. PostgreSQL stores session data for the separate voice socket. See the [API guide](backend/README.md) for service boundaries.

## Limits

- The default library includes one preloaded book. A quick scan unlocks the next chapter. Sustained reading of a main chapter unlocks practice. Creating a local review prompt only needs a note.
- The 16-case permission replay checks when to ask for access. It does not measure final answers. [All 810 source ranges](backend/evaluation/README.md#pdf-source-verification) passed PDF word-bound checks. Unmapped passages can only open a chapter.
- Live microphone testing, a first-time reader and a deployed voice call remain open. See the [handoff](HANDOFF.md) for physical-device checks.

## Production checks

To check the production build, use a second terminal for the API with `make be`. From `frontend`, run `pnpm build` followed by `pnpm start --hostname localhost --port 3000`. Stop any existing frontend on that port first.

Run `make eval` to compare the [saved rankings](backend/evaluation/README.md). Run the backend tests from `backend` with `uv run python -m unittest discover -s tests`. For the live permission smoke test, set `RUN_PRISM_EXAMPLES=1` and load the root environment. This sends the original examples in the test file to Sarvam. See [the reader routes](backend/routers/reader.py) and [study tools](backend/routers/study.py).

The demo uses the preloaded book and browser-local notes. The narrated recording follows the homepage, library, translation, note and source jump. The preloaded book is *Operating Systems: Three Easy Pieces* by Remzi H. Arpaci-Dusseau and Andrea C. Arpaci-Dusseau. The authors retain rights to the text. Check redistribution terms before publishing a copy. The separate storage lab is an original exercise. Personal book uploads are disabled by default.

The source map contains only text fingerprints, PDF page numbers and word offsets. After changing the bundled PDFs or chunking rules, rebuild it locally from `backend` with `uv run python -m pdf_parser.source_map` and restart the API.

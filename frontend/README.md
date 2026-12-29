# Reading Companion frontend

The Next.js reader opens a preloaded book, keeps notes in the browser and links chat evidence back to PDF words. See the [product guide](../README.md) and the [75-second demo](https://drive.google.com/file/d/1XOvQqgxv9k-VEEaBIFhcWhuaHI1D9mxN/view?usp=sharing).

## Development

Follow the [initial setup](../README.md#run-locally) before starting the API with `make be` from the repository root. From this directory use the pnpm version in [package.json](package.json).

```sh
pnpm install
pnpm dev
```

Open [the homepage](http://localhost:3000). The default API address is `http://localhost:8000`. To override it, set `NEXT_PUBLIC_BACKEND_URL` in `frontend/.env.local` before running dev or building. The root Compose environment configures the server separately. The API allows the localhost frontend origin. For deployment, configure the deployed origin and HTTPS for microphone access.

Dev and build copy the English OCR model and worker from installed dependencies into `public/paper-ocr`. The browser loads them on the first cover or passage scan.

## Reader walkthrough

- Add a paper book from **Your books**. Save a bookmark and one thought, reopen it and reveal the cat’s prompt. Save a passage from another page and check that the bookmark stays put.
- Select text and save a **Note**. Open **Highlights → Review my highlights** for local recall. Notes without any text are skipped. Reveal the quote, open it in the PDF, then return to the original position.
- Open two source links in one answer. Each should show a chapter, page and marked words when the source has word offsets. **Back to reading** returns to the first bookmark. A temporary preview skips progress writes.
- Translate a long passage into Hindi and Tamil. Scroll inside the overlay to the final line. Play **Listen**, change language and close the overlay. Check that playback stops and the original reading position returns.
- Try **Quiz** before chapter completion, after a quick scan and after sustained reading. The locked state offers local note review. A failed study request offers a retry.

## Checks

```sh
pnpm exec tsc --noEmit
pnpm lint
node --experimental-strip-types --test lib/*.test.mjs
pnpm build
pnpm start --hostname localhost --port 3000
```

Saved browser data is specific to the browser and origin. Use a separate browser profile for first-use testing. The optional Voice Agents button requires a [configured deployment](../README.md#voice-agents).

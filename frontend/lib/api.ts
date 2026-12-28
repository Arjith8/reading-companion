import { searchableInChat } from "./chat";
import { loadProgress } from "./storage";
import { sample, selectExcerpts, type Book } from "./book";
import type { ChunkSource, Reply } from "./types";

export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

export async function fetchAssistantReply(
  book: Book,
  prompt: string,
  focusChapterId?: number,
  passage?: { page: number; text: string; from: number; to: number },
  onToken?: (token: string) => void,
  onSources?: (sources: ChunkSource[]) => void,
  signal?: AbortSignal,
  fullBook = false,
): Promise<Reply> {
  const body: Record<string, unknown> = { query: prompt, top_k: 5 };
  body.book_title = book.title;
  const parts = loadProgress(book.id, book.parts);
  const eligible = parts.map(part => ({
    ...part, chapters: part.chapters.filter(searchableInChat),
  }));
  // This wire field carries the chat allowlist. Study requests still require completion.
  body.completed_chapters = book.id === sample.id
    ? eligible.flatMap(part => part.chapters).map(ch => ch.slug).filter(Boolean)
    : [];
  body.full_book = fullBook;
  const chapter = book.parts.flatMap((part) => part.chapters)
    .find((item) => item.id === focusChapterId);
  if (!fullBook && passage && chapter) {
    body.excerpts = [{
      chapter_num: chapter.id,
      chapter_title: chapter.title,
      section: `Page ${passage.page}`,
      content: passage.text,
    }];
  } else if (book.id !== sample.id) {
    const local = fullBook ? book : { ...book, parts: eligible };
    const passages = selectExcerpts(local, prompt, fullBook ? undefined : focusChapterId);
    if (!passages.length) return { content: "No passages found.", sources: [], needsPermission: !fullBook };
    body.excerpts = passages;
  } else if (!fullBook && chapter) {
    body.chapter_slug = chapter.slug;
  }

  const response = await fetch(`${BACKEND_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`Chat request failed: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let content = "";
  let sources: ChunkSource[] = [];
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
      const raw = line.slice(6);
      try {
        const event = JSON.parse(raw);
        if (event.type === "permission_required") {
          return { content: "", sources: [], needsPermission: true };
        }
        if (event.type === "metadata") {
          sources = (event.sources ?? []).map((source: ChunkSource) =>
            passage && !fullBook ? {
              ...source, page: passage.page, word_start: passage.from, word_end: passage.to,
            } : source
          );
          onSources?.(sources);
        } else if (event.token) {
          content += event.token;
          onToken?.(event.token);
        }
      } catch {
        // malformed SSE line — skip
      }
    }
  }

  if (!content) throw new Error("No response received.");
  return { content, sources };
}

export async function transcribeAudio(blob: Blob, signal?: AbortSignal, context?: string): Promise<string> {
  const form = new FormData();
  const extension = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
  form.append("audio", blob, `recording.${extension}`);

  if (context) form.append("context", context.slice(0, 3000));
  const route = context ? "/reader/dictate" : "/transcribe";
  const response = await fetch(BACKEND_URL + route, {
    method: "POST",
    body: form,
    signal,
  });

  if (!response.ok) {
    throw new Error(`Transcription failed: ${response.status}`);
  }

  const data = await response.json();
  return data.transcript as string;
}

export async function synthesizeSpeech(
  text: string,
  languageCode = "en-IN",
): Promise<Blob> {
  const response = await fetch(`${BACKEND_URL}/transcribe/speak`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language_code: languageCode }),
  });
  if (!response.ok) {
    throw new Error(`Speech synthesis failed: ${response.status}`);
  }
  return response.blob();
}

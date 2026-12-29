import { searchableInChat } from "./chat";
import { completedChapters } from "./storage";
import { parts } from "./chapters";
import type { Chapter, ChunkSource, Part, StudyMode } from "./types";

export interface Book {
  pdf?: Blob;
  renderPage?: (number: number, signal: AbortSignal) => Promise<string>;
  id: string;
  title: string;
  author: string;
  description: string;
  parts: Part[];
}

export const sample: Book = {
  id: "sample",
  title: "Operating Systems: Three Easy Pieces",
  author: "Remzi and Andrea Arpaci-Dusseau",
  description: "How an operating system shares a processor, coordinates threads, and keeps files safe when a machine crashes.",
  parts,
};

export const ostepUrl = "https://pages.cs.wisc.edu/~remzi/OSTEP/";

export function suggestions(allChapters: Chapter[]) {
  const chapters = allChapters.filter(searchableInChat);
  const first = chapters[0];
  if (!first) return [
    "How does this book introduce its main subject?",
    "What concepts does the book cover?",
  ];
  return [
    `What is the main idea of ${first.title}?`,
    `Explain the key terms in ${first.title}.`,
    "How do the chapters I’ve read or skimmed connect?",
    `Give me an example from ${first.title}.`,
  ];
}

type Passage = Omit<ChunkSource, "chapter_slug" | "score"> & { content: string };

// Keep citations on one page with the same word indices as the selection layer.
function* chapterPassages(chapter: Chapter): Generator<Passage> {
  for (const [index, page] of (chapter.pages ?? []).entries()) {
    let start = 0;
    while (start < page.words.length) {
      let end = start;
      let content = "";
      while (end < page.words.length) {
        const word = page.words[end][0];
        if (content.length + word.length + 1 > 2800) break;
        content += (content ? " " : "") + word;
        end++;
      }
      if (content) yield {
        chapter_num: chapter.id, chapter_title: chapter.title, section: `Page ${index + 1}`,
        page: index + 1, word_start: start, word_end: end - 1, content,
      };
      start = Math.max(start + 1, end);
    }
  }
}

export function selectExcerpts(book: Book, query: string, focusId?: number) {
  const question = query.toLowerCase();
  const terms = new Set(question.match(/[\p{L}\p{N}]{3,}/gu));
  const passages: (Passage & { score: number })[] = [];
  for (const chapter of book.parts.flatMap((part) => part.chapters)) {
    if (focusId != null && chapter.id !== focusId) continue;
    const title = chapter.title.toLowerCase();
    for (const passage of chapterPassages(chapter)) {
      const lower = passage.content.toLowerCase();
      let score = question.includes(title) ? 10 : 0;
      for (const term of terms) {
        if (lower.includes(term)) score++;
      }
      // Keep only the five best matches while scanning large books.
      if (passages.length === 5 && score <= passages[4].score) continue;
      passages.push({ ...passage, score });
      passages.sort((a, b) => b.score - a.score);
      if (passages.length > 5) passages.pop();
    }
  }
  return passages;
}

// Sample a bounded set in the browser so practice never queries the sample index.
export function practiceRequest(book: Book, mode: StudyMode) {
  const completed = completedChapters(book).filter(isLesson);
  if (book.id === sample.id) {
    return { mode, completed: completed.map(({ slug, finished_at }) => ({ slug, finished_at })) };
  }
  const candidates = mode === "quiz" ? completed : completed.reverse();
  const excerpts = [];
  for (const chapter of candidates) {
    const passages = Array.from(chapterPassages(chapter));
    while (passages.length && excerpts.length < 3) {
      const pick = Math.floor(Math.random() * passages.length);
      excerpts.push(passages.splice(pick, 1)[0]);
    }
    if (excerpts.length === 3) break;
  }
  return { mode, excerpts };
}

export function isLesson(ch: Chapter) {
  return ch.slug && ch.slug !== "intro" && !/(^|[-_])(dialogue|preface|contents|foreword|toc|appendix|dedication|glossary|index|prologue)([-_]|$)/i.test(ch.slug);
}

import { completedChapters } from "./storage";
import { parts } from "./chapters";
import type { Part } from "./types";

export interface Book {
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

export function suggestions(book: Book) {
  const chapters = completedChapters(book);
  const first = chapters[0];
  if (!first) return [
    "How does this book introduce its main subject?",
    "What concepts does the book cover?",
  ];
  return [
    `What is the main idea of ${first.title}?`,
    `Explain the key terms in ${first.title}.`,
    "How do my completed chapters connect?",
    `Give me an example from ${first.title}.`,
  ];
}

// Rank short passages locally so only excerpts from the selected book go to chat.
export function selectExcerpts(book: Book, query: string, focusId?: number) {
  const question = query.toLowerCase();
  const terms = new Set(question.match(/[\p{L}\p{N}]{3,}/gu));
  const passages = [];
  for (const chapter of book.parts.flatMap((part) => part.chapters)) {
    if (focusId != null && chapter.id !== focusId) continue;
    const text = chapter.text ?? "";
    const title = chapter.title.toLowerCase();
    for (let start = 0; start < text.length; start += 2200) {
      // Keep a UTF-16 character pair together at each passage boundary.
      const from = /[\uDC00-\uDFFF]/.test(text.charAt(start)) ? start - 1 : start;
      const content = text.slice(from, start + 2400).replace(/[\uD800-\uDBFF]$/, "");
      const lower = content.toLowerCase();
      let score = question.includes(title) ? 10 : 0;
      for (const term of terms) {
        if (lower.includes(term)) score++;
      }
      passages.push({ chapter_num: chapter.id, chapter_title: chapter.title, content, score });
    }
  }
  return passages.sort((a, b) => b.score - a.score).slice(0, 5);
}

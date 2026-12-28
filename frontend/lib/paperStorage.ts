import { useEffect, useState } from "react";
import { profileKey, profileStorage } from "./profile";
import type { PaperBook } from "./paper";

const prefix = "reading:paper:";
export function readPaper(id: string): PaperBook | null {
  const value = profileStorage.getItem(prefix + id);
  if (!value) return null;
  const book: PaperBook = JSON.parse(value);
  return book.deleted ? null : book;
}

export function savePaper(id: string, book: PaperBook) {
  profileStorage.setItem(prefix + id, JSON.stringify(book));
  window.dispatchEvent(new Event("paper-books"));
}

export function allPaperBooks() {
  const start = profileKey(prefix);
  return Object.keys(localStorage)
    .filter(key => key.startsWith(start))
    .flatMap(key => {
      const id = key.slice(start.length);
      const book = readPaper(id);
      // Keep deletion markers in storage for offline merges, away from the visible library.
      return book ? [{ id, ...book, notes: book.notes.filter(n => n.quote || n.note) }] : [];
    })
    .sort((a, b) => b.savedAt - a.savedAt);
}

export function usePaperBooks() {
  const [books, setBooks] = useState<ReturnType<typeof allPaperBooks>>();
  const [problem, setProblem] = useState("");
  useEffect(() => {
    function refresh() {
      try {
        setBooks(allPaperBooks());
        setProblem("");
      } catch {
        setProblem("Allow browser storage to open your paper books.");
      }
    }
    refresh();
    const events = ["storage", "reader-updated", "paper-books"];
    for (const event of events) window.addEventListener(event, refresh);
    return () => {
      for (const event of events) window.removeEventListener(event, refresh);
    };
  }, []);
  return { books, problem };
}

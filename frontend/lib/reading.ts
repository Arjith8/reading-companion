import { profileStorage } from "@/lib/profile";
import type { Book } from "./book";

export interface Position {
  savedAt?: number;
  chapter: number;
  page: number;
  offset: number;
  // Older positions used the top of the viewport as their anchor.
  marker?: number;
  end?: boolean;
  zoom?: number;
}

export interface Highlight {
  chapter: number;
  page: number;
  from: number;
  to: number;
  text: string;
  note?: string;
}

export function readingData<T>(book: Pick<Book, "id">, key: "position" | "highlights" | `pace:${number}`, fallback: T): T {
  try {
    const raw = profileStorage.getItem(`reading:${book.id}:${key}`);
    return raw ? JSON.parse(raw) ?? fallback : fallback;
  } catch {
    return fallback;
  }
}

export function saveReading(book: Book, key: "position" | "highlights" | `pace:${number}`, data: Position | Highlight[] | number[]) {
  try {
    profileStorage.setItem(`reading:${book.id}:${key}`, JSON.stringify(key === "position" ? { ...data, savedAt: Date.now() } : data));
  } catch {
    return false;
  }
  return true;
}

export function lastPosition(book: Book): Position {
  const saved = readingData<Position | null>(book, "position", null);
  const chapters = book.parts.flatMap((part) => part.chapters);
  if (saved && chapters.some((ch) => ch.id === saved.chapter)) return saved;
  return { chapter: chapters[0].id, page: 1, offset: 0 };
}

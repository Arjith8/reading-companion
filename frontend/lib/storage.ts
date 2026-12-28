import { profileStorage } from "@/lib/profile";
import type { Book } from "./book";
import type { ChapterStatus, Conversation, Part } from "./types";

// Keep existing sample readers' history and progress under the original keys.
function storageKey(id: string, key: "conversations" | "progress" | "finishedAt") {
  return id === "sample" ? `ostep_${key}` : `reading:${id}:${key}`;
}

// ── Conversations ────────────────────────────────────────────────────────────

export function loadConversations(id: string): Conversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = profileStorage.getItem(storageKey(id, "conversations"));
    return raw ? (JSON.parse(raw) as Conversation[]) : [];
  } catch {
    return [];
  }
}

export function saveConversations(id: string, conversations: Conversation[]): void {
  if (typeof window === "undefined") return;
  profileStorage.setItem(storageKey(id, "conversations"), JSON.stringify(conversations));
}

// ── Chapter progress ─────────────────────────────────────────────────────────

type ProgressMap = Record<number, ChapterStatus>;

export function loadProgress(id: string, parts: Part[]): Part[] {
  if (typeof window === "undefined") return parts;
  try {
    const raw = profileStorage.getItem(storageKey(id, "progress"));
    if (!raw) return parts;
    const map = JSON.parse(raw) as ProgressMap;
    return parts.map((part) => ({
      ...part,
      chapters: part.chapters.map((ch) => ({
        ...ch,
        status: map[ch.id] ?? "not-started",
      })),
    }));
  } catch {
    return parts;
  }
}

function finishTimes(id: string): Record<number, number> {
  try {
    return JSON.parse(profileStorage.getItem(storageKey(id, "finishedAt")) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

export function completedChapters(book: Book) {
  const times = finishTimes(book.id);
  return loadProgress(book.id, book.parts)
    .flatMap((part) => part.chapters)
    .flatMap((ch) => ch.status === "completed" && ch.slug
      ? [{ ...ch, slug: ch.slug, finished_at: times[ch.id] ?? 0 }]
      : [])
    .sort((a, b) => b.finished_at - a.finished_at);
}

export function saveProgress(id: string, map: ProgressMap): void {
  if (typeof window === "undefined") return;
  const times = finishTimes(id);
  const previous = JSON.parse(profileStorage.getItem(storageKey(id, "progress")) ?? "{}");
  const now = Date.now();
  for (const [key, status] of Object.entries(map)) {
    const chapter = Number(key);
    if (status !== "completed") delete times[chapter];
    else if (times[chapter] == null) {
      // Leave legacy completions undated rather than treating them as fresh reads.
      times[chapter] = previous[chapter] === "completed" ? 0 : now;
    }
  }
  profileStorage.setItem(storageKey(id, "finishedAt"), JSON.stringify(times));
  profileStorage.setItem(storageKey(id, "progress"), JSON.stringify(map));
  window.dispatchEvent(new Event("reading-progress"));
}

export function buildProgressMap(loadedParts: Part[]): ProgressMap {
  const map: ProgressMap = {};
  for (const part of loadedParts) {
    for (const ch of part.chapters) {
      map[ch.id] = ch.status;
    }
  }
  return map;
}

/**
 * Directly sets one chapter's status in profileStorage without needing the
 * full parts tree in memory (used by ChatShell for @complete).
 */
export function markChapterStatus(
  id: string, chapterId: number, status: ChapterStatus, fromReader = false,
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = profileStorage.getItem(storageKey(id, "progress"));
    const map: ProgressMap = raw ? (JSON.parse(raw) as ProgressMap) : {};
    if (map[chapterId] === status || (fromReader && map[chapterId] === "completed")) return;
    if (fromReader && map[chapterId] === "quick-scan" && status === "in-progress") return;
    map[chapterId] = status;
    saveProgress(id, map);
  } catch {
    // ignore
  }
}

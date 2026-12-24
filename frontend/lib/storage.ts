import { parts } from "./chapters";
import type { ChapterStatus, Conversation, Part } from "./types";

const KEYS = {
  conversations: "ostep_conversations",
  progress: "ostep_progress",
} as const;

// ── Conversations ────────────────────────────────────────────────────────────

export function loadConversations(): Conversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEYS.conversations);
    return raw ? (JSON.parse(raw) as Conversation[]) : [];
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.conversations, JSON.stringify(conversations));
}

// ── Chapter progress ─────────────────────────────────────────────────────────

type ProgressMap = Record<number, ChapterStatus>;

export function loadProgress(): Part[] {
  if (typeof window === "undefined") return parts;
  try {
    const raw = localStorage.getItem(KEYS.progress);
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

export function saveProgress(map: ProgressMap): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.progress, JSON.stringify(map));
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
 * Directly sets one chapter's status in localStorage without needing the
 * full parts tree in memory (used by ChatShell for @complete).
 */
export function markChapterStatus(chapterId: number, status: ChapterStatus): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(KEYS.progress);
    const map: ProgressMap = raw ? (JSON.parse(raw) as ProgressMap) : {};
    map[chapterId] = status;
    localStorage.setItem(KEYS.progress, JSON.stringify(map));
  } catch {
    // ignore
  }
}

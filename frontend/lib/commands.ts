import { parts } from "./chapters";
import type { Chapter } from "./types";

// ── Command registry ──────────────────────────────────────────────────────────

export type CommandName = "complete" | "load";

export interface CommandDef {
  name: CommandName;
  description: string;
}

export const COMMANDS: CommandDef[] = [
  { name: "complete", description: "Mark the loaded chapter as completed" },
  { name: "load",     description: "Load a chapter into focus for RAG search" },
];

// ── Parsing helpers ───────────────────────────────────────────────────────────

/**
 * Returns the command token at the very start of the draft if the user is
 * currently typing a command (i.e. draft starts with "@" and contains no
 * whitespace yet, OR the entire draft IS a fully-typed command with no args).
 *
 * Returns null if the draft doesn't look like a command invocation.
 */
export function parseCommandToken(draft: string): string | null {
  if (!draft.startsWith("@")) return null;
  // Only active while there's no space (user is still typing the command name)
  if (draft.includes(" ")) return null;
  return draft.slice(1); // the part after "@"
}

/**
 * Returns the matched command if the draft is exactly "@<command>" or
 * "@<command> " (with optional trailing content for @load).
 */
export function matchCommand(draft: string): CommandName | null {
  const trimmed = draft.trimStart();
  if (!trimmed.startsWith("@")) return null;
  const [token] = trimmed.slice(1).split(/\s+/);
  const found = COMMANDS.find((c) => c.name === token.toLowerCase());
  return found ? found.name : null;
}

/** True while the user is in the argument position of @load (after the space). */
export function isLoadArgPhase(draft: string): boolean {
  return /^@load\s/i.test(draft);
}

// ── Chapter search for @load ──────────────────────────────────────────────────

export const allChapters: Chapter[] = parts.flatMap((p) => p.chapters);

/**
 * Finds chapters matching `query` (case-insensitive).
 * Matches by: chapter number prefix, or title substring.
 * Returns them in book order.
 */
export function searchChapters(query: string): Chapter[] {
  if (!query) return allChapters;
  const q = query.toLowerCase().trim();
  return allChapters.filter((ch) => {
    // Match chapter number by prefix: "1" matches 10-19, "4" matches 4
    if (/^\d+$/.test(q) && String(ch.id).startsWith(q)) return true;
    // Match title substring
    return ch.title.toLowerCase().includes(q);
  });
}

/**
 * Extracts the chapter argument from an @load draft, e.g.:
 *   "@load Pro" → "Pro"
 *   "@load " → ""
 */
export function loadArg(draft: string): string {
  const match = /^@load\s(.*)/i.exec(draft);
  return match ? match[1] : "";
}

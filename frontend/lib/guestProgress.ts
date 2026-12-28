import { mergePaper } from "./paper";
import { saveProfileValue } from "./profile";
import { copyGuestBooks } from "./personalBooks";
import { mergePlans, streakKey, lastVisitKey } from "./returnVisit";
import type { ChapterStatus, Conversation } from "./types";

const rank: ChapterStatus[] = ["not-started", "in-progress", "quick-scan", "completed"];

export function combine(key: string, guest: string, saved: string | null, base?: string | null) {
  if (!saved || saved === guest) return guest;
  const before = JSON.parse(saved);
  const incoming = JSON.parse(guest);
  if (key.startsWith("reading:paper:")) return JSON.stringify(mergePaper(incoming, before));
  if (key === streakKey) return JSON.stringify(mergePlans(incoming, before));
  if (key === lastVisitKey) return String(Math.max(Number(guest), Number(saved)));
  if (key.endsWith(":position")) return (incoming.savedAt ?? 0) >= (before.savedAt ?? 0) ? guest : saved;
  if (base && base !== "null" && (key.endsWith("progress") || key.endsWith("finishedAt"))) {
    const original = JSON.parse(base);
    for (const chapter of new Set([...Object.keys(original), ...Object.keys(incoming)])) {
      if (incoming[chapter] === original[chapter]) continue;
      if (before[chapter] === original[chapter]) before[chapter] = incoming[chapter];
      else if (key.endsWith("progress") && rank.indexOf(incoming[chapter]) > rank.indexOf(before[chapter])) {
        before[chapter] = incoming[chapter];
      }
    }
  } else if (key.endsWith("progress")) {
    for (const [chapter, status] of Object.entries(incoming as Record<string, ChapterStatus>)) {
      if (rank.indexOf(status) > rank.indexOf(before[chapter])) before[chapter] = status;
    }
  } else if (key.endsWith("finishedAt") || key.includes(":pace:")) {
    for (const [index, value] of Object.entries(incoming as Record<string, number>)) {
      before[index] = Math.max(before[index] ?? 0, value);
    }
  } else if (key.endsWith(":highlights")) {
    // Preserve independent additions and deletions from both devices.
    const original = new Set((JSON.parse(base ?? "null") ?? []).map((item: unknown) => JSON.stringify(item)));
    const local = new Set<string>(incoming.map((item: unknown) => JSON.stringify(item)));
    const remote = new Set<string>(before.map((item: unknown) => JSON.stringify(item)));
    const merged = Array.from(new Set([...remote, ...local])).filter(mark =>
      !original.has(mark) || (local.has(mark) && remote.has(mark))
    );
    return JSON.stringify(merged.map(mark => JSON.parse(mark)));
  } else if (key.endsWith("conversations")) {
    for (const chat of incoming as Conversation[]) {
      const previous = before.find((item: Conversation) => item.id === chat.id);
      if (!previous) before.push(chat);
      else {
        const ids = new Set(previous.messages.map((message: { id: string }) => message.id));
        previous.messages.push(...chat.messages.filter(message => !ids.has(message.id)));
      }
    }
  }
  return JSON.stringify(before);
}

function guestKeys() {
  return Object.keys(localStorage).filter(key => key.startsWith("reading:") || key.startsWith("ostep_"));
}

export async function bringGuestProgress(id: string) {
  const prefix = `account:${id}:`;
  const marker = prefix + "guest-snapshot";
  const previous = JSON.parse(localStorage.getItem(marker) ?? "{}");
  const snapshot: Record<string, string> = {};
  // Do not re-import a removed highlight or rewind the bookmark on subsequent sign-ins.
  for (const key of guestKeys()) {
    const value = localStorage.getItem(key);
    if (!value) continue;
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    const fingerprint = Array.from(new Uint8Array(hash)).join(".");
    snapshot[key] = fingerprint;
    if (previous[key] === fingerprint) continue;
    const target = prefix + key;
    saveProfileValue(prefix, key, combine(key, value, localStorage.getItem(target)));
  }
  await copyGuestBooks(id);
  localStorage.setItem(marker, JSON.stringify(snapshot));
}

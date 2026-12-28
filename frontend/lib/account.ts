import { BACKEND_URL } from "./api";

export interface Account {
  id: string;
  username: string;
  email: string;
}

export async function accountRequest<T>(path: string, body?: Record<string, unknown>, keepalive = false): Promise<T> {
  const response = await fetch(`${BACKEND_URL}/auth/${path}`, {
    method: body ? "POST" : "GET",
    credentials: "include",
    cache: "no-store",
    keepalive,
    headers: body ? { "Content-Type": "application/json", "X-Reader-Request": "1" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => { throw new Error("The account service is unavailable. Please try again."); });
  if (!response.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : "Check the fields and try again.");
  }
  return data;
}

export function switchReader(destination = "/books") {
  // Other open tabs must remount their reader before writing to a new profile.
  try {
    localStorage.setItem("reader-session", crypto.randomUUID());
  } catch {
    // Session cookies still work when persistent storage is restricted.
  }
  window.location.replace(destination);
}

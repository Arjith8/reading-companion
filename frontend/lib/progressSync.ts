import { accountRequest } from "./account";
import { combine } from "./guestProgress";
import { progressKey } from "./profile";

interface Delta {
  revision: number;
  changes: Record<string, string>;
}

export type SyncStatus = "saved" | "pending" | "offline" | "blocked";

function apply(prefix: string, sent: Record<string, string>, result: Delta) {
  const changed = [];
  for (const [key, remote] of Object.entries(result.changes)) {
    if (!progressKey.test(key)) continue;
    const target = prefix + key;
    const pending = prefix + "pending:" + key;
    const current = localStorage.getItem(target);
    const base = localStorage.getItem(pending);
    const merged = current && base ? combine(key, current, remote, base) : remote;
    if (merged !== current) {
      localStorage.setItem(target, merged);
      changed.push(key);
    }
    if (merged === remote) localStorage.removeItem(pending);
    else localStorage.setItem(pending, remote);
  }
  for (const [key, value] of Object.entries(sent)) {
    if (key in result.changes) continue; // A conflict stays queued until merged.
    const pending = prefix + "pending:" + key;
    if (localStorage.getItem(prefix + key) === value) localStorage.removeItem(pending);
    else localStorage.setItem(pending, value);
  }
  localStorage.setItem(prefix + "revision", String(result.revision));
  if (changed.length) {
    window.dispatchEvent(new CustomEvent("reader-updated", { detail: changed }));
    window.dispatchEvent(new Event("reading-progress"));
    window.dispatchEvent(new Event("reading-goal"));
  }
}

// The local copy is the outbox. Only dirty keys are sent; failed writes survive restarts.
export function startSync(accountId: string, report: (status: SyncStatus) => void) {
  const prefix = `account:${accountId}:`;
  const cursor = prefix + "revision";
  const pending = prefix + "pending:";
  let running: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  function pendingKeys() {
    return Object.keys(localStorage).filter(key => key.startsWith(pending))
      .map(key => key.slice(pending.length)).filter(key => progressKey.test(key));
  }

  function schedule(delay: number) {
    if (closed || timer) return;
    timer = setTimeout(() => { timer = undefined; void sync(); }, delay);
  }

  async function exchange(pull: boolean, leaving: boolean) {
    const version = localStorage.getItem(cursor);
    const revision = Number(version ?? 0);
    // Existing signed-in profiles may predate the first server sync.
    const keys = version === null ? Object.keys(localStorage)
      .filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length)).filter(key => progressKey.test(key))
      : pendingKeys();
    if (!keys.length && !pull) return;
    const changes: Record<string, string> = {};
    for (const key of keys) {
      const raw = localStorage.getItem(prefix + key);
      if (!raw) continue;
      if (!localStorage.getItem(pending + key)) localStorage.setItem(pending + key, "null");
      changes[key] = raw;
    }

    const result = await accountRequest<Delta>("progress", { account_id: accountId, revision, changes }, leaving);
    // Another tab may already have applied a newer revision to this browser profile.
    if (closed) return;
    if (localStorage.getItem(cursor) !== version) {
      if (pendingKeys().length) schedule(800);
      return;
    }
    apply(prefix, changes, result);
    if (pendingKeys().length) {
      report("pending");
      schedule(800);
    } else report("saved");
  }

  function sync(pull = false, leaving = false) {
    if (closed || running) return running;
    clearTimeout(timer);
    timer = undefined;
    running = exchange(pull, leaving).catch((error) => {
      if (closed) return;
      if (error instanceof TypeError || !navigator.onLine) {
        report("offline");
        schedule(30000);
      } else report("blocked");
    }).finally(() => { running = undefined; });
    return running;
  }

  function dirty(event: Event) {
    const key = (event as CustomEvent<string>).detail;
    report("pending");
    const urgent = key.endsWith("progress") || key.endsWith("highlights");
    if (urgent) {
      clearTimeout(timer);
      timer = undefined;
    }
    schedule(urgent ? 700 : 5000);
  }
  function refresh() {
    if (!document.hidden) void sync(true);
  }
  function leave() {
    // Reader pagehide handlers persist the last scroll position first.
    queueMicrotask(() => { void sync(false, true); });
  }
  function visibility() {
    if (document.hidden) leave();
    else refresh();
  }
  window.addEventListener("reader-dirty", dirty);
  window.addEventListener("reader-refresh", refresh);
  window.addEventListener("online", refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", visibility);
  return {
    ready: sync(true),
    async flush() {
      if (running) await running;
      await sync();
    },
    stop() {
      closed = true;
      clearTimeout(timer);
      window.removeEventListener("reader-dirty", dirty);
      window.removeEventListener("reader-refresh", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", visibility);
    },
  };
}

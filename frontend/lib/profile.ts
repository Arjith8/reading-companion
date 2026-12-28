// Set once before mounting the reader. Keep the original keys for guests.
let prefix = "";

export function setProfile(accountId?: string) {
  prefix = accountId ? `account:${accountId}:` : "";
}

export function profileKey(key: string) {
  return prefix + key;
}

export const progressKey = /^(?:ostep_(?:progress|finishedAt)|reading:(?:streak|lastVisit|paper:[a-f0-9]{32})|reading:(?:sample|[a-f0-9]{64}):(?:position|highlights|pace:\d+|progress|finishedAt))$/;

export function saveProfileValue(prefix: string, key: string, value: string) {
  const previous = localStorage.getItem(prefix + key);
  if (previous === value) return;
  if (prefix && progressKey.test(key)) {
    const pending = prefix + "pending:" + key;
    // Remember the base of an offline edit, so a concurrent deletion can be distinguished
    // from a new highlight. A failed request leaves this marker in place across reloads.
    if (!localStorage.getItem(pending)) {
      const base = key.endsWith(":highlights") || key.endsWith("progress") || key.endsWith("finishedAt");
      localStorage.setItem(pending, base && previous ? previous : "null");
    }
    localStorage.setItem(prefix + key, value);
    window.dispatchEvent(new CustomEvent("reader-dirty", { detail: key }));
  } else {
    localStorage.setItem(prefix + key, value);
  }
}

export const profileStorage = {
  getItem(key: string) {
    return localStorage.getItem(profileKey(key));
  },
  setItem(key: string, value: string) {
    saveProfileValue(prefix, key, value);
  },
};

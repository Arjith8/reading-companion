"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { accountRequest, type Account } from "@/lib/account";
import { startSync, type SyncStatus } from "@/lib/progressSync";
import { setProfile } from "@/lib/profile";

const Flush = createContext<() => Promise<void> | undefined>(() => undefined);
export const useFlush = () => useContext(Flush);
const Status = createContext<SyncStatus>("saved");
export const useSyncStatus = () => useContext(Status);

const Session = createContext<Account | null | undefined>(undefined);
export const useAccount = () => useContext(Session);

export default function ReaderSession({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ReturnType<typeof startSync>>();
  const [account, setAccount] = useState<Account | null>();
  const [status, report] = useState<SyncStatus>("saved");
  useEffect(() => {
    let closed = false;
    let sync: ReturnType<typeof startSync> | undefined;
    function changed(event: StorageEvent) {
      if (event.key === "reader-session") window.location.reload();
    }
    window.addEventListener("storage", changed);
    async function ready(user: Account | null) {
      if (closed) return;
      setProfile(user?.id);
      if (user) {
        sync = startSync(user.id, report);
        setActive(sync);
        // Hydrate before the reader captures its initial position. Fall back to
        // cached progress on a slow network without discarding pending edits.
        await Promise.race([sync.ready, new Promise(resolve => setTimeout(resolve, 2500))]);
      }
      if (!closed) setAccount(user);
    }
    accountRequest<Account | null>("me").then(ready, () => ready(null));
    return () => {
      closed = true;
      sync?.stop();
      window.removeEventListener("storage", changed);
    };
  }, []);

  return (
    <Session.Provider value={account}>
      <Flush.Provider value={() => active?.flush()}>
        <Status.Provider value={status}>{children}</Status.Provider>
      </Flush.Provider>
    </Session.Provider>
  );
}

// Wait for the profile only where a component reads or writes browser data.
export function ProfileReady({ children }: { children: ReactNode }) {
  if (useAccount() === undefined) return <p role="status" className="m-auto p-6 text-sm">Opening your library…</p>;
  return children;
}

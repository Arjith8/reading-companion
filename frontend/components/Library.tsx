"use client";

import { useAccount, useSyncStatus } from "./ReaderSession";
import PaperLibrary from "./paper/PaperLibrary";
import ReadingGoal from "./ReadingGoal";
import PersonalLibrary from "./PersonalLibrary";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRightIcon, BookOpenIcon, PlusIcon } from "@/components/ui/icons";
import { ostepUrl, sample } from "@/lib/book";
import { readingData, type Position } from "@/lib/reading";
import { loadProgress } from "@/lib/storage";

export default function Library() {
  const account = useAccount();
  const sync = useSyncStatus();
  const [adding, setAdding] = useState(false);
  const [progress, setProgress] = useState("Ready to read");

  useEffect(() => {
    function refresh() {
      const position = readingData<Position | null>(sample, "position", null);
      const chapters = loadProgress(sample.id, sample.parts).flatMap((part) => part.chapters);
      const done = chapters.filter((ch) => ch.status === "completed").length;
      if (done === chapters.length) setProgress("Completed");
      else if (position) {
        const current = chapters.find((ch) => ch.id === position.chapter);
        const label = current?.status === "quick-scan" ? " · Quick scan" : "";
        setProgress(`Chapter ${position.chapter} · Page ${position.page}${label}`);
      }
      else if (done) setProgress(`${done} chapters completed`);
      else setProgress("Ready to read");
    }
    window.dispatchEvent(new Event("reader-refresh"));
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("reading-progress", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("reading-progress", refresh);
    };
  }, []);

  return (
    <main className="min-h-dvh bg-zinc-50 px-6 py-10 font-sans text-zinc-900 dark:bg-black dark:text-zinc-100">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
            <BookOpenIcon className="h-4 w-4" /> Reading Companion
          </Link>
          <Link href="/account" className="text-sm font-medium hover:underline">
            {account ? "@" + account.username : "Sign in"}
          </Link>
        </div>
        <div className="mt-16 flex items-center justify-between">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your books</h1>
          <button
            aria-label="Add a book"
            aria-haspopup="dialog"
            title="Add a book"
            onClick={() => setAdding(true)}
            className="rounded-full p-2.5 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
          >
            <PlusIcon className="h-5 w-5" />
          </button>
        </div>
        {account && sync !== "saved" && (
          <p role="status" className="mt-3 text-xs text-zinc-500">
            {sync === "pending" ? "Saving reading progress…" : sync === "offline" ?
              "Progress saved on this device. Sync will retry when you’re online." :
              "Progress is saved on this device. Sign in again to retry syncing."}
          </p>
        )}
        <ReadingGoal />
        <PaperLibrary add={() => setAdding(true)} />
        <PersonalLibrary adding={adding} close={() => setAdding(false)} />
        <Link
          href="/chat/ostep"
          className="group mt-8 flex items-center gap-5 rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-400 sm:gap-7 sm:p-7 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-600"
        >
          <div aria-hidden="true" className="flex aspect-[3/4] w-20 shrink-0 flex-col justify-between rounded-r-md border-l-4 border-zinc-700 bg-zinc-900 px-2.5 py-4 font-serif text-sm text-white shadow-md sm:w-28 sm:px-4 sm:text-xl">
            <span className="leading-tight">{sample.title.split(": ")[0]}</span>
            <span className="border-t border-zinc-500 pt-2 text-xs italic">{sample.title.split(": ")[1]}</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-tight tracking-tight sm:text-2xl">{sample.title}</h2>
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">{sample.author}</p>
            <p className="mt-5 text-xs font-medium">{progress}</p>
          </div>
          <ArrowRightIcon className="hidden h-5 w-5 text-zinc-500 transition-transform group-hover:translate-x-1 sm:block" />
        </Link>
        <a href={ostepUrl} target="_blank" rel="noopener noreferrer"
          className="mt-3 inline-block text-sm text-zinc-600 underline underline-offset-4 dark:text-zinc-300">
          View OSTEP on the authors’ website ↗
        </a>
      </div>
    </main>
  );
}

"use client";

import { profileStorage } from "@/lib/profile";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { allPaperBooks } from "@/lib/paperStorage";
import { sample } from "@/lib/book";
import { readingData, type Position } from "@/lib/reading";
import { lastVisitKey, returnAfter, takeCelebration } from "@/lib/returnVisit";
import ReaderDialog from "./ui/ReaderDialog";

const reader = "/chat/ostep";

export default function WelcomeBack() {
  const [visit, setVisit] = useState<{ days: number; streak: number; chapter: string; page: number; target: string }>();
  const initial = useRef(true);
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    function arrive() {
      if (document.hidden || path === "/account" || (path.startsWith("/chat/") && path !== reader)) return;
      const saved = readingData<Position | null>(sample, "position", null);
      let days: number;
      try {
        days = returnAfter(profileStorage, Date.now());
        const paper = allPaperBooks()[0];
        if (path.startsWith("/paper/")) return;
        if (paper && path !== reader && paper.savedAt >= (saved?.savedAt ?? 0)) {
          const streak = days ? 0 : takeCelebration(profileStorage, new Date());
          if (days || streak) setVisit({ days, streak, chapter: paper.title, page: paper.page, target: "/paper/" + paper.id });
          return;
        }
      } catch {
        return; // Accessing profileStorage itself can fail in restricted browsers.
      }
      if (!saved || !Number.isFinite(saved.offset) || !Number.isInteger(saved.page) || saved.page < 1) return;
      const chapter = sample.parts.flatMap((part) => part.chapters).find((item) => item.id === saved.chapter);
      if (!chapter) return;
      const streak = days ? 0 : takeCelebration(profileStorage, new Date());
      if (days || streak) setVisit({ days, streak, chapter: chapter.title, page: saved.page, target: reader });
    }

    function visibility() {
      if (document.hidden) {
        // Stamp the end of the visit, including long sessions in one tab.
        try {
          profileStorage.setItem(lastVisitKey, String(Date.now()));
        } catch {
          return;
        }
      } else arrive();
    }

    if (initial.current || path === reader) arrive();
    initial.current = false;
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [path]);

  const streak = visit?.streak;
  const target = visit?.target ?? reader;
  useEffect(() => {
    if (!streak) return;
    const timer = window.setTimeout(() => {
      setVisit(undefined);
      if (path !== target) router.push(target);
    }, 4600);
    return () => window.clearTimeout(timer);
  }, [streak, path, router, target]);

  if (!visit) return null;
  function dismiss() { setVisit(undefined); }

  if (streak) {
    return (
      <ReaderDialog kind="proud" title="Proud of your reading streak" close={dismiss}>
        <p className="reader-eyebrow">{streak} days in a row</p>
        <h2 className="mt-2 font-serif text-[28px] font-semibold leading-tight tracking-tight text-balance">
          Look at my pupil. They’ve worked so hard!
        </h2>
        <p className="proud-caption mt-3 italic" role="status">*cries harder*</p>
        <button className="reader-cta mt-5 w-full" onClick={() => {
          dismiss();
          if (path !== target) router.push(target);
        }}>Open page {visit.page} now →</button>
        <p className="mt-3 text-xs">Your book opens automatically.</p>
      </ReaderDialog>
    );
  }

  return (
    <ReaderDialog kind="return" title="Welcome back" close={dismiss}>
      <p className="reader-eyebrow dark:text-teal-200">{visit.days} days later…</p>
      <h2 className="mt-2 font-serif text-[28px] font-semibold leading-tight tracking-tight text-balance">
        I’m glad you’re back, my pupil!
      </h2>
      <p className="mt-3 text-zinc-600 dark:text-zinc-300">I kept your place in <strong>{visit.chapter}</strong>.</p>
      <button className="reader-cta mt-5 w-full" onClick={() => {
        dismiss();
        if (path !== target) router.push(target);
      }}>Continue on page {visit.page} →</button>
      <button className="mt-3 px-3 py-1 text-sm hover:underline" onClick={dismiss}>Maybe later</button>
    </ReaderDialog>
  );
}

"use client";

import { useEffect, useState } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import { loadProgress, saveProgress, buildProgressMap } from "@/lib/storage";
import type { Book } from "@/lib/book";
import type { ChapterStatus, Part } from "@/lib/types";

const dotColor: Record<ChapterStatus, string> = {
  completed: "bg-emerald-500",
  "quick-scan": "bg-sky-500",
  "in-progress": "bg-amber-500",
  "not-started": "bg-zinc-300 dark:bg-zinc-600",
};

const nextStatus: Record<ChapterStatus, ChapterStatus> = {
  "not-started": "in-progress",
  "in-progress": "completed",
  "quick-scan": "completed",
  completed: "not-started",
};

const legend: { status: ChapterStatus; label: string }[] = [
  { status: "completed", label: "Completed" },
  { status: "quick-scan", label: "Quick scan" },
  { status: "in-progress", label: "In progress" },
  { status: "not-started", label: "Not started" },
];

const percent = (done: number, total: number) =>
  total === 0 ? 0 : Math.round((done / total) * 100);

export default function ProgressPanel({ book }: { book: Book }) {
  const [parts, setParts] = useState<Part[]>([]);

  useEffect(() => {
    const refresh = () => setParts(loadProgress(book.id, book.parts));
    refresh();
    window.addEventListener("reading-progress", refresh);
    return () => window.removeEventListener("reading-progress", refresh);
  }, [book]);

  const cycleStatus = (chapterId: number) => {
    const updated = parts.map((part) => ({
      ...part,
      chapters: part.chapters.map((ch) =>
        ch.id === chapterId ? { ...ch, status: nextStatus[ch.status] } : ch
      ),
    }));
    saveProgress(book.id, buildProgressMap(updated));
  };

  if (parts.length === 0) return null;

  const chapters = parts.flatMap((part) => part.chapters);
  const completed = chapters.filter((ch) => ch.status === "completed").length;
  const overall = percent(completed, chapters.length);

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-semibold">Overall progress</p>
          <p className="text-sm font-medium text-zinc-500">{overall}%</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${overall}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          {completed} of {chapters.length} chapters completed
        </p>
        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-zinc-500">
          {legend.map((item) => (
            <li key={item.status} className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${dotColor[item.status]}`} />
              {item.label}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-zinc-400">Tap a chapter to cycle its status.</p>
      </div>
      {parts.map((part) => {
        const done = part.chapters.filter((ch) => ch.status === "completed").length;
        const partPercent = percent(done, part.chapters.length);
        return (
          <details
            key={part.id}
            className="group rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{part.name}</p>
                <p className="text-xs text-zinc-500">
                  {done} of {part.chapters.length} chapters
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-zinc-500">
                {partPercent}%
                <ChevronDownIcon className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <div className="border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
              <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${partPercent}%` }}
                />
              </div>
              <ul className="space-y-2">
                {part.chapters.map((chapter) => (
                  <li key={chapter.id}>
                    <button
                      onClick={() => cycleStatus(chapter.id)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${dotColor[chapter.status]}`}
                      />
                      <span className="min-w-0 flex-1 truncate text-xs text-zinc-600 dark:text-zinc-400">
                        {chapter.id}. {chapter.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        );
      })}
    </div>
  );
}

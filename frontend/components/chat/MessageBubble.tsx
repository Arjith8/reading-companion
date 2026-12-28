"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpenIcon, VolumeIcon } from "@/components/ui/icons";
import { orderCitations } from "@/lib/chat";
import type { ChapterStatus, ChunkSource, Message } from "@/lib/types";
import { TranslateButton } from "../reader/PassageTools";
import { synthesizeSpeech } from "@/lib/api";

const citationStyle = {
  completed: {
    label: "Completed",
    color: "text-emerald-800 dark:text-emerald-200",
    chip: "border-emerald-700/25 bg-emerald-50 hover:border-emerald-600 dark:bg-emerald-950 dark:border-emerald-300/30",
  },
  "quick-scan": {
    label: "Quick scan",
    color: "text-sky-800 dark:text-sky-200",
    chip: "border-sky-700/25 bg-sky-50 hover:border-sky-600 dark:bg-sky-950 dark:border-sky-300/30",
  },
  "not-started": {
    label: "Unread",
    color: "text-amber-900 dark:text-amber-200",
    chip: "border-amber-700/25 bg-amber-50 hover:border-amber-600 dark:bg-amber-950 dark:border-amber-300/30",
  },
};

interface Props {
  statuses: ReadonlyMap<number, ChapterStatus>;
  message: Message;
  onSource: (source: ChunkSource) => void;
}

export default function MessageBubble({ message, statuses, onSource }: Props) {
  const [speaking, setSpeaking] = useState(false);
  const player = useRef<HTMLAudioElement | null>(null);

  function stop() {
    const audio = player.current;
    if (!audio) return;
    player.current = null;
    audio.pause();
    if (audio.src) URL.revokeObjectURL(audio.src);
    setSpeaking(false);
  }

  useEffect(() => () => {
    const audio = player.current;
    player.current = null;
    audio?.pause();
    if (audio?.src) URL.revokeObjectURL(audio.src);
  }, []);

  // Older conversations retained just the top chapter label.
  const saved = !message.sources?.length && message.source?.match(/Ch\.\s*(\d+)\s*·\s*(.*)$/);
  const oldChapter = saved ? Number(saved[1]) : 0;
  const oldPage = saved && saved[2].match(/^Page (\d+)$/);
  const savedSources = message.sources?.length ? message.sources : (saved ? [{
    chapter_num: oldChapter, chapter_slug: String(oldChapter), chapter_title: saved[2],
    section: saved[2], page: oldPage ? Number(oldPage[1]) : undefined, score: 1,
  }] : []);

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-zinc-900 px-4 py-3 text-sm leading-6 text-white dark:bg-zinc-100 dark:text-zinc-900">
          {message.content}
        </p>
      </div>
    );
  }

  const { content, sources } = orderCitations(message.content, savedSources);
  const references = sources.map(source => {
    const status = statuses.get(source.chapter_num) ?? "not-started";
    const style = citationStyle[status === "in-progress" ? "not-started" : status];
    return { source, ...style, label: status === "in-progress" ? "In progress" : style.label };
  });

  return (
    <div className="flex gap-3">
      <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
        <BookOpenIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap text-sm leading-7 text-zinc-700 dark:text-zinc-300">
          {content.split(/(\[\d+\])/).map((piece, index) => {
            const reference = references[Number(piece.slice(1, -1)) - 1];
            if (index % 2 === 0 || !reference) return piece;
            return (
              <button key={index} className={`font-semibold hover:underline ${reference.color}`}
                aria-label={`Jump to source ${piece}, ${reference.label}`} onClick={() => onSource(reference.source)}>{piece}</button>
            );
          })}
        </p>
        {!!references.length && (
          <ol aria-label="Sources" className="mt-3 flex flex-wrap gap-1.5">
            {references.map(({ source, color, chip, label }, i) => (
              <li key={i} className="min-w-0">
                <button type="button" onClick={() => onSource(source)}
                  title={source.section || source.chapter_title}
                  className={`flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs ${color} ${chip}`}>
                  <span className="font-semibold">[{i + 1}]</span>
                  <span className="truncate">Ch. {source.chapter_num} · {source.page ? `p. ${source.page}` : source.section || source.chapter_title}</span>
                  <span className="shrink-0 font-medium">{label}</span>
                  <span aria-hidden="true">↗</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {message.source && !saved && (
            <span className="inline-flex max-w-full items-center gap-1.5 wrap-anywhere rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <BookOpenIcon className="h-3 w-3" />
              {message.source}
            </span>
          )}
          <button
            onClick={async () => {
              if (speaking) return stop();
              const audio = new Audio();
              player.current = audio;
              try {
                setSpeaking(true);
                const blob = await synthesizeSpeech(content);
                if (player.current !== audio) return;
                audio.src = URL.createObjectURL(blob);
                audio.onended = audio.onerror = stop;
                await audio.play();
              } catch {
                if (player.current === audio) stop();
              }
            }}
            aria-label={speaking ? "Stop voice reply" : "Play voice reply"}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition-colors ${
              speaking
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <VolumeIcon className="h-3.5 w-3.5" />
            {speaking ? (
              <span className="flex h-3 items-end gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="speak-bar h-full w-0.5 rounded-full bg-current"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </span>
            ) : (
              <span>Listen</span>
            )}
          </button>
          <TranslateButton text={content} />
        </div>
      </div>
    </div>
  );
}

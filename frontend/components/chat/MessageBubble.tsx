"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpenIcon, VolumeIcon } from "@/components/ui/icons";
import type { ChunkSource, Message } from "@/lib/types";
import { TranslateButton } from "../reader/PassageTools";
import { synthesizeSpeech } from "@/lib/api";

interface Props {
  message: Message;
  onSource: (source: ChunkSource) => void;
}

export default function MessageBubble({ message, onSource }: Props) {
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
  const references = message.sources?.length ? message.sources : (saved ? [{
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

  return (
    <div className="flex gap-3">
      <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
        <BookOpenIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap text-sm leading-7 text-zinc-700 dark:text-zinc-300">
          {message.content.split(/(\[\d+\])/).map((piece, index) => {
            const reference = references[Number(piece.slice(1, -1)) - 1];
            if (index % 2 === 0 || !reference) return piece;
            return (
              <button key={index} className="font-semibold text-teal-700 hover:underline dark:text-teal-300"
                aria-label={`Jump to source ${piece}`} onClick={() => onSource(reference)}>{piece}</button>
            );
          })}
        </p>
        {!!references.length && (
          <ol aria-label="Sources" className="mt-3 flex flex-wrap gap-1.5">
            {references.map((source, i) => (
              <li key={i} className="min-w-0">
                <button type="button" onClick={() => onSource(source)}
                  title={source.section || source.chapter_title}
                  className="flex max-w-full items-center gap-1.5 rounded-md border border-teal-700/20 bg-teal-50 px-2 py-1.5 text-left text-xs text-teal-900 hover:border-teal-600 dark:bg-teal-950 dark:text-teal-100">
                  <span className="font-semibold">[{i + 1}]</span>
                  <span className="truncate">Ch. {source.chapter_num} · {source.page ? `p. ${source.page}` : source.section || source.chapter_title}</span>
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
                const blob = await synthesizeSpeech(message.content);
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
          <TranslateButton text={message.content} />
        </div>
      </div>
    </div>
  );
}

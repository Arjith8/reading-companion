"use client";

import { useState } from "react";
import { BookOpenIcon, VolumeIcon } from "@/components/ui/icons";
import type { Message } from "@/lib/types";
import { synthesizeSpeech } from "@/lib/api";

export default function MessageBubble({ message }: { message: Message }) {
  const [speaking, setSpeaking] = useState(false);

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
          {message.content}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {message.source && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <BookOpenIcon className="h-3 w-3" />
              {message.source}
            </span>
          )}
          <button
            onClick={async () => {
              if (speaking) {
                window.speechSynthesis.cancel();
                setSpeaking(false);
                return;
              }
              try {
                setSpeaking(true);
                const blob = await synthesizeSpeech(message.content);
                const audio = new Audio(URL.createObjectURL(blob));
                audio.onended = () => setSpeaking(false);
                audio.onerror = () => setSpeaking(false);
                await audio.play();
              } catch {
                setSpeaking(false);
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
        </div>
      </div>
    </div>
  );
}

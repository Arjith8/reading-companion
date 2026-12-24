"use client";

import MessageBubble from "./MessageBubble";
import { SUGGESTIONS } from "@/lib/constants";
import { BookOpenIcon } from "@/components/ui/icons";
import type { Message } from "@/lib/types";

interface Props {
  messages: Message[];
  replying: boolean;
  onSuggest: (text: string) => void;
}

function EmptyState({ onSuggest }: { onSuggest: (text: string) => void }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
        <BookOpenIcon className="h-6 w-6" />
      </span>
      <h2 className="mt-5 max-w-lg text-2xl font-semibold tracking-tight">
        Welcome to your study companion for learning OSTEP
      </h2>
      <p className="mt-3 max-w-md text-sm leading-6 text-zinc-500 dark:text-zinc-400">
        Ask anything about Operating Systems: Three Easy Pieces — in text or by voice —
        and keep your progress moving as you learn.
      </p>
      <div className="mt-8 grid w-full max-w-xl gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((text) => (
          <button
            key={text}
            onClick={() => onSuggest(text)}
            className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left text-sm text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <BookOpenIcon className="h-4 w-4 text-zinc-500" />
      </span>
      <span className="flex items-center gap-1 rounded-full bg-white px-4 py-3 shadow-sm dark:bg-zinc-900">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="typing-dot h-1.5 w-1.5 rounded-full bg-zinc-400"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </span>
    </div>
  );
}

export default function MessageList({ messages, replying, onSuggest }: Props) {
  const empty = messages.length === 0 && !replying;

  if (empty) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <EmptyState onSuggest={onSuggest} />
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        {replying && <TypingIndicator />}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import MessageBubble from "./MessageBubble";
import { suggestions, type Book } from "@/lib/book";
import { BookOpenIcon } from "@/components/ui/icons";
import type { Chapter, ChunkSource, Message } from "@/lib/types";

interface Props {
  book: Book;
  chapters: Chapter[];
  messages: Message[];
  onSource: (source: ChunkSource) => void;
  replying: boolean;
  onSuggest: (text: string) => void;
  onPermission: (message: Message, approved: boolean) => void;
}

function EmptyState({ book, chapters, onSuggest }: Pick<Props, "book" | "chapters" | "onSuggest">) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-5 text-center md:px-6 md:py-8">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
        <BookOpenIcon className="h-6 w-6" />
      </span>
      <h2 className="mt-4 max-w-lg text-lg md:text-xl font-semibold tracking-tight wrap-anywhere">
        {book.title}
      </h2>
      {book.author && <p className="mt-1 text-sm font-medium">{book.author}</p>}
      <p className="mt-3 max-w-md wrap-anywhere text-sm leading-6 text-zinc-500 dark:text-zinc-400">
        I’ll search chapters you’ve completed or skimmed. I’ll ask before searching the whole book.
      </p>
      <div className="mt-5 grid w-full max-w-xl gap-2 @lg:grid-cols-2">
        {suggestions(chapters).map((text) => (
          <button
            key={text}
            onClick={() => onSuggest(text)}
            className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left wrap-anywhere text-sm text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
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

export default function MessageList({ book, chapters, messages, onSource, replying, onSuggest, onPermission }: Props) {
  const end = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);
  useEffect(() => {
    if (last?.scanQuestion || last?.role === "user" || replying && !last?.content) {
      end.current?.scrollIntoView({ block: "nearest" });
    }
  }, [last?.id, last?.scanQuestion, last?.role, last?.content, replying]);

  const statuses = new Map(chapters.map(ch => [ch.id, ch.status]));
  const empty = messages.length === 0 && !replying;

  if (empty) {
    return (
      <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <EmptyState book={book} chapters={chapters} onSuggest={onSuggest} />
      </div>
    );
  }

  return (
    <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6">
        {messages.map((message) => (
          <div key={message.id}>
            <MessageBubble message={message} statuses={statuses} onSource={onSource} />
            {message.scanQuestion && (
              <div className="mt-3 ml-11 flex flex-wrap gap-2 text-sm">
                <button
                  disabled={replying}
                  onClick={() => onPermission(message, true)}
                  className="rounded-full bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900"
                >
                  Search the whole book
                </button>
                <button
                  disabled={replying}
                  onClick={() => onPermission(message, false)}
                  className="rounded-full border border-zinc-300 px-4 py-2 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  No thanks
                </button>
              </div>
            )}
          </div>
        ))}
        {replying && <TypingIndicator />}
        <div ref={end} />
      </div>
    </div>
  );
}

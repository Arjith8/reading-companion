"use client";

import { useState } from "react";
import Link from "next/link";
import HistoryList from "./HistoryList";
import ProgressPanel from "./ProgressPanel";
import {
  ArrowRightIcon,
  BookOpenIcon,
  ClockIcon,
  ListChecksIcon,
  PlusIcon,
} from "@/components/ui/icons";
import type { Conversation } from "@/lib/types";

import type { Book } from "@/lib/book";

interface Props {
  book: Book;
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}

const tabs = [
  { id: "history", label: "History", Icon: ClockIcon },
  { id: "progress", label: "Progress", Icon: ListChecksIcon },
] as const;

type Tab = (typeof tabs)[number]["id"];

export default function Sidebar({ book, conversations, activeId, onSelect, onNew, onDelete }: Props) {
  const [tab, setTab] = useState<Tab>("history");

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-900">
          <BookOpenIcon className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{book.title}</p>
          <p className="truncate text-xs text-zinc-500">{book.author || book.description}</p>
        </div>
      </div>
      <div className="px-4">
        <button
          onClick={onNew}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <PlusIcon className="h-4 w-4" />
          New chat
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-1 px-4">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              tab === id
                ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {tab === "history" ? (
          <HistoryList conversations={conversations} activeId={activeId} onSelect={onSelect} onDelete={onDelete} />
        ) : (
          <ProgressPanel book={book} />
        )}
      </div>
      <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
        <Link
          href="/books"
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          <ArrowRightIcon className="h-4 w-4 rotate-180" />
          Back to your books
        </Link>
      </div>
    </div>
  );
}

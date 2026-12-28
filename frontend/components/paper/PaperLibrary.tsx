"use client";

import Link from "next/link";
import { usePaperBooks } from "@/lib/paperStorage";
import { ArrowRightIcon, BookOpenIcon } from "@/components/ui/icons";

export default function PaperLibrary({ add }: { add: () => void }) {
  const { books, problem } = usePaperBooks();

  if (problem) return <p role="alert" className="mt-4 text-sm">{problem}</p>;
  if (books?.length === 0) return (
    <button className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-teal-800 hover:underline dark:text-teal-200"
      aria-haspopup="dialog" onClick={add}>
      <BookOpenIcon className="size-4" /> Add a paper book
    </button>
  );
  return books?.map(book => (
    <Link key={book.id} href={`/paper/${book.id}`}
      className="group mt-6 flex items-center gap-5 rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-teal-600 sm:gap-7 sm:p-7 dark:border-zinc-800 dark:bg-zinc-900">
      <span aria-hidden="true" className="relative grid aspect-[3/4] w-20 shrink-0 place-items-center rounded-r-md border-l-4 border-teal-950 bg-teal-800 px-2.5 py-4 font-serif text-white shadow-md sm:w-28">
        <span className="absolute top-0 right-3 h-6 w-3 bg-orange-400 [clip-path:polygon(0_0,100%_0,100%_100%,50%_75%,0_100%)]" />
        <BookOpenIcon className="size-8" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="text-xs font-medium text-teal-800 dark:text-teal-200">Paper book</span>
        <span className="mt-1 block break-words text-lg font-semibold leading-tight tracking-tight sm:text-2xl">{book.title}</span>
        {book.author && <span className="mt-2 block text-sm text-zinc-500 dark:text-zinc-400">{book.author}</span>}
        <span className="mt-4 block text-xs font-medium">Page {book.page}{book.pages && ` of ${book.pages}`}{book.notes.length > 0 && ` · ${book.notes.length} saved ${book.notes.length === 1 ? "thought" : "thoughts"}`}</span>
      </span>
      <ArrowRightIcon className="hidden size-5 text-zinc-500 transition-transform group-hover:translate-x-1 sm:block" />
    </Link>
  ));
}

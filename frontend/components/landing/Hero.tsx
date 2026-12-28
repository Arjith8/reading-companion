"use client";

import { useAccount } from "@/components/ReaderSession";
import Link from "next/link";
import { ArrowRightIcon, BookOpenIcon, MicIcon } from "@/components/ui/icons";

export default function Hero() {
  const account = useAccount();
  return (
    <header className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
      <Link href="/account" className="absolute top-6 right-6 rounded-full border border-zinc-300 px-5 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900">
        {account ? "@" + account.username : "Sign in"}
      </Link>
      <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-600 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
        <BookOpenIcon className="h-4 w-4" />
        <span>Reading Companion</span>
      </div>
      <h1 className="max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight text-zinc-900 sm:text-6xl dark:text-zinc-50">
        A study companion for any book
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
        Ask about a tricky passage, listen to the answer, and track your progress
        chapter by chapter. A sample book is ready for you.
      </p>
      <div className="mt-10 flex flex-col items-center gap-5 sm:flex-row">
        <Link
          href="/books"
          className="group inline-flex items-center gap-2 rounded-full bg-zinc-900 px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Let’s get started
          <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
      <p className="mt-10 flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        <MicIcon className="h-4 w-4" />
        Best of luck on your journey — you have got this.
      </p>
    </header>
  );
}

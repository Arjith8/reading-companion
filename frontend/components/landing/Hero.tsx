import Link from "next/link";
import { ArrowRightIcon, BookOpenIcon, MicIcon } from "@/components/ui/icons";

export default function Hero() {
  return (
    <header className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-600 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
        <BookOpenIcon className="h-4 w-4" />
        <span>Operating Systems: Three Easy Pieces</span>
      </div>
      <h1 className="max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight text-zinc-900 sm:text-6xl dark:text-zinc-50">
        Welcome to your study companion for learning OSTEP
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
        Ask questions in text or voice, get answers grounded in the book, and keep
        your progress moving through virtualization, concurrency, and persistence.
      </p>
      <p className="mt-3 max-w-xl text-xs leading-5 text-zinc-400 dark:text-zinc-500">
        Independent fan project — not affiliated with or endorsed by the authors or the University
        of Wisconsin–Madison. No commercial intent.
      </p>
      <div className="mt-10 flex flex-col items-center gap-5 sm:flex-row">
        <Link
          href="/chat"
          className="group inline-flex items-center gap-2 rounded-full bg-zinc-900 px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Start your journey
          <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
        <a
          href="https://pages.cs.wisc.edu/~remzi/OSTEP/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-zinc-600 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-900 hover:decoration-zinc-500 dark:text-zinc-400 dark:decoration-zinc-700 dark:hover:text-zinc-100"
        >
          Read the book at pages.cs.wisc.edu/~remzi/OSTEP
        </a>
      </div>
      <p className="mt-10 flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        <MicIcon className="h-4 w-4" />
        Best of luck on your journey — you have got this.
      </p>
    </header>
  );
}

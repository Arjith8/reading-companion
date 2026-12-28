"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useAccount } from "../ReaderSession";
import { button, primary, Listen, TranslateButton } from "../reader/PassageTools";
import { BookOpenIcon } from "../ui/icons";
import ReaderDialog from "../ui/ReaderDialog";
import ReadingGoal from "../ReadingGoal";
import { profileStorage } from "@/lib/profile";
import { confirmPaperPages } from "@/lib/returnVisit";
import { paperId, nextRecall, type PaperNote, type PaperBook } from "@/lib/paper";
import { readPaper, savePaper, usePaperBooks } from "@/lib/paperStorage";
import ReadingEntry from "./ReadingEntry";

export default function PaperReader({ id }: { id: string }) {
  const { books, problem } = usePaperBooks();
  const account = useAccount();
  const book = books?.find(item => item.id === id);
  const [dialog, setDialog] = useState<"finish" | "passage" | "remove">();
  const [reviewed, setReviewed] = useState(false);
  const [answer, setAnswer] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const back = <Link className="inline-flex items-center gap-2 text-sm hover:underline" href="/books">
    <BookOpenIcon className="size-4" /> Your books
  </Link>;

  if (!book) return (
    <main className="mx-auto max-w-xl px-5 py-10">
      {back}
      <p className="mt-8" role="status">{problem || (books ? "This paper book isn’t in your library." : "Opening your book…")}</p>
    </main>
  );

  function change(update: (saved: PaperBook) => PaperBook) {
    const current = readPaper(id);
    if (!current) throw new Error("Book unavailable.");
    savePaper(id, update(current));
  }

  function save(page: number, count: number, data?: Omit<PaperNote, "at" | "reviewed" | "id">) {
    const now = new Date();
    const item = data && { ...data, id: paperId(), at: now.getTime(), reviewed: 0 };
    change(saved => ({
      ...saved, savedAt: now.getTime(), page: dialog === "passage" ? saved.page : page,
      notes: item ? [item, ...saved.notes] : saved.notes,
    }));
    if (count) {
      confirmPaperPages(profileStorage, now, id, count);
      window.dispatchEvent(new Event("reading-goal"));
    }
    setReviewed(true);
    setMessage(dialog === "passage" ? `Saved a thought on page ${page}.` :
      `Bookmark saved on page ${page}.${count ? " Daily progress updated." : ""}`);
    setError("");
  }

  const prompt = reviewed ? undefined : nextRecall(book.notes);
  const finish = book.page === book.pages;
  return (
    <main className="min-h-dvh bg-zinc-50 px-5 py-9 text-zinc-900 sm:py-12 dark:bg-black dark:text-zinc-100">
      <div className="mx-auto max-w-2xl">
        <nav className="flex items-center justify-between gap-3">
          {back}
          <Link href="/account" className="text-sm font-medium hover:underline">{account ? "@" + account.username : "Sign in"}</Link>
        </nav>
        <header className="mt-12">
          <p className="text-xs font-semibold tracking-widest text-teal-800 uppercase dark:text-teal-200">Paper book</p>
          <h1 className="mt-2 break-words font-serif text-4xl leading-tight tracking-tight sm:text-5xl">{book.title}</h1>
          {book.author && <p className="mt-2 break-words text-zinc-500 dark:text-zinc-400">{book.author}</p>}
        </header>
        <section className="mt-7 overflow-hidden rounded-3xl bg-teal-950 px-6 py-6 text-amber-50 sm:p-8">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-teal-100">{finish ? "Last page" : "Pick up where you left off"}</h2>
            <span aria-hidden="true" className="-mt-8 h-12 w-6 shrink-0 bg-orange-400 [clip-path:polygon(0_0,100%_0,100%_100%,50%_77%,0_100%)]" />
          </div>
          <p className="my-5 break-words font-serif text-4xl tracking-tight sm:text-5xl">Page {book.page}
            {book.pages && <span className="text-2xl text-teal-200"> of {book.pages}</span>}
          </p>
          <div className="flex flex-wrap gap-3">
            <button className="rounded-full bg-amber-100 px-5 py-3 text-sm font-semibold text-teal-950 hover:bg-white"
              onClick={() => setDialog("finish")}>Save my place</button>
            <button className="rounded-full border border-teal-200/50 px-5 py-3 text-sm font-medium hover:bg-teal-900"
              onClick={() => setDialog("passage")}>Scan or type a passage</button>
          </div>
        </section>
        {message && <p role="status" className="mt-3 text-sm">{message}</p>}
        {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
        {prompt && <section key={prompt.id} className="mt-6 flex items-start gap-3 rounded-2xl bg-amber-100 p-4 text-[#193c35] sm:gap-6 sm:p-6">
          <Image src="/bookcat.png" alt="" width={200} height={150} className="mt-2 w-14 shrink-0 sm:w-24" />
          <div className="min-w-0 flex-1 space-y-3">
            <h2 className="text-xs font-semibold tracking-wide text-teal-900">From page {prompt.page}</h2>
            <p className="break-words font-serif text-xl leading-7">{prompt.question || (prompt.quote ?
              `What did you make of “${prompt.quote.slice(0, 60).trim()}${prompt.quote.length > 60 ? "…" : ""}”?`
              : "What stood out to you on this page?")}</p>
            {answer && <p className="break-words whitespace-pre-line text-sm leading-6">{prompt.note || prompt.quote}</p>}
            <div className="flex flex-wrap gap-3 text-sm font-medium">
              {!answer && <button className="rounded-full bg-teal-900 px-4 py-2 text-white" onClick={() => setAnswer(true)}>
                {prompt.note ? "Reveal my note" : "Reveal passage"}</button>}
              <button className="underline underline-offset-2" onClick={() => {
                if (answer) {
                  try {
                    change(saved => ({ ...saved, notes: saved.notes.map(n =>
                      n.id === prompt.id ? { ...n, reviewed: Date.now() } : n) }));
                  } catch { setError("Couldn’t record the review. Try again later."); }
                }
                setReviewed(true);
              }}>{answer ? "Got it" : "Skip for now"}</button>
            </div>
          </div>
        </section>}
        <ReadingGoal />
        <div className="mt-10 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl">In the margins</h2>
          <Link className="text-sm font-medium underline underline-offset-4" href="/books">Back to library</Link>
        </div>
        <p className="mt-2 text-xs leading-5 text-zinc-600 dark:text-zinc-300">{account
          ? "Your paper book details, place, saved passages and notes sync to your account."
          : "Guest bookmarks and notes stay in this browser."}</p>
        {!book.notes.length && <p className="mt-6 text-sm">Save a note or passage to revisit it the next time you open the book.</p>}
        {book.notes.map(item => (
          <details key={item.id} className="mt-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="flex cursor-pointer items-baseline justify-between gap-3 text-sm">
              <strong>Page {item.page}</strong>
              <span className="text-xs text-zinc-500 dark:text-zinc-300">{new Date(item.at).toLocaleDateString()} · {item.note ? "Note" : "Passage"} ↓</span>
            </summary>
            {item.quote && <blockquote className="my-4 border-l-2 border-amber-400 pl-4 font-serif text-lg">{item.quote}</blockquote>}
            {item.note && <p className="my-4 whitespace-pre-line leading-7">{item.note}</p>}
            {item.question && <p className="mb-3 text-sm italic">{item.question}</p>}
            <div className="flex flex-wrap gap-2">
              <Listen text={item.quote || item.note} />
              <TranslateButton text={item.quote || item.note} />
              <button className={button} onClick={() => {
                if (!window.confirm("Remove this entry and its saved text?")) return;
                try {
                  change(saved => ({ ...saved, notes: saved.notes.map(n => n.id === item.id ?
                    { ...n, at: Date.now(), quote: "", note: "", question: "" } : n) }));
                } catch { setError("Couldn’t remove this entry."); }
              }}>Remove note</button>
            </div>
          </details>
        ))}
        <button className="mt-10 text-sm text-zinc-500 underline" onClick={() => setDialog("remove")}>Remove paper book</button>
        {(dialog === "finish" || dialog === "passage") && <ReadingEntry book={book} clipping={dialog === "passage"} close={() => setDialog(undefined)} save={save} />}
        {dialog === "remove" && <ReaderDialog kind="delete" title="Remove this paper book?" close={() => setDialog(undefined)}>
          <p>Remove this bookmark and its saved notes from your library? Pages already counted toward your goals will stay earned.</p>
          <div className="mt-5 flex justify-end gap-3">
            <button className={button} onClick={() => setDialog(undefined)}>Cancel</button>
            <button className={primary} onClick={() => {
              try {
                savePaper(id, { title: "", author: "", isbn: "", pages: null, page: 1, savedAt: Date.now(), notes: [], deleted: true });
                window.location.replace("/books");
              } catch { setError("Couldn’t remove this book."); setDialog(undefined); }
            }}>Confirm removal</button>
          </div>
        </ReaderDialog>}
      </div>
    </main>
  );
}

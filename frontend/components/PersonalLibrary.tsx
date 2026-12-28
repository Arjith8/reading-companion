"use client";

import AddPaper from "./paper/AddPaper";
import ReaderDialog from "./ui/ReaderDialog";
import Link from "next/link";
import { useEffect, useState } from "react";
import { importBook, library, removeBook, type Summary } from "@/lib/personalBooks";
import { BACKEND_URL } from "@/lib/api";
import { readingData, type Position } from "@/lib/reading";
import { BookOpenIcon } from "@/components/ui/icons";

export default function PersonalLibrary({ adding, close }: { adding: boolean; close: () => void }) {
  const [books, setBooks] = useState<Summary[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState("");

  useEffect(() => {
    library().then(setBooks).catch(() => setError("Allow browser storage to access your personal library."));
    const controller = new AbortController();
    fetch(`${BACKEND_URL}/books/uploads`, { signal: controller.signal })
      .then(response => response.json())
      .then(settings => setEnabled(settings.enabled === true))
      .catch(() => { /* Keep adding disabled when the API is offline. */ });
    return () => controller.abort();
  }, []);

  async function add(file: File) {
    setBusy(true);
    setError("");
    try {
      const summary = await importBook(file);
      setBooks(current => [...current, summary]);
      close();
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof TypeError)
        ? reason.message : "Couldn’t reach the reading server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const status = (
    <>
      {busy && <p role="status" className="mt-3 text-sm">Preparing your book…</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{error}</p>}
    </>
  );

  return (
    <>
      {adding && (
        <ReaderDialog title="Add a book" kind="add" close={close}>
          <AddPaper close={close} />
          <div className="mt-6 border-t border-zinc-200 pt-4 dark:border-zinc-700">
            {enabled ? (
              <>
                <label className="block font-semibold" htmlFor="book-file">Add a text-based PDF or UTF-8 TXT file up to 20 MB</label>
                <p className="my-2 text-xs leading-5">The server extracts text once. This browser saves the book. Signed-in progress and highlights sync to your account. When you use AI tools, relevant passages go to the AI service.</p>
                <input id="book-file" type="file" accept=".pdf,.txt" disabled={busy}
                  className="max-w-full file:mr-3 file:cursor-pointer file:rounded-lg file:bg-teal-800 file:px-4 file:py-2 file:text-white"
                  onChange={event => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void add(file);
                  }} />
              </>
            ) : <p className="text-sm leading-6">PDF and TXT uploads are currently disabled.</p>}
            {status}
          </div>
        </ReaderDialog>
      )}
      {!adding && status}
      {books.map(book => {
        const position = readingData<Position | null>(book, "position", null);
        return (
          <article key={book.id} className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <Link href={`/chat/${book.id}`} className="flex items-center gap-5">
              <span className="grid aspect-[3/4] w-20 shrink-0 place-items-center rounded-r-md border-l-4 border-teal-950 bg-teal-800 text-white">
                <BookOpenIcon className="size-8" />
              </span>
              <div className="min-w-0">
                <h2 className="break-words text-lg font-semibold sm:text-2xl">{book.title}</h2>
                {book.author && <p className="mt-1 text-sm">{book.author}</p>}
                <p className="mt-2 line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">{book.description}</p>
              </div>
            </Link>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>{position ? `Chapter ${position.chapter} · Page ${position.page}` : "Ready to read"}</span>
              {removing === book.id ? (
                <div className="flex flex-wrap gap-3">
                  Remove this book, notes, chats and progress?
                  <button onClick={() => setRemoving("")}>Cancel</button>
                  <button className="font-semibold text-red-600" onClick={async () => {
                    try {
                      await removeBook(book.id);
                      setBooks(current => current.filter(row => row.id !== book.id));
                      setError("");
                    } catch {
                      setError("Couldn’t remove this book. Check browser storage.");
                    }
                    setRemoving("");
                  }}>Confirm removal</button>
                </div>
              ) : <button className="underline" onClick={() => setRemoving(book.id)}>Remove</button>}
            </div>
          </article>
        );
      })}
    </>
  );
}

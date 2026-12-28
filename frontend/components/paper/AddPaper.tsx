"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isbnNumber, paperId } from "@/lib/paper";
import { allPaperBooks, savePaper } from "@/lib/paperStorage";
import { button, primary } from "../reader/PassageTools";
import PhotoInput from "./PhotoInput";

export const input = "mt-1.5 block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-base font-normal outline-teal-700 dark:border-zinc-600 dark:bg-zinc-900";
export const label = "block text-sm font-medium";

export default function AddPaper({ close }: { close: () => void }) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [isbn, setIsbn] = useState("");
  const [identify, setIdentify] = useState<"barcode" | "cover">();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const lookup = useRef<AbortController | null>(null);
  useEffect(() => () => lookup.current?.abort(), []);

  async function find(code: string) {
    const number = isbnNumber(code);
    if (!number) {
      setError("Check the 10 or 13 digits, or leave ISBN blank and enter the title.");
      return;
    }
    lookup.current?.abort();
    const controller = new AbortController();
    lookup.current = controller;
    setBusy(true);
    setError("");
    try {
      const key = "ISBN:" + number;
      const response = await fetch(`https://openlibrary.org/api/books?bibkeys=${key}&format=json&jscmd=data`,
        { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]), credentials: "omit" });
      const record = (await response.json())[key];
      if (!response.ok || !record?.title) throw new Error();
      setTitle(record.title.slice(0, 200));
      setAuthor((record.authors ?? []).map((item: { name: string }) => item.name).join(", ").slice(0, 120));
      setIsbn(number);
    } catch {
      if (!controller.signal.aborted) setError("Book details unavailable. Type the title to continue.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const pages = Number(fields.get("pages")) || null;
      const page = Number(fields.get("page"));
      if (!title.trim()) return setError("Enter a title.");
      if (pages && page > pages) return setError("Your bookmark is past the last page.");
      const code = isbnNumber(isbn);
      if (isbn.trim() && !code) return setError("Check the ISBN or clear it to add by title.");
      try {
        const existing = allPaperBooks().find(b => code ? code === b.isbn :
          b.title.toLowerCase() === title.trim().toLowerCase() && b.author.toLowerCase() === author.trim().toLowerCase());
        const id = existing?.id ?? paperId();
        if (!existing) savePaper(id, {
          title: title.trim(), author: author.trim(), pages, isbn: code, page, savedAt: Date.now(), notes: [],
        });
        close();
        router.push("/paper/" + id);
      } catch {
        setError("Couldn’t save this book. Allow more browser storage and retry.");
      }
    }}>
      <h3 className="font-serif text-xl font-semibold">Add a paper book</h3>
      <label className={label}>Book title
        <input className={input} value={title} onChange={e => setTitle(e.target.value)} maxLength={200} required />
      </label>
      <label className={label}>Author (optional)
        <input className={input} value={author} onChange={e => setAuthor(e.target.value)} maxLength={120} />
      </label>
      <div className="flex gap-3">
        <label className={label + " min-w-0 flex-1"}>Start on page
          <input className={input} name="page" type="number" inputMode="numeric" min={1} max={10000000} defaultValue={1} required />
        </label>
        <label className={label + " min-w-0 flex-1"}>Total pages (optional)
          <input className={input} name="pages" type="number" inputMode="numeric" min={1} max={10000000} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} aria-expanded={identify === "barcode"}
          onClick={() => setIdentify(identify === "barcode" ? undefined : "barcode")}>Use ISBN</button>
        <button type="button" className={button} aria-expanded={identify === "cover"}
          onClick={() => setIdentify(identify === "cover" ? undefined : "cover")}>Use cover photo</button>
      </div>
      {identify && <div className="space-y-3 rounded-xl bg-teal-900/5 p-3 text-xs leading-5 dark:bg-white/5">
        {identify === "barcode" ? (
          <>
            <div className="flex items-end gap-2">
              <label className={label + " min-w-0 flex-1"}>ISBN
                <input className={input} disabled={busy} value={isbn} onChange={e => setIsbn(e.target.value)} maxLength={22} />
              </label>
              <button type="button" disabled={busy} className={button} onClick={() => find(isbn)}>Look up</button>
            </div>
            <p>Use the barcode on the back. Only the ISBN goes to Open Library when you choose Look up.</p>
          </>
        ) : <p>Use a clear English cover. Check the title and author before saving.</p>}
        <PhotoInput key={identify} kind={identify} accept={text => {
          setError("");
          if (identify === "barcode") setIsbn(text);
          else {
            const lines = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
            setTitle((lines[0] ?? "").slice(0, 200));
            const byline = lines.find(line => /^by /i.test(line));
            if (byline) setAuthor(byline.replace(/^by /i, "").slice(0, 120));
          }
        }} />
        {busy && <p role="status">Looking up the book…</p>}
      </div>}
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy} className={primary + " w-full"}>Add paper book</button>
    </form>
  );
}

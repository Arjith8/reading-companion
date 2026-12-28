"use client";

import { useState } from "react";
import { useDictation } from "../chat/useDictation";
import { button, primary } from "../reader/PassageTools";
import ReaderDialog from "../ui/ReaderDialog";
import { profileStorage } from "@/lib/profile";
import { getPlan, localDay } from "@/lib/returnVisit";
import type { PaperBook, PaperNote } from "@/lib/paper";
import { input, label } from "./AddPaper";
import PaperPassage from "./PaperPassage";

interface Props {
  book: PaperBook & { id: string };
  clipping: boolean;
  close: () => void;
  save: (page: number, count: number, thought?: Omit<PaperNote, "at" | "id" | "reviewed">) => void;
}

export default function ReadingEntry({ book, clipping, close, save }: Props) {
  const [quote, setQuote] = useState("");
  const [note, setNote] = useState("");
  const [question, setQuestion] = useState("");
  const [page, setPage] = useState(String(book.page));
  const [start] = useState(() => getPlan(profileStorage, new Date()));
  const credited = start.paper?.[book.id] ?? 0;
  const [error, setError] = useState("");
  const { phase, toggle, error: micError } = useDictation(true, value => {
    setNote(previous => [previous, value].filter(Boolean).join(" ").slice(0, 2000));
  }, quote.slice(0, 2000));
  const words = note.trim();
  const selected = quote.trim();
  const memory = words || selected;

  return (
    <ReaderDialog kind="paper" title={clipping ? "Read a passage" : "Save my place"} close={close}>
      <form className="space-y-5" onSubmit={event => {
        event.preventDefault();
        if (phase !== "idle") return;
        if (clipping && !memory) return setError("Add a passage or a thought to save.");
        if (selected.length > 2000) return setError("Trim the passage to 2,000 characters.");
        if (question.trim() && !memory) return setError("Save a note or passage to answer your question.");
        const count = Number(new FormData(event.currentTarget).get("pages"));
        const now = new Date();
        if (count && book.pages && count > book.pages) return setError("Today’s page count is larger than the book.");
        if (count && localDay(now) !== start.date) return setError("It’s a new day. Reopen the bookmark to confirm today’s pages.");
        try {
          save(Number(page), count, memory ? {
            page: Number(page), quote: selected, note: words, question: question.trim(),
          } : undefined);
          close();
        } catch (error) {
          setError(error instanceof RangeError ? error.message : "Couldn’t save. Check browser storage and retry.");
        }
      }}>
        <div className="flex flex-wrap gap-4">
          <label className={label + " w-28 grow"}>{clipping ? "Passage page" : "Resume on page"}
            <input className={input} type="number" min={1} max={book.pages ?? 10000000}
              value={page} onChange={e => setPage(e.target.value)} required inputMode="numeric" />
          </label>
          {!clipping && <label className={label + " w-36 grow"}>Pages read today
            <input className={input} type="number" min={credited || 0} max={999} placeholder="Optional" name="pages"
              defaultValue={credited || ""} inputMode="numeric" />
          </label>}
        </div>
        {clipping ? <PaperPassage quote={quote} update={setQuote} /> : (
          <p className="text-xs leading-5">{credited ? `${credited} already counted. ` : ""}Enter the number of different pages you’ve read in this book today. Rereading counts once per page.</p>
        )}
        <div className="space-y-2">
          <label className={label}>Your thought (optional)
            <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={2000} className={input} rows={3}
              placeholder="What would you like to remember?" />
          </label>
          <button type="button" disabled={phase !== "idle" && phase !== "recording"} onClick={toggle} className={button}>
            {phase === "recording" ? "Stop recording" : phase === "transcribing" ? "Transcribing…" : "Dictate note"}
          </button>
          <p className="text-xs leading-5">Dictation sends up to 30 seconds of audio to the speech service. Your transcript is editable.</p>
          {micError && <p role="alert">{micError}</p>}
        </div>
        {memory && <label className={label}>Ask me next time (optional)
          <input type="text" className={input} value={question} onChange={e => setQuestion(e.target.value)}
            maxLength={500} placeholder="What changed my mind here?" />
        </label>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        <button className={primary + " w-full"} type="submit" disabled={phase !== "idle"}>
          {clipping ? "Save passage" : "Save bookmark"}
        </button>
      </form>
    </ReaderDialog>
  );
}

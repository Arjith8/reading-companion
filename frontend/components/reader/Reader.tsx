"use client";

import Link from "next/link";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { BACKEND_URL } from "@/lib/api";
import { ostepUrl, type Book } from "@/lib/book";
import { lastPosition, readingData, saveReading, type Highlight, type Position } from "@/lib/reading";
import { ArrowRightIcon } from "@/components/ui/icons";
import { useReadingTracker } from "./useReadingTracker";
import ReadingRail from "./ReadingRail";
import { PAGE_GAP, readingCoverage } from "@/lib/readerProgress";
import { selectionActions } from "@/lib/pdfText";
import type { Chapter, ChunkSource } from "@/lib/types";
import PdfPage from "./PdfPage";
import { HighlightNote, Panel, button, primary } from "./PassageTools";
import ReadingGoal from "../ReadingGoal";
import ScanLab from "./ScanLab";
import QuickActions from "./QuickActions";

interface Props {
  ref: Ref<{ jump: (source: ChunkSource) => void }>;
  chatOpen: boolean;
  onChat: () => void;
  book: Book;
  onAsk: (chapter: Chapter, page: number, passage: string, from: number, to: number) => void;
  replying: boolean;
}

interface DocumentInfo {
  pages: number;
  ratio: number;
}

const action = "rounded-md px-2 py-1.5 text-xs font-medium hover:bg-zinc-200 disabled:opacity-40 dark:hover:bg-zinc-800";

export default function Reader({ ref, book, onAsk, replying, onChat, chatOpen }: Props) {
  const chapters = book.parts.flatMap((part) => part.chapters);
  const [start, setStart] = useState(() => lastPosition(book));
  const [marks, setMarks] = useState(() => readingData<Highlight[]>(book, "highlights", []));
  const [noteTarget, setNoteTarget] = useState<Highlight>();
  const position = useRef(start);
  const [preview, setPreview] = useState<{ source: ChunkSource; back: Position }>();
  const [lab, setLab] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [showProgress, setShowProgress] = useState(false);
  const notes = marks.filter((mark) => mark.note?.trim());
  const [showMarks, setShowMarks] = useState(false);
  const [warning, setWarning] = useState("");
  const chapter = chapters.find((item) => item.id === start.chapter) ?? chapters[0];
  const url = chapter.pages ? "" : `${BACKEND_URL}/books/ostep/${chapter.slug}`;

  function jump(source: ChunkSource) {
    const target = chapters.find((ch) => ch.slug === source.chapter_slug)
      ?? chapters.find((ch) => ch.id === source.chapter_num);
    if (!target) {
      setWarning("This source isn’t available in this book.");
      return;
    }
    const back = preview?.back ?? position.current;
    setPreview({ source: { ...source }, back });
    setStart({
      chapter: target.id, page: source.page ?? 1, offset: 0, marker: back.marker, zoom: back.zoom,
    });
    setShowMarks(false);
    window.getSelection()?.removeAllRanges();
  }

  useImperativeHandle(ref, () => ({ jump }));

  function returnToReading() {
    if (!preview) return;
    setStart(preview.back);
    setPreview(undefined);
  }

  function go(id: number, page = 1, offset = 0) {
    const { marker, zoom } = lastPosition(book);
    setPreview(undefined);
    setStart({ chapter: id, page, offset, marker, zoom });
    setShowProgress(false);
    setShowMarks(false);
  }

  function openHighlight(mark: Highlight) {
    setReviewing(false);
    jump({
      chapter_num: mark.chapter, chapter_title: "", chapter_slug: String(mark.chapter),
      page: mark.page, word_start: mark.from, word_end: mark.to, section: "Highlight", score: 1,
    });
  }

  function reviewNotes() {
    setShowMarks(false);
    setReviewing(true);
  }

  useEffect(() => {
    function refresh(event: Event) {
      if ((event as CustomEvent<string[]>).detail.includes(`reading:${book.id}:highlights`)) {
        setMarks(readingData<Highlight[]>(book, "highlights", []));
      }
    }
    window.addEventListener("reader-updated", refresh);
    return () => window.removeEventListener("reader-updated", refresh);
  }, [book]);

  function updateMarks(next: Highlight[]) {
    if (!saveReading(book, "highlights", next)) setWarning("Could not save highlights in this browser.");
    setMarks(next);
    window.getSelection()?.removeAllRanges();
  }

  return (
    <main aria-label="PDF reader" className="@container relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-zinc-200/70 font-sans text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
      {lab && <ScanLab close={() => setLab(false)} />}
      {reviewing && (
        <HighlightReview notes={notes} openSource={openHighlight} close={() => setReviewing(false)} />
      )}
      {noteTarget && (
        <Panel kind="note" title="Highlight note" close={() => setNoteTarget(undefined)}>
          <HighlightNote mark={noteTarget} save={(note) => {
            const mark = { ...noteTarget, note };
            updateMarks(marks.includes(noteTarget)
              ? marks.map((item) => item === noteTarget ? mark : item)
              : [...marks, mark]);
            setNoteTarget(undefined);
            setShowMarks(true);
          }} />
        </Panel>
      )}
      {preview && (
        <div className="flex shrink-0 items-center gap-3 bg-teal-50 px-3 py-2 text-xs text-teal-950 dark:bg-teal-950 dark:text-teal-100">
          <button className="shrink-0 font-medium underline underline-offset-2" onClick={returnToReading}>
            ← Back to reading
          </button>
          <span role="status" className="min-w-0 flex-1 truncate">
            Source · Ch. {chapter.id}{preview.source.page ? ` · Page ${preview.source.page}` : ""}
            {preview.source.section && preview.source.section !== `Page ${preview.source.page}`
              ? ` · ${preview.source.section}` : ` · ${chapter.title}`}
          </span>
          <button className="shrink-0 hover:underline" onClick={() => {
            setStart({ ...position.current });
            setPreview(undefined);
          }}>Stay here</button>
        </div>
      )}
      {showMarks && (
        <div className="absolute inset-x-2 top-16 z-30 mx-auto max-h-[60%] max-w-xl overflow-auto rounded-2xl border border-black/10 bg-[#fffdf6] p-4 text-sm shadow-2xl dark:border-white/10 dark:bg-[#172723]">
          <header className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-serif text-2xl tracking-tight">Your highlights</h2>
            <button className={action} onClick={() => setShowMarks(false)}>Close</button>
          </header>
          {!marks.length && <p>Select text on a page and choose Note to save a review prompt or Highlight to mark the passage.</p>}
          {!!marks.length && !notes.length && <p>Choose Note to turn a highlight into a review prompt.</p>}
          {notes.length > 0 && (
            <button className={primary} onClick={reviewNotes}>Review my highlights</button>
          )}
          {marks.map((mark, i) => (
            <div key={i} className="flex items-center gap-3 border-b border-zinc-200 py-2 dark:border-zinc-800">
              <button className="min-w-0 flex-1 text-left hover:underline" onClick={() => openHighlight(mark)}>
                <span className="text-xs text-zinc-500">Ch. {mark.chapter} · Page {mark.page}</span>
                <span className="line-clamp-2">{mark.text}</span>
                {mark.note && <span className="mt-1 block whitespace-pre-wrap text-sm text-teal-700 dark:text-teal-300">{mark.note}</span>}
              </button>
              <button className={action} onClick={() => setNoteTarget(mark)}>{mark.note ? "Edit note" : "Note"}</button>
              <button className={action} onClick={() => updateMarks(marks.filter((m) => m !== mark))}>Remove</button>
            </div>
          ))}
        </div>
      )}
      {warning && <p role="alert" className="px-3 py-1 text-xs">{warning}</p>}
      <ChapterView
        controls={
          <>
            <select
              aria-label="Chapter"
              className="min-w-0 flex-1 truncate rounded-md bg-transparent py-1.5 text-sm font-medium dark:bg-zinc-900"
              value={chapter.id}
              onChange={(e) => go(Number(e.target.value))}
            >
              {book.parts.map((part) => (
                <optgroup key={part.id} label={part.name}>
                  {part.chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>{ch.id}. {ch.title}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ReadingGoal compact />
            {!chapter.pages && <button className={action + " shrink-0"} aria-label="Scan lab" onClick={() => setLab(true)}>
              Scan<span className="hidden @lg:inline"> lab</span>
            </button>}
            <button aria-label={`Highlights (${marks.length})`} aria-expanded={showMarks} onClick={() => setShowMarks(!showMarks)} className={action}>
              <span className="hidden @lg:inline">Highlights </span><span className="@lg:hidden" aria-hidden="true">★ </span>({marks.length})
            </button>
          </>
        }
        key={chapter.id + (preview ? ":source" : ":reading")}
        book={book}
        chapter={chapter}
        start={start}
        url={url}
        marks={marks.filter((m) => m.chapter === chapter.id)}
        activePosition={position}
        citation={preview?.source}
        note={(range) => {
          const saved = marks.find((m) => m.chapter === range.chapter && m.page === range.page &&
            m.from === range.from && m.to === range.to);
          setNoteTarget(saved ?? range);
        }}
        highlight={(ranges) => {
          const fresh = ranges.filter((range) => !marks.some((mark) =>
            mark.chapter === range.chapter && mark.page === range.page &&
            mark.from === range.from && mark.to === range.to
          ));
          updateMarks([...marks, ...fresh]);
        }}
        ask={(page, text, from, to) => onAsk(chapter, page, text, from, to)}
        replying={replying}
        next={chapters[chapters.indexOf(chapter) + 1]}
        go={go}
        showProgress={showProgress}
        setShowProgress={setShowProgress}
      />
      <QuickActions onReview={notes.length ? reviewNotes : undefined} onSource={jump} book={book} chatOpen={chatOpen} onChat={onChat}
        onRevisit={(id) => {
          if (preview || chapter.id !== id) go(id);
          setShowProgress(true);
        }} />
    </main>
  );
}

function HighlightReview({ notes, openSource, close }: {
  notes: Highlight[];
  openSource: (mark: Highlight) => void;
  close: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const mark = notes[index];
  const last = index === notes.length - 1;

  return (
    <Panel kind="review" title="Review my highlights" close={close}>
      <div aria-live="polite" className="space-y-4 wrap-anywhere">
        <p className="text-xs font-medium text-teal-700 dark:text-teal-300">
          Note {index + 1} of {notes.length} · Ch. {mark.chapter} · Page {mark.page}
        </p>
        <p className="whitespace-pre-wrap text-lg font-medium leading-7">{mark.note}</p>
        {revealed ? (
          <blockquote className="max-h-[35dvh] overflow-auto" tabIndex={0}>
            {mark.text}
          </blockquote>
        ) : (
          <p className="text-zinc-500 dark:text-zinc-400">What did you highlight for this note?</p>
        )}
      </div>
      <footer className="mt-6 flex flex-wrap items-center justify-between gap-3">
        {revealed ? (
          <>
            <button className={button} onClick={() => openSource(mark)}>View in PDF ↗</button>
            <button className={primary} onClick={() => {
              if (last) return close();
              setRevealed(false);
              setIndex(index + 1);
            }}>{last ? "Finish" : "Next note"}</button>
          </>
        ) : (
          <button className={primary} onClick={() => setRevealed(true)}>Reveal passage</button>
        )}
      </footer>
    </Panel>
  );
}

interface ViewProps {
  controls: ReactNode;
  book: Book;
  chapter: Chapter;
  start: Position;
  url: string;
  marks: Highlight[];
  activePosition: RefObject<Position>;
  citation?: ChunkSource;
  note: (mark: Highlight) => void;
  highlight: (ranges: Highlight[]) => void;
  ask: (page: number, text: string, from: number, to: number) => void;
  replying: boolean;
  next?: Chapter;
  go: (chapter: number, page?: number, offset?: number) => void;
  showProgress: boolean;
  setShowProgress: (open: boolean) => void;
}

function ReadingReview({ book, chapter, count, go, close }: Pick<ViewProps, "book" | "chapter" | "go"> & {
  count: number;
  close: () => void;
}) {
  const dwell = readingData<number[]>(book, `pace:${chapter.id}`, []);
  const { covered, required, skipped, revisit, complete } = readingCoverage(dwell, count);
  return (
    <Panel kind="progress" title={`Ch. ${chapter.id} · ${chapter.title}`} close={close}>
      <p className="leading-6">A quick scan means you reached the end. For read credit, spend time on at least half of every page and 75% of the chapter overall.</p>
      <p className="mt-3 font-medium">
        {complete ? "You’ve covered enough of the chapter for read credit." : skipped
          ? `${skipped} ${skipped === 1 ? "page needs" : "pages need"} more reading time to reach halfway.`
          : `Every page is at least halfway read. Read ${required - covered} more sections to reach 75%.`}
      </p>
      {!!revisit.length && (
        <>
          <p className="mt-2 text-sm">Each page has ten sections. Choose a page to jump to its first missed section. Reading time counts while the page is visible and active.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {revisit.sort((a, b) => a.read - b.read).map(({ page, read, offset }) => (
              <button className={button} key={page} onClick={() => go(chapter.id, page, offset)}>
                Page {page} · {read}/10 read
              </button>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}

function ChapterView({ book, chapter, start, url, marks, highlight, activePosition, citation, note, ask, replying, next, go, controls, showProgress, setShowProgress }: ViewProps) {
  const [translation, setTranslation] = useState<{ page: number; range?: Highlight }[]>();
  const readingScroll = useRef({ top: 0, left: 0 });
  function openTranslation(entries: { page: number; range?: Highlight }[]) {
    window.getSelection()?.removeAllRanges();
    if (!translation && pane.current) {
      readingScroll.current = { top: pane.current.scrollTop, left: pane.current.scrollLeft };
    }
    setTranslation(entries);
  }
  const [info, setInfo] = useState<DocumentInfo | undefined>(() =>
    chapter.pages ? { pages: chapter.pages.length, ratio: chapter.pages[0].ratio } : undefined
  );
  const { pane, pages, tail, location, status, warning, zoom, setZoom, setMarker } =
    useReadingTracker(book, start, info?.pages, activePosition, !!citation);
  // Scrolling the marker should not rebuild the PDF's selectable word layers.
  const sheets = useMemo(() => {
    if (!info) return null;
    return Array.from({ length: info.pages }, (_, i) => (
      <PdfPage key={i} url={url} number={i + 1} local={chapter.pages?.[i]} renderPage={book.renderPage}
        citation={citation?.page === i + 1 ? citation : undefined}
        translation={translation?.find((item) => item.page === i + 1)}
        closeTranslation={() => {
          setTranslation(undefined);
          pane.current?.scrollTo(readingScroll.current);
        }}
        ratio={info.ratio} marks={marks.filter((m) => m.page === i + 1)} />
    ));
  }, [info, url, marks, citation, translation, pane, chapter.pages, book.renderPage]);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<Highlight[]>([]);
  const selection = selectionActions(selected);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    if (!url) return;
    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Missing PDF");
        return res.json();
      })
      .then(setInfo)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [url, attempt]);

  useEffect(() => {
    function selectionChanged() {
      const selection = window.getSelection();
      const stack = pages.current;
      if (!selection?.rangeCount || selection.isCollapsed || !stack?.contains(selection.anchorNode)
        || !stack.contains(selection.focusNode)) {
        setSelected([]);
        return;
      }
      if (selection.anchorNode?.parentElement?.closest("[data-translation]")) {
        setSelected([]);
        return;
      }
      const range = selection.getRangeAt(0);
      const ranges: Highlight[] = [];
      for (const element of stack.querySelectorAll<HTMLElement>("[data-page]")) {
        if (!range.intersectsNode(element)) continue;
        const words = Array.from(element.querySelectorAll<HTMLElement>("[data-word]"))
          .filter((word) => range.intersectsNode(word));
        if (words.length) {
          ranges.push({
            chapter: chapter.id, page: Number(element.dataset.page),
            from: Number(words[0].dataset.word), to: Number(words[words.length - 1].dataset.word),
            text: words.map((word) => word.textContent).join("").trim(),
          });
        }
      }
      setSelected(ranges);
    }
    document.addEventListener("selectionchange", selectionChanged);
    return () => document.removeEventListener("selectionchange", selectionChanged);
  }, [chapter.id, pages]);

  const nextLabel = !next ? "End of book" : location.end
    ? `Next chapter · ${next.title}`
    : "Scroll to the end to unlock the next chapter";

  return (
    <>
      <header className="flex min-h-14 shrink-0 items-center gap-1 border-b border-zinc-200 bg-white px-2 text-xs dark:border-zinc-800 dark:bg-zinc-900 @xl:gap-3 @xl:px-5">
        <Link href="/books" aria-label="Back to your books" title="Back to your books" className={action}>
          <ArrowRightIcon className="h-4 w-4 rotate-180" />
        </Link>
        {controls}
        {info && (
          <>
            <button aria-label={`Translate page ${location.page}`} title="Translate this page"
              className={action + " shrink-0"} onClick={() => openTranslation([{ page: location.page }])}>
              <span className="hidden @lg:inline">Translate page</span>
              <span className="@lg:hidden" aria-hidden="true">अ/A</span>
            </button>
            <span className="shrink-0 tabular-nums text-zinc-500">{location.page} / {info.pages}</span>
            <div className="hidden items-center gap-1 @xl:flex">
              <button aria-label="Zoom out" className={action} disabled={zoom <= 75} onClick={() => setZoom(zoom - 25)}>−</button>
              <span>{zoom}%</span>
              <button aria-label="Zoom in" className={action} disabled={zoom >= 200} onClick={() => setZoom(zoom + 25)}>+</button>
            </div>
          </>
        )}
        {!citation && status === "quick-scan" && (
          <button className={action + " shrink-0 text-teal-800 underline dark:text-teal-200"}
            aria-haspopup="dialog" onClick={() => setShowProgress(true)}>Quick scan</button>
        )}
        {status === "completed" && <span role="status" className="shrink-0 text-xs">Read</span>}
        <button
          aria-label="Next chapter"
          title={nextLabel}
          disabled={!next || !location.end}
          onClick={() => next && go(next.id)}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-zinc-900 text-white transition-colors enabled:hover:bg-zinc-700 disabled:bg-zinc-100 disabled:text-zinc-400 dark:bg-zinc-100 dark:text-zinc-900 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-600"
        >
          <span className="text-xl leading-none" aria-hidden="true">›</span>
        </button>
      </header>
      {showProgress && info && (
        <ReadingReview book={book} chapter={chapter} count={info.pages} go={go} close={() => setShowProgress(false)} />
      )}
      {warning && <p role="alert" className="p-2 text-xs">Couldn’t save your reading position in this browser.</p>}
      {failed ? (
        <div className="m-auto p-6 text-center text-sm" role="alert">
          <p>Couldn’t open this PDF. Check the reading server and try again.</p>
          <button className="mt-4 underline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Retry</button>
          {url && (
            <a href={`${ostepUrl}${chapter.slug}.pdf#page=${Math.max(1, start.page)}`}
              target="_blank" rel="noopener noreferrer" className="ml-5 underline">
              Open chapter on the authors’ website ↗
            </a>
          )}
        </div>
      ) : !info ? (
        <p role="status" className="m-auto text-sm">Opening chapter…</p>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col px-8 @xl:px-10">
          <div ref={pane} data-reader-viewport tabIndex={0} aria-label="Scrollable PDF pages" className="min-h-0 flex-1 overflow-auto overscroll-contain [scrollbar-width:none] [overflow-anchor:none] [&::-webkit-scrollbar]:hidden">
            <div ref={pages} className="sticky mx-auto flex flex-col [container-type:inline-size]" style={{ gap: PAGE_GAP, width: `calc(${zoom}% - 16px)`, maxWidth: zoom * 9 }}>
              {sheets}
            </div>
            <div ref={tail} aria-hidden="true" />
          </div>
          <ReadingRail y={location.y} onMove={setMarker} />
          {!!selected.length && (
            <div className="absolute left-1/2 top-16 z-20 flex w-max max-w-[95%] -translate-x-1/2 flex-wrap justify-center gap-1 rounded-xl border border-zinc-200 bg-white p-2 text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-900" onMouseDown={(event) => event.preventDefault()}>
              <button className="rounded-md bg-yellow-200 px-3 py-1.5 font-medium text-zinc-900" onClick={() => highlight(selected)}>Highlight</button>
              <button className={action} disabled={!selection.note} onClick={() => selection.note && note(selection.note)}>Note</button>
              <button className={action} onClick={() => openTranslation(
                selected.map((range) => ({ page: range.page, range }))
              )}>Translate</button>
              <button className={action} disabled={replying || !selection.chat} onClick={() => {
                const passage = selection.chat;
                if (!passage) return;
                ask(passage.page, passage.text, passage.from, passage.to);
                window.getSelection()?.removeAllRanges();
              }}>Ask chat</button>
              {selection.hint && <p role="status" className="w-full max-w-72 text-center text-xs">{selection.hint}</p>}
            </div>
          )}
        </div>
      )}
    </>
  );
}

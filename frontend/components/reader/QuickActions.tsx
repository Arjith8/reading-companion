"use client";

import { Panel, TranslateButton, primary } from "./PassageTools";
import VoiceRevision from "./VoiceRevision";
import { useEffect, useRef, useState } from "react";
import { BookOpenIcon, ChatIcon, ListChecksIcon } from "@/components/ui/icons";
import { BACKEND_URL } from "@/lib/api";
import type { Book } from "@/lib/book";
import { completedChapters, loadProgress } from "@/lib/storage";
import type { Chapter, ChunkSource, StudyCard, StudyMode } from "@/lib/types";

function isLesson(ch: Chapter) {
  return ch.slug && ch.slug !== "intro" && !/(^|[-_])(dialogue|preface|contents|foreword|toc|appendix|dedication|glossary|index|prologue)([-_]|$)/i.test(ch.slug);
}

const actions = [
  { id: "quiz", Icon: ListChecksIcon, label: "Quiz", hint: "Test recent chapters" },
  { id: "revise", Icon: BookOpenIcon, label: "Revise", hint: "Recall older chapters" },
  { id: "chat", Icon: ChatIcon, label: "Chat", hint: "Ask about your reading" },
] as const;

interface PracticeProps {
  book: Book;
  onRevisit: (chapter: number) => void;
  onSource: (source: ChunkSource) => void;
  onReview?: () => void;
}

interface QuickActionProps extends PracticeProps {
  chatOpen: boolean;
  onChat: () => void;
}

export default function QuickActions({ book, chatOpen, onChat, onSource, onReview, onRevisit }: QuickActionProps) {
  const [mode, setMode] = useState<StudyMode>();
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <div
      role="group"
      aria-label="Quick actions"
      className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-11 z-20 flex rounded-full bg-zinc-900 p-1 text-white shadow-lg sm:right-14 dark:bg-zinc-100 dark:text-zinc-900"
    >
      {actions.map(({ id, Icon, label, hint }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          aria-expanded={id === "chat" ? chatOpen : undefined}
          aria-controls={id === "chat" && chatOpen ? "reader-chat" : undefined}
          aria-haspopup={id === "chat" ? undefined : "dialog"}
          aria-describedby={`reader-hint-${id}`}
          className="group grid size-11 place-items-center rounded-full transition-colors hover:bg-white/15 aria-expanded:bg-white/20 dark:aria-expanded:bg-black/15 focus-visible:outline-2 focus-visible:outline-offset-2 dark:hover:bg-black/10"
          onClick={(event) => {
            trigger.current = event.currentTarget;
            if (id === "chat") onChat();
            else setMode(id);
          }}
        >
          <Icon className="size-5" />
          <span
            id={`reader-hint-${id}`}
            role="tooltip"
            className="pointer-events-none invisible absolute bottom-full right-0 mb-2 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600 shadow-md group-[:hover]:visible group-focus-visible:visible dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <strong aria-hidden="true" className="mr-2 font-semibold text-zinc-900 dark:text-white">{label}</strong>
            {id === "chat" && chatOpen ? "Close chat" : hint}
          </span>
        </button>
      ))}
      {mode && (
        <StudySession onRevisit={onRevisit} onReview={onReview} onSource={onSource} book={book} mode={mode} onClose={() => {
          setMode(undefined);
          trigger.current?.focus();
        }} />
      )}
    </div>
  );
}

interface StudyProps extends PracticeProps {
  mode: StudyMode;
  onClose: () => void;
}

function StudySession({ book, mode, onClose, onSource, onReview, onRevisit }: StudyProps) {
  const [cards, setCards] = useState<StudyCard[]>([]);
  const [error, setError] = useState("");
  const [scans, setScans] = useState<Chapter[]>();
  const locked = scans !== undefined;
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<string>();
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const quiz = mode === "quiz";
  const card = cards[index];

  useEffect(() => {
    const controller = new AbortController();
    async function prepare() {
      const completed = completedChapters(book)
        .filter(isLesson)
        .map(({ slug, finished_at }) => ({ slug, finished_at }));
      if (!completed.length) {
        setScans(loadProgress(book.id, book.parts).flatMap(part => part.chapters)
          .filter(ch => isLesson(ch) && ch.status === "quick-scan"));
        return;
      }
      const response = await fetch(`${BACKEND_URL}/study`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, completed }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok || !data.cards?.length) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Couldn’t prepare a session. Please try again.");
      }
      if (!controller.signal.aborted) setCards(data.cards);
    }
    const timer = setTimeout(() => {
      prepare().catch((err) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Try again in a moment.");
      });
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [book, mode, round]);

  function restart() {
    setChoice(undefined);
    setCards([]);
    setScore(0);
    setError("");
    setIndex(0);
    setRound(round + 1);
  }

  return (
    <Panel title={quiz ? "Quiz" : "Revise"} kind={quiz ? "quiz" : "revise"} close={onClose}
      subtitle={locked ? undefined : quiz ? "Recent finishes come up more often." : "Earlier finishes come up more often."}>
      <div key={index} aria-live="polite">
        {locked ? (
          <>
            <p className="mb-2 text-lg font-semibold tracking-tight">One chapter away</p>
            <p className="leading-6">Finish a main chapter to unlock {quiz ? "your first quiz" : "revision cards"}. Read at least half of each page and 75% of the chapter overall. Introductions and dialogues don’t count.</p>
            {scans.length > 0 && (
              <div className="mt-4 space-y-2">
                <p>You reached the end of a chapter, but some pages need more reading time. Pick a quick scan to find them.</p>
                {scans.map(ch => (
                  <button key={ch.id} className={primary + " block text-left"} onClick={() => {
                    onClose();
                    onRevisit(ch.id);
                  }}>Revisit Ch. {ch.id} · {ch.title}</button>
                ))}
              </div>
            )}
            {onReview ? (
              <button className={primary + " mt-5"} onClick={() => {
                onClose();
                onReview();
              }}>Review my highlights</button>
            ) : (
              <p className="mt-3">Save a note on a passage to review it from Highlights at any time.</p>
            )}
          </>
        ) : error ? (
          <>
            <p role="alert">{error}</p>
            <button className={primary + " mt-5"} onClick={restart}>Try again</button>
          </>
        ) : !cards.length ? (
          <p role="status">Preparing {quiz ? "questions" : "flashcards"} from your completed chapters…</p>
        ) : !card ? (
          <>
            <p className="text-xl font-semibold">{quiz ? `${score} of ${cards.length} correct` : `${cards.length} cards reviewed`}</p>
            <button className={primary + " mt-5"} onClick={restart}>Another round</button>
          </>
        ) : (
          <>
            <button className="max-w-full truncate text-left text-xs font-medium text-teal-700 underline underline-offset-2 dark:text-teal-300"
              onClick={() => {
                onClose();
                onSource(card.source ?? {
                  chapter_num: card.chapter, chapter_slug: String(card.chapter), chapter_title: card.title,
                  section: null, score: 1,
                });
              }}>
              {index + 1} / {cards.length} · Ch. {card.chapter} · {card.title}
              {card.source?.page && ` · p. ${card.source.page}`} ↗
            </button>
            <h3 className="mt-3 text-xl font-semibold leading-7 tracking-tight">{card.question}</h3>
            <TranslateButton text={[
              card.question,
              ...(quiz ? card.options : []),
              ...(choice ? [card.answer, card.explanation] : []),
            ].join("\n\n")} />
            {quiz ? (
              <div className="mt-5 space-y-2">
                {card.options.map((option) => (
                  <button
                    key={option}
                    disabled={choice != null}
                    onClick={() => {
                      setChoice(option);
                      if (option === card.answer) setScore(score + 1);
                    }}
                    className={`block w-full rounded-xl border px-4 py-3 text-left ${
                      choice && option === card.answer ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950"
                        : option === choice ? "border-red-400 bg-red-50 dark:bg-red-950"
                        : "border-zinc-200 enabled:hover:border-zinc-500 dark:border-zinc-700"
                    }`}
                  >{option}</button>
                ))}
              </div>
            ) : !choice && (
              <VoiceRevision key={index} book={book} card={card} reveal={() => setChoice(card.answer)} />
            )}
            {choice && (
              <div className="mt-5 space-y-3 rounded-xl bg-teal-800/5 p-4 dark:bg-teal-200/10">
                <p className="font-semibold">{quiz && (choice === card.answer ? "Correct. " : "Correct answer · ")}{card.answer}</p>
                <p className="leading-6">{card.explanation}</p>
                <button className={primary} onClick={() => { setIndex(index + 1); setChoice(undefined); }}>
                  {index + 1 === cards.length ? "Finish" : quiz ? "Next question" : "Next card"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}

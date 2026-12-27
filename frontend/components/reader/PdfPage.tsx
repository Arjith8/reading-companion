"use client";

import { useEffect, useRef, useState } from "react";
import type { Word } from "@/lib/pdfText";
import type { ChunkSource } from "@/lib/types";
import PdfTranslation from "./PdfTranslation";
import type { Highlight } from "@/lib/reading";

interface PageData {
  image: string;
  words: Word[];
}

interface Props {
  url: string;
  number: number;
  ratio: number;
  marks: Highlight[];
  citation?: ChunkSource;
  translation?: { range?: Highlight };
  closeTranslation: () => void;
}

export default function PdfPage({ url, number, ratio, marks, translation, closeTranslation, citation }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<PageData>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      fetch(`${url}/pages/${number}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error("Page unavailable");
          return response.json();
        })
        .then(setPage)
        .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, { rootMargin: "600px" });
    observer.observe(element.current!);
    return () => {
      controller.abort();
      observer.disconnect();
    };
  }, [url, number, attempt]);

  useEffect(() => {
    if (!page || !citation || citation.word_start == null) return;
    const word = element.current?.querySelector<HTMLElement>('[data-cited]');
    if (!word) return;
    const viewport = element.current?.closest<HTMLElement>("[data-reader-viewport]");
    if (!viewport) return;
    const target = word.getBoundingClientRect();
    const bounds = viewport.getBoundingClientRect();
    viewport.scrollTop += target.top - bounds.top - bounds.height * 0.23;
    if (target.left < bounds.left || target.right > bounds.right) {
      viewport.scrollLeft += target.left - bounds.left - bounds.width * 0.15;
    }
  }, [page, citation]);

  return (
    <div
      ref={element}
      aria-label={`Page ${number}`}
      data-page={number}
      data-loaded={page ? "true" : undefined}
      className="relative mx-auto grid w-full place-items-center bg-white bg-cover text-sm text-zinc-500 shadow-sm"
      style={{ aspectRatio: ratio, backgroundImage: page && `url(data:image/webp;base64,${page.image})` }}
    >
      {failed ? (
        <button className="underline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
          Retry page {number}
        </button>
      ) : !page ? (
        <span>Opening page {number}…</span>
      ) : (
        <div className="absolute inset-0 cursor-text select-text overflow-hidden text-transparent">
          {page.words.map(([word, x, y, width, height], index) => {
            const cited = citation?.word_start != null && citation.word_end != null
              && index >= citation.word_start && index <= citation.word_end;
            const active = translation?.range;
            const marked = marks.some((m) => m.from <= index && m.to >= index);
            return (
              <span
                key={index}
                data-word={index}
                data-cited={cited || undefined}
                className={`absolute whitespace-pre leading-none selection:bg-sky-400/40 ${cited ? "bg-teal-300/55 mix-blend-multiply" :
                  active && active.from <= index && active.to >= index ? "bg-sky-300/40" :
                  marked ? "bg-yellow-300/55 mix-blend-multiply" : ""}`}
                style={{
                  left: x + "%", top: y + "%", width: width + "%", height: height + "%",
                  fontSize: `${height / ratio}cqw`, fontFamily: "serif",
                }}
              >{word} </span>
            );
          })}
        </div>
      )}
      {page && translation && (
        <PdfTranslation key={translation.range ? translation.range.from + "-" + translation.range.to : "page"}
          words={page.words} range={translation.range} close={closeTranslation} />
      )}
    </div>
  );
}

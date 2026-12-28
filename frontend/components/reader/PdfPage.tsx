"use client";

import { useEffect, useRef, useState } from "react";
import type { Word } from "@/lib/pdfText";
import type { Book } from "@/lib/book";
import type { BookPage, ChunkSource } from "@/lib/types";
import PdfTranslation from "./PdfTranslation";
import type { Highlight } from "@/lib/reading";

interface PageData {
  image: string;
  words: Word[];
}

interface Props {
  url: string;
  local?: BookPage;
  renderPage?: Book["renderPage"];
  number: number;
  ratio: number;
  marks: Highlight[];
  citation?: ChunkSource;
  translation?: { range?: Highlight };
  closeTranslation: () => void;
}

export default function PdfPage({ url, local, renderPage, number, ratio, marks, translation, closeTranslation, citation }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<PageData>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const releaseOutsideView = !!local && !translation && !citation;
  useEffect(() => {
    let pending: AbortController | undefined;
    async function load(signal: AbortSignal): Promise<PageData> {
      if (local) {
        const image = renderPage ? await renderPage(local.number, signal) : "";
        return { image, words: local.words };
      }
      const response = await fetch(`${url}/pages/${number}`, { signal });
      if (!response.ok) throw new Error("Page unavailable");
      const data = await response.json();
      return { ...data, image: "data:image/webp;base64," + data.image };
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        if (releaseOutsideView) {
          pending?.abort();
          setPage(undefined);
        }
        return;
      }
      if (!releaseOutsideView) observer.disconnect();
      else pending?.abort();
      const controller = new AbortController();
      pending = controller;
      load(controller.signal)
        .then(value => { if (!controller.signal.aborted) setPage(value); })
        .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, { rootMargin: "600px" });
    observer.observe(element.current!);
    return () => {
      pending?.abort();
      observer.disconnect();
    };
  }, [url, number, attempt, local, renderPage, releaseOutsideView]);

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

  const plain = local && !renderPage;
  const dimensions = local ? Math.max(ratio / local.ratio, 1) : 1;
  return (
    <div
      ref={element}
      aria-label={`Page ${number}`}
      data-page={number}
      data-loaded={page ? "true" : undefined}
      className="relative mx-auto grid w-full place-items-center bg-white bg-cover text-sm text-zinc-500 shadow-sm"
      style={{ aspectRatio: ratio, backgroundImage: page?.image ? `url(${page.image})` : undefined, backgroundSize: local ? "contain" : undefined, backgroundPosition: "center", backgroundRepeat: "no-repeat" }}
    >
      {failed ? (
        <button className="underline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
          Retry page {number}
        </button>
      ) : !page ? (
        <span>Opening page {number}…</span>
      ) : (
        <div className={`absolute inset-0 m-auto cursor-text select-text overflow-hidden ${plain ? "text-zinc-900" : "text-transparent"}`}
          style={{ width: 100 / dimensions + "%", height: local ? 100 * Math.min(1, ratio / local.ratio) + "%" : "100%" }}>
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
                  fontSize: `${height / (local?.ratio ?? ratio) / dimensions}cqw`, fontFamily: plain ? "monospace" : "serif",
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

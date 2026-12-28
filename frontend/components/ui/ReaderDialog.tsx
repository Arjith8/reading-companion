"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";

const labels = {
  paper: "Paper companion",
  add: "Your library",
  goal: "Reading rhythm",
  note: "In the margins",
  translate: "Language desk",
  review: "From your notes",
  progress: "Reading progress",
  scan: "Document AI",
  quiz: "Quick quiz",
  revise: "Memory check",
  delete: "Chat history",
  return: "Welcome back",
  proud: "Proud of you",
};

interface Props {
  title: string;
  kind: keyof typeof labels;
  close: () => void;
  children: ReactNode;
  subtitle?: string;
}

export default function ReaderDialog({ title, kind, close, children, subtitle }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = ref.current!;
    window.getSelection()?.removeAllRanges();
    modal.showModal();
    return () => modal.close();
  }, []);

  const proud = kind === "proud";
  const returning = kind === "return" || proud;
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}
      className="reader-dialog" data-kind={returning ? "return" : kind}>
      <header className="reader-heading">
        {returning ? (
          <picture>
            <source media="(prefers-reduced-motion: reduce)" srcSet={proud ? "/bookcat-proud-still.png" : "/bookcat-still.png"} />
            <Image unoptimized src={proud ? "/bookcat-proud.gif" : "/bookcat.gif"}
              alt={proud ? "A cat wells up with pride, then bursts into happy tears over its book." : "A sleepy cat peeks over an open book and sends hearts."} width={648} height={264} />
          </picture>
        ) : (
          <Image src="/bookcat.png" unoptimized width={76} height={57} alt="" className="reader-cat" />
        )}
        {!returning && (
          <>
            <div className="reader-eyebrow">{labels[kind]}</div>
            <h2>{title}</h2>
          </>
        )}
        <button type="button" onClick={close} aria-label="Close" title="Close" className="reader-close">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="m3 3 10 10M13 3 3 13" />
          </svg>
        </button>
      </header>
      <div className="reader-body">
        {subtitle && <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-300">{subtitle}</p>}
        {children}
      </div>
    </dialog>
  );
}

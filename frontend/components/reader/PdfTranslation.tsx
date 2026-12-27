"use client";

import { useEffect, useRef, useState } from "react";
import { passageText, type Word } from "@/lib/pdfText";
import type { Highlight } from "@/lib/reading";
import { TranslatedText } from "./PassageTools";

const languages = [
  ["en-IN", "Original"],
  ["hi-IN", "हिन्दी", "Hindi"],
  ["ta-IN", "தமிழ்", "Tamil"],
] as const;

interface Props {
  words: Word[];
  range?: Highlight;
  close: () => void;
}

export default function PdfTranslation({ words, range, close }: Props) {
  const [language, setLanguage] = useState("en-IN");
  const [translated, setTranslated] = useState<string[]>([]);
  const controls = useRef<HTMLDivElement>(null);
  const start = range ? words[range.from]?.[2] ?? 0 : 0;
  const finish = range ? words[range.to]?.[2] ?? start : 100;
  const text = range ? passageText(words.slice(range.from, range.to + 1)) : passageText(words);
  const original = language === "en-IN";
  const lower = (start + finish) / 2 > 50;
  const position = range
    ? { [lower ? "bottom" : "top"]: Math.max(1, lower ? 99 - finish : start - 1) + "%" }
    : { insetBlock: 0 };

  useEffect(() => {
    const toolbar = controls.current!;
    toolbar.scrollIntoView({ block: "nearest", inline: "nearest" });
    toolbar.focus({ preventScroll: true });
  }, []);

  return (
    <section data-translation role="region" aria-label={range ? "Passage translation" : "Page translation"}
      className={`absolute z-10 flex flex-col text-zinc-900 dark:text-zinc-100 ${original ? "pointer-events-none" : "bg-white dark:bg-zinc-950"} ${
        range ? "inset-x-[3%] max-h-[min(92%,70dvh)] rounded-xl shadow-[0_2px_14px_#0002] ring-1 ring-teal-800/20" : "inset-x-0"
      }`}
      style={position}
      onKeyDown={(event) => { if (event.key === "Escape") close(); }}
    >
      <div ref={controls} tabIndex={-1} aria-label="Translation controls"
        className={`pointer-events-auto sticky top-0 z-10 mx-auto flex max-w-full shrink-0 flex-wrap items-center justify-center gap-0.5 rounded-xl border border-zinc-200 bg-white p-1 font-sans text-xs shadow-md outline-none dark:border-zinc-700 dark:bg-zinc-900 ${range && original ? (lower ? "translate-y-full" : "-translate-y-full") : ""}`}>
        {languages.map(([code, label, name]) => (
          <button key={code} aria-pressed={language === code} aria-label={name || label} lang={code}
            className="rounded-lg px-2 py-2 font-medium hover:bg-zinc-100 aria-pressed:bg-teal-800 aria-pressed:text-white dark:hover:bg-zinc-700"
            onClick={() => {
              setLanguage(code);
              if (code !== "en-IN" && !translated.includes(code)) setTranslated([...translated, code]);
            }}>{label}</button>
        ))}
        <button aria-label="Close translation" title="Close translation"
          className="rounded-lg px-2 py-1 text-lg leading-6 hover:bg-zinc-100 dark:hover:bg-zinc-700" onClick={close}>×</button>
      </div>
      {!text && <p className="pointer-events-auto bg-white p-4 text-center text-sm dark:bg-zinc-900">
        No selectable text on this page.
      </p>}
      {translated.map((target) => (
        <div key={target} hidden={language !== target}
          className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-[6%] py-4 text-[clamp(16px,2.3cqw,26px)]"
          tabIndex={0} aria-label="Translated text">
          <TranslatedText text={text} target={target} active={language === target} />
        </div>
      ))}
    </section>
  );
}

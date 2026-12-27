"use client";

import Panel from "@/components/ui/ReaderDialog";
import { useEffect, useRef, useState } from "react";
import { BACKEND_URL, synthesizeSpeech } from "@/lib/api";
import { splitPassage } from "@/lib/pdfText";
import type { Highlight } from "@/lib/reading";
import { useDictation } from "../chat/useDictation";

export const button = "rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-600 dark:hover:bg-zinc-800";
export const primary = "reader-cta rounded-xl bg-teal-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-teal-200 dark:text-teal-950";

export async function request<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(BACKEND_URL + "/reader/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Try a shorter selection.");
  return result;
}

export { Panel };

export function Listen({ text, language = "en-IN" }: { text: string; language?: string }) {
  const [status, setStatus] = useState("Listen");
  const player = useRef<HTMLAudioElement | undefined>(undefined);
  function stop() {
    if (player.current) {
      player.current.pause();
      URL.revokeObjectURL(player.current.src);
      player.current = undefined;
    }
  }
  useEffect(() => stop, []);
  async function play() {
    if (player.current) {
      stop();
      setStatus("Listen");
      return;
    }
    const chunks = splitPassage(text, 2000);
    async function next(index: number) {
      const audio = new Audio();
      player.current = audio;
      setStatus("Loading…");
      try {
        const wav = await synthesizeSpeech(chunks[index], language);
        if (player.current !== audio) return;
        audio.src = URL.createObjectURL(wav);
        audio.onended = () => {
          if (player.current !== audio) return;
          stop();
          if (index + 1 < chunks.length) void next(index + 1);
          else setStatus("Listen");
        };
        await audio.play();
        if (player.current === audio) setStatus("Stop");
      } catch {
        if (player.current === audio) { stop(); setStatus("Retry audio"); }
      }
    }
    if (chunks.length) await next(0);
  }
  return <button className={button} onClick={play}>{status}</button>;
}

export function Translation({ text }: { text: string }) {
  const [target, setTarget] = useState("hi-IN");
  return (
    <div className="space-y-4">
      <select className={button + " dark:bg-zinc-900"} aria-label="Translation language"
        value={target} onChange={(event) => setTarget(event.target.value)}>
        <option value="hi-IN">Hindi · हिन्दी</option>
        <option value="ta-IN">Tamil · தமிழ்</option>
      </select>
      <div className="grid gap-4 sm:grid-cols-2">
        <p className="whitespace-pre-wrap leading-6 text-zinc-500">{text}</p>
        <TranslatedText key={target} text={text} target={target} />
      </div>
    </div>
  );
}

function Block({ text, target, active }: { text: string; target: string; active: boolean }) {
  const [result, setResult] = useState("");
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      request<{ text: string }>("translate", { text, target }, controller.signal)
        .then((data) => { if (!controller.signal.aborted) setResult(data.text); })
        .catch(() => { if (!controller.signal.aborted) setError(true); });
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [target, text, retry]);

  if (error) return (
    <p role="alert" className="text-sm">
      Couldn’t translate this part.{" "}
      <button className="underline" onClick={() => { setError(false); setRetry(retry + 1); }}>Retry</button>
    </p>
  );
  if (!result) return <p role="status" className="text-sm text-teal-700">Translating…</p>;
  return (
    <div className="space-y-2">
      <p className="whitespace-pre-wrap wrap-anywhere" lang={target}>{result}</p>
      {active && <Listen text={result} language={target} />}
    </div>
  );
}

export function TranslatedText({ text, target, active = true }: { text: string; target: string; active?: boolean }) {
  return (
    <div className="space-y-4 leading-[1.9]" aria-live="polite">
      {splitPassage(text).map((part, i) => (
        <Block active={active} key={target + i + part} text={part} target={target} />
      ))}
    </div>
  );
}

export function HighlightNote({ mark, save }: { mark: Highlight; save: (note: string) => void }) {
  const [note, setNote] = useState(mark.note ?? "");
  const { phase, toggle, error } = useDictation(true, (text) => {
    setNote((draft) => [draft, text].filter(Boolean).join(" "));
  }, mark.text);
  return (
    <div className="space-y-4">
      <blockquote className="max-h-36 overflow-auto border-l-2 border-amber-300 pl-3 leading-6">{mark.text}</blockquote>
      <textarea aria-label="Highlight note" rows={5} value={note} onChange={(e) => setNote(e.target.value)}
        className="w-full resize-y rounded-xl border border-zinc-300 bg-white/50 p-3 text-base leading-6 focus:border-teal-600 dark:border-zinc-600 dark:bg-black/20"
        placeholder="Explain the idea in your own words…" />
      <p className="text-xs text-zinc-500">Record up to 30 seconds. Notes are saved in this browser.</p>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className={button} disabled={phase === "requesting" || phase === "transcribing"} onClick={toggle}>
          {phase === "recording" ? "Stop recording" : phase === "transcribing" ? "Transcribing…" : "Dictate note"}
        </button>
        <button className={primary} disabled={phase !== "idle"} onClick={() => save(note.trim())}>Save note</button>
      </div>
    </div>
  );
}

export function TranslateButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (!text.trim() || text.length > 2000) return null;
  return (
    <>
      <button className="rounded-full px-2 py-1 text-xs text-zinc-500 hover:underline dark:text-zinc-400"
        onClick={() => setOpen(true)}>Translate</button>
      {open && (
        <Panel kind="translate" title="Translate" close={() => setOpen(false)}>
          <Translation text={text} />
        </Panel>
      )}
    </>
  );
}

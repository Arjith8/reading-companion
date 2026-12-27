"use client";

import { useEffect, useRef, useState } from "react";
import { button, Panel, primary, request } from "./PassageTools";

type Region = { kind: string; text: string; box: [number, number, number, number] };
type Sheet = { image: string; blocks: Region[] };

export default function ScanLab({ close }: { close: () => void }) {
  const [sheet, setSheet] = useState<Sheet>();
  const [selected, setSelected] = useState(0);
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState("");
  const [parsing, setParsing] = useState(false);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const source = useRef<HTMLButtonElement>(null);
  const region = sheet?.blocks[selected];

  useEffect(() => {
    const controller = new AbortController();
    request<Sheet>("scan", undefined, controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setSelected(Math.max(0, data.blocks.findIndex((b) => b.kind === "table")));
        setSheet(data);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setError("Couldn’t open the sample.");
    });
    return () => controller.abort();
  }, [attempt]);

  async function parse() {
    if (!sheet) return;
    setParsing(true);
    setError("");
    setReply("");
    setBusy(true);
    try {
      const { blocks } = await request<Pick<Sheet, "blocks">>("scan/parse", {});
      setSheet({ ...sheet, blocks });
      setSelected(Math.max(0, blocks.findIndex((b) => b.kind === "table")));
      setLive(true);
    } catch {
      setError("Couldn’t refresh. The saved scan is still available.");
    } finally {
      setBusy(false);
      setParsing(false);
    }
  }

  async function ask() {
    setBusy(true);
    setReply("");
    setError("");
    try {
      const data = await request<{ answer: string }>("scan", { block: selected, question, live });
      setReply(data.answer);
    } catch {
      setError("Couldn’t answer. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel kind="scan" title="Scan lab" close={close}>
      {!sheet ? error ? <button className={button} onClick={() => { setError(""); setAttempt(attempt + 1); }}>Retry scan</button>
        : <p role="status">Opening sample…</p> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span>Select a region on this sample page to ask about it.</span>
            {live ? <span>Parsed by Document AI</span> :
              <button className="underline" disabled={busy} onClick={parse}>{parsing ? "Parsing page…" : "Refresh with Document AI"}</button>}
          </div>
          <div className="relative aspect-[11/8] overflow-hidden rounded-lg border border-zinc-300 bg-white bg-contain bg-no-repeat"
            style={{ backgroundImage: `url(data:image/webp;base64,${sheet.image})` }}>
            {sheet.blocks.map(({ box: [x, y, endX, endY], kind, text }, index) => (
              <button key={index} ref={selected === index ? source : undefined}
                className="absolute rounded-sm border border-transparent hover:border-teal-600 hover:bg-teal-400/10 aria-pressed:border-teal-700 aria-pressed:bg-teal-300/20"
                aria-label={kind + " · " + text.slice(0, 70)} aria-pressed={selected === index}
                style={{ left: x * 100 + "%", top: y * 100 + "%", width: (endX - x) * 100 + "%", height: (endY - y) * 100 + "%" }}
                disabled={busy} onClick={() => { setSelected(index); setReply(""); setError(""); }} />
            ))}
          </div>
          <p className="whitespace-pre-wrap text-xs leading-5 text-zinc-600 dark:text-zinc-300">{region?.text}</p>
          <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void ask(); }}>
            <input className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600"
              aria-label="Question about selection" placeholder="Which layout reads fastest?" maxLength={500}
              value={question} disabled={busy} onChange={(e) => setQuestion(e.target.value)} />
            <button className={primary} disabled={!question.trim() || busy}>{busy && !parsing ? "Asking…" : "Ask"}</button>
          </form>
          {error && <p role="alert">{error}</p>}
          {reply && <div aria-live="polite" className="leading-6">
            <p>{reply}</p>
            <button className="mt-2 text-teal-700 underline dark:text-teal-300" onClick={() => {
              source.current?.focus();
              source.current?.scrollIntoView({ block: "center", behavior: "smooth" });
            }}>View source · Page 1 · {region?.kind}</button>
          </div>}
        </div>
      )}
    </Panel>
  );
}

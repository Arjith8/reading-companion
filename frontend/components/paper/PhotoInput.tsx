"use client";

import { useEffect, useRef, useState } from "react";
import { button } from "../reader/PassageTools";

interface Props {
  kind: "barcode" | "cover" | "passage";
  accept: (text: string) => void;
}

const labels = { barcode: "Scan ISBN", cover: "Scan cover", passage: "Take a photo" };

export default function PhotoInput({ kind, accept }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function scan(file?: File) {
    if (!file || busy) return;
    const task = new AbortController();
    pending.current = task;
    setBusy(true);
    setError("");
    try {
      const { scanPhoto } = await import("@/lib/photoText");
      const text = await scanPhoto(file, kind === "barcode", task.signal);
      if (!task.signal.aborted) accept(text);
    } catch {
      if (task.signal.aborted) return;
      setError(kind === "barcode"
        ? "Couldn’t read the ISBN. Try a clear photo of the back barcode or type the number."
        : "Couldn’t read this photo. Try a closer, well-lit shot of printed English, or type the text.");
    } finally {
      if (!task.signal.aborted) setBusy(false);
    }
  }

  function pick(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    void scan(file);
  }

  return (
    <div className="space-y-2">
      <input hidden type="file" capture="environment" accept="image/*" ref={camera} aria-label={labels[kind]}
        onChange={event => pick(event.target)} />
      <input hidden type="file" accept="image/*" ref={files} aria-label={`Choose ${kind} photo`}
        onChange={event => pick(event.target)} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} className={button} onClick={() => camera.current?.click()}>
          {labels[kind]}
        </button>
        <button type="button" disabled={busy} className={button} onClick={() => files.current?.click()}>
          Choose photo
        </button>
      </div>
      {busy && <p role="status" className="text-sm">Reading the photo on this device…</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </div>
  );
}

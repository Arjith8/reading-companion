"use client";

import { useEffect, useRef, useState } from "react";
import { transcribeAudio } from "@/lib/api";

type Phase = "idle" | "requesting" | "recording" | "transcribing";

export function useDictation(active: boolean, onText: (text: string) => void, context?: string) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      // Discard an unfinished recording when the reader leaves chat.
      pending.current?.abort();
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
    };
  }, [active]);

  async function toggle() {
    if (recorder.current?.state === "recording") {
      recorder.current.stop();
      return;
    }
    if (pending.current && !pending.current.signal.aborted) return;

    setError("");
    setPhase("requesting");
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) return;
      const mic = new MediaRecorder(stream);
      recorder.current = mic;
      const audio = await new Promise<Blob>((resolve, reject) => {
        const chunks: Blob[] = [];
        mic.ondataavailable = ({ data }) => chunks.push(data);
        mic.onerror = reject;
        mic.onstop = () => resolve(new Blob(chunks, { type: mic.mimeType }));
        if (context) {
          const timer = setTimeout(() => {
            if (mic.state === "recording") mic.stop();
          }, 29000);
          mic.addEventListener("stop", () => clearTimeout(timer), { once: true });
        }
        mic.start();
        setPhase("recording");
      });
      stream.getTracks().forEach((track) => track.stop());
      if (signal.aborted) return;
      setPhase("transcribing");
      const text = (await transcribeAudio(audio, signal, context)).trim();
      if (text) onText(text);
      else setError("No speech detected. Try again.");
    } catch {
      if (!signal.aborted) {
        setError(stream ? "Couldn’t transcribe audio. Try again." : "Allow microphone access to dictate.");
      }
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      if (pending.current === controller) {
        pending.current = null;
        recorder.current = null;
        setPhase("idle");
      }
    }
  }

  return { toggle, phase, error };
}

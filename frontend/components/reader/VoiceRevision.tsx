"use client";

import { useEffect, useRef, useState } from "react";
import type { ConversationAgent } from "@sarvam/voice-agents-sdk/browser";
import { BACKEND_URL } from "@/lib/api";
import type { Book } from "@/lib/book";
import { completedChapters } from "@/lib/storage";
import type { StudyCard } from "@/lib/types";
import { useDictation } from "../chat/useDictation";
import { button, Listen, request } from "./PassageTools";

interface Session {
  org_id: string;
  workspace_id: string;
  app_id: string;
  user_identifier: string;
  context: string;
}

function LiveRevision({ book, close }: { book: Book; close: () => void }) {
  const agent = useRef<ConversationAgent | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => {
    pending.current?.abort();
    void agent.current?.stop();
  }, []);

  async function start() {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setStatus("Starting revision…");
    try {
      const [{ ConversationAgent, BrowserAudioInterface, InteractionType }, session] = await Promise.all([
        import("@sarvam/voice-agents-sdk/browser"),
        request<Session>("agent", {
          mode: "revise", completed: completedChapters(book).map(({ slug, finished_at }) => ({ slug, finished_at })),
        }, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      const { context, user_identifier, org_id, workspace_id, app_id } = session;
      const call = new ConversationAgent({
        apiKey: "",
        baseUrl: BACKEND_URL + "/reader/agent/",
        config: {
          org_id, workspace_id, app_id, user_identifier, user_identifier_type: "custom",
          interaction_type: InteractionType.CALL, input_sample_rate: 16000, output_sample_rate: 16000,
          agent_variables: { reading_context: context },
        },
        audioInterface: new BrowserAudioInterface(16000),
        endCallback: async () => {
          if (agent.current === call) {
            agent.current = null;
            setLive(false);
            setStatus("Call ended.");
          }
        },
      });
      agent.current = call;
      await call.start();
      if (controller.signal.aborted || agent.current !== call) {
        await call.stop();
        return;
      }
      setStatus("Microphone on · Completed chapters only");
      setLive(true);
    } catch {
      await agent.current?.stop().catch(() => {});
      agent.current = null;
      if (!controller.signal.aborted) setStatus("Couldn’t connect. Check microphone access and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <p role="status">{status || "Discuss your completed chapters with a voice tutor."}</p>
      <button className={button} disabled={busy} onClick={live ? close : start}>
        {live ? "End call" : "Start voice call"}
      </button>
      {!live && <button className="ml-3 underline" onClick={close}>Back to cards</button>}
    </div>
  );
}

export default function VoiceRevision({ book, card, reveal }: { book: Book; card: StudyCard; reveal: () => void }) {
  const [available, setAvailable] = useState(false);
  const [live, setLive] = useState(false);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { toggle, phase, error: micError } = useDictation(!live, setAnswer);
  useEffect(() => {
    const controller = new AbortController();
    request<{ enabled: boolean }>("agent", undefined, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setAvailable(data.enabled); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  async function check() {
    setBusy(true);
    setError("");
    try {
      const result = await request<{ feedback: string }>("recall", {
        question: card.question, answer: card.answer, explanation: card.explanation, reply: answer,
      });
      setFeedback(result.feedback);
      setAnswer("");
    } catch {
      setError("Couldn’t check this answer. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (live) return <LiveRevision book={book} close={() => setLive(false)} />;
  return (
    <div className="mt-5 space-y-3">
      {feedback && <p className="rounded-lg bg-teal-50 p-3 leading-6 text-teal-900 dark:bg-teal-950 dark:text-teal-100">{feedback}</p>}
      <div className="flex flex-wrap gap-2">
        <Listen key={feedback} text={feedback || card.question} />
        <button className={button} onClick={toggle} disabled={busy || (phase !== "idle" && phase !== "recording")}>
          {phase === "recording" ? "Stop recording" : phase === "idle" ? "Answer aloud" : "Listening…"}
        </button>
        {available && <button className={button} disabled={busy || phase !== "idle"} onClick={() => setLive(true)}>Voice tutor</button>}
      </div>
      {(micError || error) && <p role="alert">{micError || error}</p>}
      <textarea aria-label="Your answer" className="w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600"
        placeholder="Speak or type your answer" maxLength={1500} value={answer} disabled={busy || phase !== "idle"}
        onChange={(e) => setAnswer(e.target.value)} />
      <div className="flex gap-3">
        <button className={button} disabled={!answer.trim() || busy || phase !== "idle"} onClick={check}>
          {busy ? "Checking…" : "Check answer"}
        </button>
        <button className="underline" disabled={busy || phase !== "idle"} onClick={reveal}>Reveal answer</button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { request, button, primary, Listen, Translation } from "../reader/PassageTools";
import PhotoInput from "./PhotoInput";
import { input, label } from "./AddPaper";

export default function PaperPassage({ quote, update }: { quote: string; update: (text: string) => void }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [translate, setTranslate] = useState(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  function reset() {
    pending.current?.abort();
    setBusy(false);
    setAnswer("");
    setTranslate(false);
    setError("");
  }

  async function explain() {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setAnswer("");
    setError("");
    try {
      const data = await request<{ answer: string }>("paper/explain",
        { passage: quote.trim(), question: question.trim() }, controller.signal);
      if (!controller.signal.aborted) setAnswer(data.answer);
    } catch {
      if (!controller.signal.aborted) setError("Couldn’t explain this passage. You can still save it and try again later.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <PhotoInput kind="passage" accept={text => { reset(); update(text.replace(/(?<!\n)\n(?!\n)/g, " ")); }} />
      <p className="text-xs leading-5">Frame a few lines of printed English. Photos are read on this device and discarded. Check the text before using it.</p>
      <label className={label}>Passage
        <textarea className={input} rows={5} placeholder="Or type a few lines from the book…" value={quote}
          onChange={e => { reset(); update(e.target.value); }} />
      </label>
      {quote.length > 2000 ? (
        <p role="alert">Trim this to 2,000 characters. You have {quote.length.toLocaleString()}.</p>
      ) : quote.trim() && (
        <>
          <p className="text-xs leading-5">Explain, translate and listen send this passage to the AI service.</p>
          <div className="flex gap-2">
            <Listen key={quote} text={quote} />
            <button type="button" className={button} aria-expanded={translate}
              onClick={() => setTranslate(!translate)}>{translate ? "Hide translation" : "Translate"}</button>
          </div>
          {translate && <Translation key={quote} text={quote} />}
          <label className={label}>Ask about these lines
            <input value={question} className={input} maxLength={500} placeholder="What does this mean?"
              onChange={event => { setAnswer(""); setQuestion(event.target.value); }} disabled={busy} />
          </label>
          <button className={primary} type="button" disabled={busy} onClick={explain}>
            {busy ? "Explaining…" : question.trim() ? "Ask about passage" : "Explain passage"}
          </button>
          {answer && <div className="space-y-3 rounded-xl bg-teal-700/10 p-4">
            <p role="status" className="whitespace-pre-line leading-6">{answer}</p>
            <Listen text={answer} />
          </div>}
          {error && <p role="alert" className="text-sm">{error}</p>}
        </>
      )}
    </div>
  );
}

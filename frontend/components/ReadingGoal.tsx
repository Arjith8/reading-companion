"use client";

import { useEffect, useState } from "react";
import { getPlan, goalAdvice, localDay, pageSeconds, setPageGoal, validGoal } from "@/lib/returnVisit";
import ReaderDialog from "./ui/ReaderDialog";

type Plan = ReturnType<typeof getPlan>;
const pages = (n: number) => n === 1 ? "1 page" : `${n} pages`;

export default function ReadingGoal({ compact = false }: { compact?: boolean }) {
  const [current, setCurrent] = useState<Plan>();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const today = current?.date;
  useEffect(() => {
    function refresh() {
      try {
        setCurrent(getPlan(localStorage, new Date()));
      } catch {
        setCurrent(undefined);
      }
    }
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("reading-goal", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(() => {
      if (!document.hidden && today !== undefined && today !== localDay(new Date())) refresh();
    }, 15000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("reading-goal", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today]);

  const value = Number(draft);
  const goal = current?.goal ?? 1;
  const read = current?.pages ?? 0;
  const streak = current?.count ?? 0;
  const advice = goalAdvice(current?.history ?? [], value);
  const percent = Math.min(100, 100 * read / goal);
  const total = `${read} / ${goal}`;
  const label = current?.met ? "Goal met" : "Daily goal";

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={`Daily goal: ${read} of ${pages(goal)}, ${streak}-day streak`}
        title="Daily page goal" onClick={() => {
          setDraft(String(current?.nextGoal ?? goal));
          setError("");
          setMessage("");
          setOpen(true);
        }}
        className={compact
          ? "hidden shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium hover:bg-teal-800/10 @2xl:flex"
          : "mt-7 flex w-full items-center gap-4 rounded-2xl border border-teal-900/10 bg-[#e0f2e9] px-4 py-4 text-left text-[#153e36] transition-colors hover:bg-[#d3eddf] sm:gap-6 sm:px-6 dark:border-teal-100/10 dark:bg-[#172723] dark:text-teal-50 dark:hover:bg-[#1d352f]"}>
        <svg viewBox="0 0 40 40" width={compact ? 20 : 48} height={compact ? 20 : 48} aria-hidden="true" className="shrink-0">
          <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity=".14" strokeWidth="4" />
          <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round"
            transform="rotate(-90 20 20)" pathLength="100" strokeDasharray={`${percent} 100`} />
          <path d={current?.met ? "m13 20 5 5 9-11" : "M15 12h10v16l-5-4-5 4z"} stroke="#ea7646"
            fill={current?.met ? "none" : "#ea7646"} strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        {compact ? <span className="tabular-nums">{total}</span> : (
          <>
            <span className="min-w-0 flex-1">
              <strong className="block font-serif text-xl tracking-tight">{label}</strong>
              <span className="mt-0.5 block text-sm">{read} of {pages(goal)} today</span>
              {current?.nextGoal && <span className="block text-xs">Tomorrow · {pages(current.nextGoal)}</span>}
            </span>
            <span className="text-right">
              <strong className="block text-base tabular-nums">{streak}-day streak</strong>
              <span className="text-xs underline underline-offset-4">Edit goal</span>
            </span>
          </>
        )}
      </button>
      {message && !compact && <p role="status" className="mt-2 text-sm">{message}</p>}
      {open && (
        <ReaderDialog title="Daily reading goal" kind="goal" close={() => setOpen(false)}>
          <form className="space-y-5" onSubmit={(event) => {
            event.preventDefault();
            if (!validGoal(value)) return;
            try {
              const tomorrow = setPageGoal(localStorage, new Date(), value);
              setMessage(`${tomorrow ? "Tomorrow’s" : "Daily"} goal saved: ${pages(value)}.`);
              window.dispatchEvent(new Event("reading-goal"));
              setOpen(false);
            } catch {
              setError("Allow storage in this browser to save a goal.");
            }
          }}>
            <div className="flex items-center justify-between gap-2 font-medium">
              <span>{read} of {pages(goal)} today</span>
              <span>{streak}-day streak</span>
            </div>
            {current && <Week plan={current} />}
            <label className="block font-medium">
              {current?.met ? "Pages per day starting tomorrow" : "Pages per day"}
              <input type="number" inputMode="numeric" required min="1" max="999" step="1"
                value={draft} onChange={(event) => setDraft(event.target.value)}
                className="mt-2 block w-full rounded-xl border border-zinc-300 bg-white/50 px-4 py-2 font-serif text-3xl tabular-nums dark:border-zinc-600 dark:bg-black/20" />
            </label>
            {advice ? (
              <div className="rounded-xl bg-amber-400/15 p-4" aria-live="polite">
                <p className="leading-6">You usually read <strong>{pages(advice.usual)}</strong> a day, based on your last {advice.days} reading days. Try <strong>{pages(advice.suggested)}</strong> for a small step up.</p>
                <button type="button" className="mt-2 font-semibold underline underline-offset-4" onClick={() => setDraft(String(advice.suggested))}>
                  Use {pages(advice.suggested)} a day
                </button>
              </div>
            ) : current && current.history.length < 3 && (
              <p>After three reading days, you’ll get suggestions based on your pace.</p>
            )}
            <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-300">
              Read for {pageSeconds} active seconds at the red line to count a page once per day.
              Meet your goal each day to grow your streak. A missed day resets it at midnight.
            </p>
            {error && <p role="alert">{error}</p>}
            <button className="reader-cta w-full" disabled={!validGoal(value)}>
              {advice ? `Keep ${pages(value)} a day` : current?.met ? "Save for tomorrow" : "Save goal"}
            </button>
          </form>
        </ReaderDialog>
      )}
    </>
  );
}

function Week({ plan }: { plan: Plan }) {
  const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
  return (
    <ol className="grid grid-cols-7 gap-1 text-center text-xs" aria-label="Last seven days">
      {Array.from({ length: 7 }, (_, i) => {
        const date = plan.date - 6 + i;
        const result = i === 6 ? plan : plan.history.find((d) => d.date === date);
        const name = i === 6 ? "Today" : weekday.format(date * 86400000);
        return (
          <li key={date} title={result ? `${pages(result.pages)} · Goal ${result.goal}` : "No pages recorded"}>
            {name}
            <span className={`mx-auto mt-2 grid size-8 place-items-center rounded-full font-semibold ${result?.met
              ? "bg-teal-800 text-white dark:bg-teal-200 dark:text-teal-950" : "bg-zinc-500/10"}`}>
              {result?.pages ?? "–"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

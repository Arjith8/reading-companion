"use client";

import { useEffect, useRef, useState } from "react";
import { MicIcon, SendIcon } from "@/components/ui/icons";
import { useDictation } from "./useDictation";
import {
  COMMANDS,
  isLoadArgPhase,
  loadArg,
  matchCommand,
  parseCommandToken,
  searchChapters,
} from "@/lib/commands";
import type { Chapter } from "@/lib/types";

interface Props {
  active: boolean;
  bookTitle: string;
  allChapters: Chapter[];
  onSend: (text: string, focusChapterId?: number) => void;
  onComplete: () => void;
  disabled: boolean;
  focusChapter: Chapter | null;
}

export default function Composer({ active, bookTitle, allChapters, onSend, onComplete, disabled, focusChapter }: Props) {
  // What the user has actually typed — never touched by system navigation.
  const [userDraft, setUserDraft] = useState("");
  // System-injected preview for @load: the chapter title the user is hovering
  // over. When set, the textarea displays "@load <preview>" instead of
  // userDraft, but userDraft is preserved so the user can keep filtering.
  const [preview, setPreview] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const voice = useDictation(active, (text) => {
    setPreview(null);
    setUserDraft((draft) => [draft.trimEnd(), text].filter(Boolean).join(" "));
    textareaRef.current?.focus({ preventScroll: true });
  });
  const listening = voice.phase === "recording";
  const voiceBusy = voice.phase !== "idle";

  // The value actually shown in the textarea
  const visibleDraft = preview !== null ? `@load ${preview}` : userDraft;

  // ── Derived menu state (always from userDraft, never from preview) ──────────

  const commandToken = parseCommandToken(userDraft);
  const activeCommand = matchCommand(userDraft);
  const inLoadArg = isLoadArgPhase(userDraft);

  const commandSuggestions =
    commandToken !== null
      ? COMMANDS.filter((c) => c.name.startsWith(commandToken.toLowerCase()))
      : [];

  const chapterQuery = inLoadArg ? loadArg(userDraft) : "";
  const chapterMatches: Chapter[] = inLoadArg ? searchChapters(allChapters, chapterQuery) : [];

  const showCommandMenu = commandSuggestions.length > 0;
  const showChapterMenu = inLoadArg && chapterMatches.length > 0;
  const menuOpen = showCommandMenu || showChapterMenu;
  const menuSize = showCommandMenu ? commandSuggestions.length : chapterMatches.length;

  // Reset index + clear preview whenever menu contents change
  useEffect(() => {
    // These are deliberate UI resets when the derived menu changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveIndex(0);
    setPreview(null);
  }, [commandToken, chapterQuery]);

  // Scroll highlighted row into view
  useEffect(() => {
    if (!listRef.current) return;
    const items = listRef.current.querySelectorAll<HTMLElement>("[data-item]");
    items[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  // ── Helpers ──────────────────────────────────────────────────────────────────

  const submitChapter = (chapter: Chapter) => {
    onSend(`@load ${chapter.title}`, chapter.id);
    setUserDraft("");
    setPreview(null);
  };

  const confirmPreview = () => {
    if (preview !== null && chapterMatches.length > 0) {
      const ch = chapterMatches[activeIndex] ?? chapterMatches[0];
      submitChapter(ch);
    }
  };

  const submit = () => {
    const text = userDraft.trim();
    if (!text || disabled || voiceBusy) return;

    if (activeCommand === "complete") {
      onComplete();
      setUserDraft("");
      return;
    }

    if (activeCommand === "load") {
      if (!inLoadArg) return;
      const arg = loadArg(userDraft).trim();
      if (!arg) return;
      const match =
        allChapters.find((ch) => ch.title.toLowerCase() === arg.toLowerCase()) ??
        allChapters.find((ch) => ch.title.toLowerCase().startsWith(arg.toLowerCase()));
      if (!match) return;
      submitChapter(match);
      return;
    }

    onSend(text, focusChapter?.id);
    setUserDraft("");
  };

  // ── Keyboard handler ─────────────────────────────────────────────────────────

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {

    // ── Arrow up/down: navigate menu, inject preview for chapter menu ────────
    if (menuOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const dir = event.key === "ArrowDown" ? 1 : -1;
      const next = (activeIndex + dir + menuSize) % menuSize;
      setActiveIndex(next);

      if (showChapterMenu) {
        setPreview(chapterMatches[next].title);
      }
      return;
    }

    // ── Tab: cycle forward through chapter matches, inject preview ───────────
    if (event.key === "Tab" && showChapterMenu) {
      event.preventDefault();
      const next = (activeIndex + 1) % menuSize;
      setActiveIndex(next);
      setPreview(chapterMatches[next].title);
      return;
    }

    // ── Enter ────────────────────────────────────────────────────────────────
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      // If a preview is showing, confirm it
      if (preview !== null) {
        confirmPreview();
        return;
      }

      if (showCommandMenu) {
        const cmd = commandSuggestions[activeIndex];
        if (cmd) {
          setUserDraft(cmd.name === "load" ? "@load " : `@${cmd.name}`);
        }
        return;
      }

      if (showChapterMenu) {
        const ch = chapterMatches[activeIndex];
        if (ch) submitChapter(ch);
        return;
      }

      submit();
    }

    // ── Space: confirm preview or exact match ────────────────────────────────
    if (event.key === " " && inLoadArg) {
      // If a system preview is active, space confirms it
      if (preview !== null) {
        event.preventDefault();
        confirmPreview();
        return;
      }
      // If the user has typed an exact title, space confirms
      const arg = loadArg(userDraft).trim();
      const exact = allChapters.find(
        (ch) => ch.title.toLowerCase() === arg.toLowerCase()
      );
      if (exact) {
        event.preventDefault();
        submitChapter(exact);
        return;
      }
    }

    // ── Escape: clear preview first, then exit command mode ──────────────────
    if (event.key === "Escape") {
      if (preview !== null) {
        event.preventDefault();
        setPreview(null);
        return;
      }
      if (menuOpen) {
        event.preventDefault();
        setUserDraft("");
      }
    }

    // ── Any other printable key: clear preview so user is back in control ────
    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      preview !== null
    ) {
      setPreview(null);
      // Don't prevent — the character goes into the textarea normally via onChange
    }
  };

  // ── onChange: always updates userDraft; clears preview on real edits ────────

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    // If a preview was showing and the textarea value changed away from it,
    // the user edited — restore userDraft and clear preview.
    if (preview !== null) {
      setPreview(null);
    }
    setUserDraft(val);
  };

  // ── Mouse picks ──────────────────────────────────────────────────────────────

  const pickCommand = (name: string) => {
    setUserDraft(name === "load" ? "@load " : `@${name}`);
    setPreview(null);
    textareaRef.current?.focus();
  };

  const pickChapter = (chapter: Chapter) => {
    submitChapter(chapter);
    textareaRef.current?.focus();
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  const placeholder = listening
    ? "Listening — tap the mic when you are done"
    : focusChapter
    ? `Focused on Ch. ${focusChapter.id} · ${focusChapter.title} — ask anything`
    : `Ask about ${bookTitle}`;

  return (
    <div className="max-h-[65%] shrink-0 overflow-y-auto overscroll-contain border-t border-zinc-200 bg-zinc-50 px-3 py-2 md:px-4 md:py-3 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto w-full max-w-3xl">

        {/* Focus chip */}
        {focusChapter && (
          <div className="mb-2 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              Focused: Ch. {focusChapter.id} · {focusChapter.title}
            </span>
          </div>
        )}

        {/* Autocomplete dropdown */}
        {menuOpen && (
          <div className="mb-1 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-md dark:border-zinc-700 dark:bg-zinc-900">

            {showCommandMenu && (
              <ul ref={listRef}>
                {commandSuggestions.map((cmd, idx) => (
                  <li key={cmd.name} data-item>
                    <button
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); pickCommand(cmd.name); }}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`flex w-full items-baseline gap-3 px-4 py-2.5 text-left transition-colors ${
                        idx === activeIndex
                          ? "bg-zinc-100 dark:bg-zinc-800"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <span className="shrink-0 font-mono text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                        @{cmd.name}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {cmd.description}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {showChapterMenu && (
              <>
                <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-1.5 dark:border-zinc-800">
                  <span className="text-[11px] text-zinc-400">
                    {chapterMatches.length} chapter{chapterMatches.length !== 1 ? "s" : ""}
                  </span>
                  {chapterMatches.length > 1 && (
                    <span className="text-[11px] text-zinc-400">
                      ↑↓ / Tab to preview · Enter / Space to load
                    </span>
                  )}
                </div>
                <ul ref={listRef} className="max-h-52 overflow-y-auto">
                  {chapterMatches.map((ch, idx) => (
                    <li key={ch.id} data-item>
                      <button
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); pickChapter(ch); }}
                        onMouseEnter={() => { setActiveIndex(idx); setPreview(ch.title); }}
                        className={`flex w-full items-center gap-3 px-4 py-2 text-left transition-colors ${
                          idx === activeIndex
                            ? "bg-zinc-100 dark:bg-zinc-800"
                            : "hover:bg-zinc-50 dark:hover:bg-zinc-800"
                        }`}
                      >
                        <span className="w-6 shrink-0 text-right text-[11px] text-zinc-400">
                          {ch.id}.
                        </span>
                        <span className="flex-1 truncate text-sm text-zinc-800 dark:text-zinc-100">
                          {ch.title}
                        </span>
                        {idx === activeIndex && (
                          <span className="shrink-0 rounded border border-zinc-300 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 dark:border-zinc-700">
                            ↵
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

          </div>
        )}

        {/* Input box */}
        <div
          className={`rounded-2xl border bg-white p-2 shadow-sm transition-colors dark:bg-zinc-900 ${
            listening
              ? "border-red-400 ring-2 ring-red-100 dark:border-red-800 dark:ring-red-950"
              : menuOpen || activeCommand
              ? "border-blue-400 ring-2 ring-blue-100 dark:border-blue-800 dark:ring-blue-950"
              : "border-zinc-200 dark:border-zinc-800"
          }`}
        >
          {/* Two-layer input: user text + system preview overlay */}
          <div className="relative px-2 py-1.5">
            {/* Ghost preview layer — shown behind when a system suggestion is active */}
            {preview !== null && inLoadArg && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 px-2 py-1.5"
              >
                <span className="text-sm leading-6 text-transparent">
                  {"@load "}
                </span>
                <span className="text-sm leading-6 text-zinc-400 dark:text-zinc-500">
                  {preview}
                </span>
              </div>
            )}
            <textarea
              ref={textareaRef}
              value={visibleDraft}
              readOnly={voiceBusy}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={placeholder}
              className={`block max-h-32 min-h-6 w-full resize-none [field-sizing:content] bg-transparent text-sm leading-6 outline-none placeholder:text-zinc-400 ${
                preview !== null ? "text-zinc-400 dark:text-zinc-500" : ""
              }`}
            />
          </div>
          <div className="flex items-center justify-between px-1 pt-1">
            <div className="flex items-center gap-2">
              <button
                onClick={voice.toggle}
                disabled={voiceBusy && !listening}
                aria-label={listening ? "Stop listening" : "Start voice input"}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                  listening
                    ? "bg-red-500 text-white hover:bg-red-600"
                    : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                <MicIcon className="h-4 w-4" />
              </button>
              {voiceBusy && (
                <span role="status" className="text-xs font-medium text-zinc-500">
                  {listening ? "Listening…" : voice.phase === "requesting" ? "Opening mic…" : "Transcribing…"}
                </span>
              )}
              {voice.error && <span role="alert" className="text-xs text-red-500">{voice.error}</span>}
              {preview !== null && (
                <span className="text-xs text-zinc-400">
                  previewing — keep typing to filter, Enter/Space to load
                </span>
              )}
            </div>
            <button
              onClick={submit}
              disabled={disabled || voiceBusy || !userDraft.trim()}
              aria-label="Send message"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-white transition-colors hover:bg-zinc-700 disabled:opacity-30 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              <SendIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="mt-2 hidden text-center text-[11px] text-zinc-400 md:block">
          Type @ to focus on a chapter or mark it complete.
        </p>
      </div>
    </div>
  );
}

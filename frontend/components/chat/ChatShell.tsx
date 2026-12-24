"use client";

import { useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import MessageList from "./MessageList";
import Composer from "./Composer";
import { MenuIcon } from "@/components/ui/icons";
import { fetchAssistantReply } from "@/lib/api";
import { newConversation } from "@/lib/utils";
import { loadConversations, markChapterStatus, saveConversations } from "@/lib/storage";
import { allChapters } from "@/lib/commands";
import type { Chapter, Conversation, Message } from "@/lib/types";

const uid = () => Math.random().toString(36).slice(2, 10);

export default function ChatShell() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [replying, setReplying] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  // The chapter currently loaded for RAG focus (set by @load, cleared on @load with new chapter)
  const [focusChapter, setFocusChapter] = useState<Chapter | null>(null);

  // Load from localStorage once on mount
  useEffect(() => {
    const stored = loadConversations();
    if (stored.length > 0) {
      // Browser-only localStorage hydration happens after the initial render.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConversations(stored);
      setActiveId(stored[0].id);
    } else {
      const initial = newConversation();
      setConversations([initial]);
      setActiveId(initial.id);
    }
    setHydrated(true);
  }, []);

  // Persist whenever conversations change (after hydration)
  useEffect(() => {
    if (hydrated) {
      saveConversations(conversations);
    }
  }, [conversations, hydrated]);

  const active =
    conversations.find((c) => c.id === activeId) ?? conversations[0];

  const patch = (id: string, fn: (c: Conversation) => Conversation) =>
    setConversations((prev) => prev.map((c) => (c.id === id ? fn(c) : c)));

  // ── @complete ───────────────────────────────────────────────────────────────

  const handleComplete = () => {
    if (!focusChapter) {
      // No chapter loaded — post an informational assistant message
      const notice: Message = {
        id: uid(),
        role: "assistant",
        content:
          "No chapter is currently loaded. Use @load to focus on a chapter first, then @complete to mark it done.",
        source: "Commands",
      };
      patch(active.id, (c) => ({ ...c, messages: [...c.messages, notice] }));
      return;
    }
    markChapterStatus(focusChapter.id, "completed");
    const notice: Message = {
      id: uid(),
      role: "assistant",
      content: `Marked Ch. ${focusChapter.id} · ${focusChapter.title} as completed. Nice work!`,
      source: "Commands",
    };
    patch(active.id, (c) => ({ ...c, messages: [...c.messages, notice] }));
  };

  // ── send (normal messages + @load) ──────────────────────────────────────────

  const send = async (text: string, focusChapterId?: number) => {
    if (replying || !active) return;

    // Handle @load command
    if (text.startsWith("@load ")) {
      const chapter = focusChapterId
        ? allChapters.find((ch) => ch.id === focusChapterId) ?? null
        : null;
      setFocusChapter(chapter);

      const notice: Message = {
        id: uid(),
        role: "assistant",
        content: chapter
          ? `Loaded Ch. ${chapter.id} · ${chapter.title}. Replies will now be focused on this chapter. Use @complete when you're done with it.`
          : "Chapter not found.",
        source: "Commands",
      };
      patch(active.id, (c) => ({
        ...c,
        title: c.messages.length === 0 ? text.slice(0, 48) : c.title,
        meta: "Just now",
        messages: [...c.messages, notice],
      }));
      return;
    }

    const targetId = active.id;
    const userMessage: Message = { id: uid(), role: "user", content: text };
    patch(targetId, (c) => ({
      ...c,
      title: c.messages.length === 0 ? text.slice(0, 48) : c.title,
      meta: "Just now",
      messages: [...c.messages, userMessage],
    }));
    setReplying(true);

    // Add a placeholder assistant message we'll stream into
    const assistantId = uid();
    patch(targetId, (c) => ({
      ...c,
      messages: [...c.messages, { id: assistantId, role: "assistant", content: "", source: "OSTEP" }],
    }));

    try {
      await fetchAssistantReply(
        text,
        focusChapterId ?? focusChapter?.id,
        // onToken — append each token to the placeholder message
        (token) => {
          patch(targetId, (c) => ({
            ...c,
            messages: c.messages.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + token } : m
            ),
          }));
        },
        // onSources — update the source badge once metadata arrives
        (sources) => {
          const topSource = sources[0];
          if (topSource) {
            const label = topSource.section
              ? `Ch. ${topSource.chapter_num} · ${topSource.section}`
              : `Ch. ${topSource.chapter_num} · ${topSource.chapter_title}`;
            patch(targetId, (c) => ({
              ...c,
              messages: c.messages.map((m) =>
                m.id === assistantId ? { ...m, source: label } : m
              ),
            }));
          }
        },
      );
    } catch {
      patch(targetId, (c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.id === assistantId
            ? { ...m, content: "Something went wrong reaching the backend. Please try again." }
            : m
        ),
      }));
    }

    setReplying(false);
  };

  const startNew = () => {
    const conversation = newConversation();
    setConversations((prev) => [conversation, ...prev]);
    setActiveId(conversation.id);
    setSidebarOpen(false);
  };

  const select = (id: string) => {
    setActiveId(id);
    setSidebarOpen(false);
  };

  if (!hydrated) return null;

  return (
    <div className="flex h-dvh overflow-hidden bg-zinc-50 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-zinc-950/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <div
        className={`fixed inset-y-0 left-0 z-40 w-72 transform border-r border-zinc-200 bg-white transition-transform dark:border-zinc-800 dark:bg-zinc-900 md:static md:z-auto md:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Sidebar
          conversations={conversations}
          activeId={active?.id ?? ""}
          onSelect={select}
          onNew={startNew}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900 md:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
            className="rounded-lg p-2 text-zinc-500 transition-colors hover:bg-zinc-100 md:hidden dark:hover:bg-zinc-800"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold">{active?.title ?? "Chat"}</h1>
            <p className="truncate text-xs text-zinc-500">
              Study companion for Operating Systems: Three Easy Pieces
            </p>
          </div>
        </header>
        <MessageList
          messages={active?.messages ?? []}
          replying={replying}
          onSuggest={send}
        />
        <Composer
          onSend={send}
          onComplete={handleComplete}
          disabled={replying}
          focusChapter={focusChapter}
        />
      </div>
    </div>
  );
}

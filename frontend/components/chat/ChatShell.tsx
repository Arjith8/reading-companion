"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDefaultLayout } from "react-resizable-panels";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import Reader from "@/components/reader/Reader";
import Sidebar from "./Sidebar";
import MessageList from "./MessageList";
import Composer from "./Composer";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";
import { fetchAssistantReply } from "@/lib/api";
import { newConversation } from "@/lib/utils";
import { loadProgress, loadConversations, markChapterStatus, saveConversations } from "@/lib/storage";
import { searchableInChat } from "@/lib/chat";
import type { Book } from "@/lib/book";
import type { Chapter, Conversation, Message, ChunkSource } from "@/lib/types";

const uid = () => Math.random().toString(36).slice(2, 10);

export default function ChatShell({ book }: { book: Book }) {
  const reader = useRef<{ jump: (source: ChunkSource) => void }>(null);
  const [panel, setPanel] = useState<"chat" | "history" | null>(null);
  const chatPane = useRef<HTMLElement>(null);
  const [parts, setParts] = useState(book.parts);
  const allChapters = parts.flatMap((part) => part.chapters);

  useEffect(() => {
    const refresh = () => setParts(loadProgress(book.id, book.parts));
    refresh();
    window.addEventListener("reading-progress", refresh);
    return () => window.removeEventListener("reading-progress", refresh);
  }, [book]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [replying, setReplying] = useState(false);
  const pendingReply = useRef<{ id: string; controller: AbortController } | null>(null);
  const [hydrated, setHydrated] = useState(false);
  // The chapter currently loaded for RAG focus (set by @load, cleared on @load with new chapter)
  const [focusChapter, setFocusChapter] = useState<Chapter | null>(null);

  useEffect(() => {
    chatPane.current?.focus({ preventScroll: true });
  }, [panel]);

  // Load from localStorage once on mount
  useEffect(() => {
    const stored = loadConversations(book.id);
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
    setPanel(null);
  }, [book.id]);

  // Persist whenever conversations change (after hydration)
  useEffect(() => {
    if (hydrated) {
      saveConversations(book.id, conversations);
    }
  }, [book.id, conversations, hydrated]);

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
    markChapterStatus(book.id, focusChapter.id, "completed");
    const notice: Message = {
      id: uid(),
      role: "assistant",
      content: `Marked Ch. ${focusChapter.id} · ${focusChapter.title} as completed. Nice work!`,
      source: "Commands",
    };
    patch(active.id, (c) => ({ ...c, messages: [...c.messages, notice] }));
  };

  // ── send (normal messages + @load) ──────────────────────────────────────────

  const send = async (
    text: string,
    focusChapterId?: number,
    passage?: { page: number; text: string; from: number; to: number },
    approvedId?: string,
  ) => {
    if (replying || !active || pendingReply.current) return;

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
          ? `Loaded Ch. ${chapter.id} · ${chapter.title}. ${searchableInChat(chapter) ? "Chat can search this chapter." : "Reach the end with a quick scan or finish reading to search this chapter."}`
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
    if (!approvedId) {
      const userMessage: Message = { id: uid(), role: "user", content: text };
      patch(targetId, (c) => ({
        ...c,
        title: c.messages.length === 0 ? text.slice(0, 48) : c.title,
        meta: "Just now",
        messages: [...c.messages, userMessage],
      }));
    }
    const controller = new AbortController();
    pendingReply.current = { id: targetId, controller };
    setReplying(true);

    // A one-question approval replaces its prompt without repeating the user message.
    const assistantId = approvedId ?? uid();
    const placeholder: Message = { id: assistantId, role: "assistant", content: "" };
    patch(targetId, (c) => ({
      ...c,
      messages: approvedId
        ? c.messages.map((m) => m.id === approvedId ? placeholder : m)
        : [...c.messages, placeholder],
    }));

    try {
      const reply = await fetchAssistantReply(
        book,
        text,
        focusChapterId ?? focusChapter?.id,
        passage,
        // onToken — append each token to the placeholder message
        (token) => {
          patch(targetId, (c) => ({
            ...c,
            messages: c.messages.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + token } : m
            ),
          }));
        },
        (sources) => {
          if (!sources.length) return;
          patch(targetId, (c) => ({
            ...c,
            messages: c.messages.map((m) => m.id === assistantId ? {
              ...m, sources, source: approvedId ? "Whole book" : undefined,
            } : m),
          }));
        },
        controller.signal,
        Boolean(approvedId),
      );
      if (reply.needsPermission) {
        const hasHistory = allChapters.some(searchableInChat);
        const reason = passage
          ? "That passage doesn’t give me enough information."
          : hasHistory
            ? "I couldn’t find enough information in the chapters you’ve read or skimmed."
            : "You haven’t finished or skimmed any chapters yet.";
        patch(targetId, (c) => ({
          ...c,
          messages: c.messages.map((m) => m.id === assistantId ? {
            ...m,
            content: reason + " Search the whole book for this question? That may include chapters you haven’t read.",
            source: undefined, sources: undefined,
            scanQuestion: text,
          } : m),
        }));
      }
    } catch {
      if (controller.signal.aborted) return;
      patch(targetId, (c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.id === assistantId
            ? { ...m, content: "Something went wrong reaching the backend. Please try again." }
            : m
        ),
      }));
    }

    if (pendingReply.current?.controller === controller) {
      pendingReply.current = null;
      setReplying(false);
    }
  };

  const deleteChat = (id: string) => {
    const index = conversations.findIndex((conversation) => conversation.id === id);
    if (index === -1) return;

    if (pendingReply.current?.id === id) {
      pendingReply.current.controller.abort();
      pendingReply.current = null;
      setReplying(false);
    }

    const remaining = conversations.filter((conversation) => conversation.id !== id);
    if (!remaining.length) remaining.push(newConversation());
    setConversations(remaining);
    if (id === activeId) {
      setActiveId((remaining[index] ?? remaining[index - 1]).id);
      setFocusChapter(null);
    }
  };

  const startNew = () => {
    const conversation = newConversation();
    setConversations((prev) => [conversation, ...prev]);
    setActiveId(conversation.id);
    setPanel("chat");
  };

  const select = (id: string) => {
    setActiveId(id);
    setPanel("chat");
  };

  if (!hydrated) return null;

  return (
    <ReaderLayout reader={
      <Reader
        ref={reader}
        book={book}
        chatOpen={panel !== null}
        onChat={() => setPanel(panel ? null : "chat")}
        replying={replying}
        onAsk={(ch, page, text, from, to) => {
          setPanel("chat");
          send(`Explain this passage from Ch. ${ch.id}, page ${page}: “${text}”`, ch.id, { page, text, from, to });
        }}
      />
    }>
      {panel && (
        <aside
          id="reader-chat"
          ref={chatPane}
          tabIndex={-1}
          aria-label="Book chat"
          className="flex h-full min-w-0 flex-col wrap-anywhere outline-none"
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented) {
              setPanel(panel === "history" ? "chat" : null);
            }
          }}
        >
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-3 md:h-14 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              onClick={() => setPanel(panel === "history" ? "chat" : "history")}
              aria-label={panel === "history" ? "Back to chat" : "Open sidebar"}
              aria-expanded={panel === "history"}
              className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <MenuIcon className="size-5" />
            </button>
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
              {panel === "history" ? "History and progress" : focusChapter?.title ?? active?.title ?? "Chat"}
            </h2>
            <button
              type="button"
              aria-label="Close chat"
              onClick={() => setPanel(null)}
              className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <CloseIcon className="size-5" />
            </button>
          </header>
          {panel === "history" && (
            <div className="min-h-0 flex-1 bg-white dark:bg-zinc-900">
              <Sidebar
                book={book}
                conversations={conversations}
                activeId={active?.id ?? ""}
                onSelect={select}
                onNew={startNew}
                onDelete={deleteChat}
              />
            </div>
          )}
          <div className={panel === "history" ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
            <MessageList
              onSource={(source) => {
                reader.current?.jump(source);
                if (window.matchMedia("(max-width: 767px)").matches) setPanel(null);
              }}
              book={book}
              chapters={allChapters}
              messages={active?.messages ?? []}
              replying={replying}
              onSuggest={send}
              onPermission={(message, approved) => {
                if (!message.scanQuestion || replying) return;
                if (approved) {
                  send(message.scanQuestion, undefined, undefined, message.id);
                } else {
                  patch(active.id, (c) => ({
                    ...c,
                    messages: c.messages.map((m) => m.id === message.id
                      ? { ...m, content: "I’ll stick to the chapters you’ve read or skimmed.", scanQuestion: undefined }
                      : m),
                  }));
                }
              }}
            />
            <Composer
              active={panel === "chat"}
              bookTitle={book.title}
              allChapters={allChapters}
              onSend={send}
              onComplete={handleComplete}
              disabled={replying}
              focusChapter={focusChapter}
            />
          </div>
        </aside>
      )}
    </ReaderLayout>
  );
}

function ReaderLayout({ reader, children }: { reader: ReactNode; children: ReactNode }) {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 48rem)").matches);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 48rem)");
    const update = () => setWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const orientation = wide ? "horizontal" : "vertical";
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id: `reader-${orientation}`,
    onlySaveAfterUserInteractions: true,
  });

  return (
    <ResizablePanelGroup
      orientation={orientation}
      defaultLayout={children ? defaultLayout : undefined}
      onLayoutChanged={onLayoutChanged}
      style={{ height: "100dvh" }}
      className="bg-zinc-50 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
    >
      <ResizablePanel id="pdf" minSize={wide ? "22rem" : "30%"} className="flex">
        {reader}
      </ResizablePanel>
      {children && (
        <>
          <ResizableHandle withHandle aria-label="Resize chat" />
          <ResizablePanel
            id={wide ? "chat-side" : "chat-bottom"}
            defaultSize={wide ? "40%" : "50%"}
            minSize={wide ? "19rem" : "35%"}
            maxSize="65%"
          >
            {children}
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  );
}

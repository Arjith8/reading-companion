"use client";

import { ProfileReady } from "@/components/ReaderSession";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import ChatShell from "@/components/chat/ChatShell";
import { openBook } from "@/lib/personalBooks";
import type { Book } from "@/lib/book";

export default function PersonalReader() {
  const { id } = useParams<{ id: string }>();
  return <ProfileReady><StoredReader key={id} id={id} /></ProfileReady>;
}

function StoredReader({ id }: { id: string }) {
  const [book, setBook] = useState<Book>();
  const [error, setError] = useState("");
  useEffect(() => {
    let closed = false;
    let renderer: ReturnType<typeof import("@/lib/localPdf").localPdf> | undefined;
    async function load() {
      const saved = /^[a-f0-9]{64}$/.test(id) ? await openBook(id) : undefined;
      if (!saved) throw new Error("This book isn’t saved in this browser.");
      if (saved.pdf) {
        const { localPdf } = await import("@/lib/localPdf");
        if (closed) return;
        renderer = localPdf(saved.pdf);
        saved.renderPage = renderer.render;
      }
      if (!closed) setBook(saved);
    }
    load().catch(reason => {
      if (!closed) setError(reason instanceof Error ? reason.message : "Couldn’t open this book.");
    });
    return () => {
      closed = true;
      renderer?.destroy();
    };
  }, [id]);

  if (book) return <ChatShell book={book} />;
  return (
    <main className="p-10 text-center">
      <p role="status">{error || "Opening your book…"}</p>
      {error && <Link href="/books" className="underline">Back to your books</Link>}
    </main>
  );
}

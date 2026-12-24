import type { Metadata } from "next";
import ChatShell from "@/components/chat/ChatShell";

export const metadata: Metadata = {
  title: "Chat · OSTEP Study Companion",
};

export default function ChatPage() {
  return <ChatShell />;
}
